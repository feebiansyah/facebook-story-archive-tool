"use client";

import { useRef, useState } from "react";

type Page = { id: string; name: string; access_token: string };
type Story = { post_id: string; media_id: string; media_type: string; status: string; creation_time?: number | string };
type Outcome = { postId: string; mediaId: string; success: boolean; error?: string; code?: number; usage?: number };
type PagesResult = { pages?: Page[]; after?: string | null; error?: string; code?: number };
type Result = { stories?: Story[]; after?: string | null; scanned?: number; outcomes?: Outcome[]; usage?: number; error?: string; code?: number; retryable?: boolean; reduceLimit?: boolean };
type Phase = "idle" | "pages" | "scan" | "delete";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const rateLimited = (code?: number) => [4, 17, 32, 613, 80001].includes(code ?? 0);

export default function Home() {
  const [token, setToken] = useState("");
  const [pages, setPages] = useState<Page[]>([]);
  const [pageId, setPageId] = useState("");
  const [filter, setFilter] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [preview, setPreview] = useState<Story[]>([]);
  const [report, setReport] = useState<Outcome[]>([]);
  const [message, setMessage] = useState("");
  const stop = useRef(false);
  const page = pages.find((item) => item.id === pageId);
  const visiblePages = pages.filter((item) => item.id === pageId || `${item.name} ${item.id}`.toLowerCase().includes(filter.toLowerCase()));
  const succeeded = report.filter((item) => item.success).length;

  async function loadPages() {
    if (phase !== "idle" || token.trim().length < 10) return;
    setPhase("pages"); setPages([]); setPageId(""); setPreview([]); setReport([]); setMessage("Memuat Fanpage...");
    const found: Page[] = [];
    const seen = new Set<string>();
    const cursors = new Set<string>();
    let after: string | null = null;
    try {
      do {
        const response = await fetch("/api/probe", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
          body: JSON.stringify({ action: "pages", token: token.trim(), after: after ?? undefined }) });
        const data = (await response.json()) as PagesResult;
        if (!response.ok) throw new Error(rateLimited(data.code) ? `Meta membatasi aplikasi (kode ${data.code}). Tunggu hingga kuota pulih.` : data.error ?? `HTTP ${response.status}`);
        for (const item of data.pages ?? []) if (!seen.has(item.id)) { found.push(item); seen.add(item.id); }
        after = data.after ?? null;
        if (after && cursors.has(after)) throw new Error("Meta mengulang halaman Fanpage.");
        if (after) cursors.add(after);
        setMessage(`${found.length} Fanpage ditemukan...`);
        if (found.length > 10000) throw new Error("Batas daftar Fanpage tercapai.");
      } while (after);
      setPages(found.sort((a, b) => a.name.localeCompare(b.name, "id")));
      setMessage(found.length ? `${found.length} Fanpage siap. Pilih satu Fanpage.` : "Tidak ada Fanpage untuk token ini.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal memuat Fanpage."); }
    finally { setPhase("idle"); }
  }

  async function firstBatch(selected: Page): Promise<{ stories: Story[]; hasMore: boolean; usage: number }> {
    for (const limit of [100, 25, 10, 5]) {
      const response = await fetch("/api/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ action: "scan", pageId: selected.id, token: selected.access_token, limit }) });
      const data = (await response.json()) as Result;
      if (response.ok) {
        const unique = new Map<string, Story>();
        for (const story of data.stories ?? []) unique.set(story.media_id, story);
        if (!unique.size && data.after) throw new Error("Meta mengembalikan halaman kosong tetapi masih memiliki halaman lanjut. Tidak aman menyatakan arsip selesai.");
        return { stories: [...unique.values()], hasMore: !!data.after, usage: data.usage ?? 0 };
      }
      if (data.reduceLimit && limit !== 5) continue;
      throw new Error(rateLimited(data.code) ? `Meta membatasi aplikasi (kode ${data.code}). Tunggu hingga kuota pulih.` : data.error ?? "Gagal membaca arsip.");
    }
    throw new Error("Meta tetap menolak halaman terkecil.");
  }

  async function previewArchive() {
    if (!page || phase !== "idle") return;
    setPhase("scan"); setPreview([]); setReport([]); setMessage(`Membaca Story arsip pertama di ${page.name}...`);
    try {
      const batch = await firstBatch(page);
      setPreview(batch.stories);
      setMessage(batch.stories.length
        ? `${batch.stories.length} Story pertama siap. Setelah dihapus, aplikasi otomatis memuat Story berikutnya sampai arsip kosong atau Meta membatasi kuota.`
        : "Tidak ada Story arsip yang dikembalikan Meta pada Fanpage ini.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal membaca arsip."); }
    finally { setPhase("idle"); }
  }

  async function deleteAll(onlyCurrentBatch = false) {
    if (!page || !preview.length || phase !== "idle") return;
    const selected = page;
    const answer = window.prompt(onlyCurrentBatch
      ? `Hapus ${preview.length} Story yang SUDAH ditemukan di ${selected.name}? Setelah batch ini selesai, aplikasi berhenti. Penghapusan permanen.\n\nKetik HAPUS SEMUA untuk memulai:`
      : `Hapus SEMUA Story arsip dari Fanpage ${selected.name}? Totalnya belum diketahui; aplikasi memproses bertahap sampai arsip kosong. Penghapusan permanen.\n\nKetik HAPUS SEMUA untuk memulai:`);
    if (answer !== "HAPUS SEMUA") return;
    setPhase("delete"); stop.current = false; setReport([]);
    let queue = [...preview];
    const outcomes: Outcome[] = [];
    const successfulIds = new Set<string>();
    try {
      while (queue.length && !stop.current) {
        for (let offset = 0; offset < queue.length && !stop.current; offset += 3) {
          const batch = queue.slice(offset, offset + 3);
          const response = await fetch("/api/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
            body: JSON.stringify({ action: "delete", pageId: selected.id, token: selected.access_token,
              items: batch.map(({ post_id, media_id, media_type }) => ({ post_id, media_id, media_type })) }) });
          const data = (await response.json()) as Result;
          if (!response.ok || !data.outcomes || data.outcomes.length !== batch.length) throw new Error(data.error ?? "Respons penghapusan tidak lengkap; periksa arsip sebelum melanjutkan.");
          outcomes.push(...data.outcomes);
          for (const item of data.outcomes) if (item.success) successfulIds.add(item.mediaId);
          setReport([...outcomes]);
          setMessage(`${successfulIds.size} Story berhasil dihapus. Memproses arsip berikutnya...`);
          const failed = data.outcomes.find((item) => !item.success);
          if (failed) throw new Error(rateLimited(failed.code)
            ? `Meta membatasi kuota (kode ${failed.code}). Tunggu hingga kuota pulih, lalu muat Story arsip lagi.`
            : `Gagal pada Story ${failed.postId}: ${failed.error ?? "respons Meta tidak diketahui"}.`);
          const usage = Math.max(...data.outcomes.map((item) => item.usage ?? 0));
          if (usage >= 90) {
            setMessage(`${successfulIds.size} berhasil. Kuota Meta ${usage}%; jeda 60 detik sebelum melanjutkan...`);
            for (let second = 0; second < 60 && !stop.current; second++) await wait(1000);
          } else await wait(usage >= 70 ? 2000 : 800);
        }
        if (stop.current) break;
        if (onlyCurrentBatch) { queue = []; break; }
        await wait(1200);
        const next = await firstBatch(selected);
        if (!next.stories.length) { queue = []; break; }
        const repeated = next.stories.filter((story) => successfulIds.has(story.media_id));
        if (repeated.length) throw new Error("Story yang sudah dikonfirmasi terhapus masih muncul di daftar Meta. Hentikan dan periksa arsip sebelum melanjutkan.");
        queue = next.stories;
        setPreview(queue);
      }
      setMessage(stop.current ? `Dihentikan: ${successfulIds.size} berhasil. Muat Story arsip lagi untuk sisanya.`
        : onlyCurrentBatch ? `Batch selesai: ${successfulIds.size} Story berhasil dihapus. Muat Story arsip lagi untuk batch berikutnya.`
          : `Selesai: ${successfulIds.size} Story berhasil dihapus dan halaman arsip pertama kosong.`);
    } catch (error) {
      setMessage(`Proses berhenti setelah ${successfulIds.size} berhasil. ${error instanceof Error ? error.message : "Respons tidak diketahui."} Unduh laporan, lalu muat arsip lagi setelah masalah selesai.`);
    } finally { setPreview([]); setPhase("idle"); }
  }

  function downloadCsv() {
    const lines = ["post_id,media_id,status,kode,error", ...report.map((item) => {
      const error = /^[=+\-@]/.test(item.error ?? "") ? `'${item.error}` : item.error ?? "";
      return [item.postId, item.mediaId, item.success ? "BERHASIL" : "GAGAL", item.code ?? "", `"${error.replaceAll('"', '""')}"`].join(",");
    })];
    const url = URL.createObjectURL(new Blob(["\uFEFF", lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `hasil-story-${pageId}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <main className="container">
    <h1>Hapus Story Arsip Fanpage</h1>
    <p>Masukkan token, pilih Fanpage, lalu hapus arsip secara otomatis dan bertahap.</p>
    <section className="card">
      <h2>1. Token akun Facebook</h2>
      <input aria-label="Access token akun Facebook" type="password" autoComplete="off" placeholder="Tempel token akun pengelola" value={token} disabled={phase !== "idle"}
        onChange={(event) => { setToken(event.target.value); setPages([]); setPageId(""); setPreview([]); setReport([]); setMessage(""); }} />
      <button disabled={phase !== "idle" || token.trim().length < 10} onClick={() => void loadPages()}>{phase === "pages" ? "Memuat..." : "Tampilkan Fanpage"}</button>
    </section>
    {pages.length > 0 && <section className="card">
      <h2>2. Pilih Fanpage</h2>
      {pages.length > 20 && <input aria-label="Cari Fanpage" placeholder="Cari nama Fanpage" value={filter} disabled={phase !== "idle"} onChange={(event) => setFilter(event.target.value)} />}
      <select aria-label="Pilih Fanpage" value={pageId} disabled={phase !== "idle"} onChange={(event) => { setPageId(event.target.value); setPreview([]); setReport([]); setMessage(""); }}>
        <option value="">-- Pilih Fanpage ({pages.length}) --</option>
        {visiblePages.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.id})</option>)}
      </select>
      {page && <button disabled={phase !== "idle"} onClick={() => void previewArchive()}>{phase === "scan" ? "Memuat..." : "Muat Story arsip"}</button>}
    </section>}
    {message && <p className="result" role="status">{message}</p>}
    {page && preview.length > 0 && phase === "idle" && <section className="card">
      <h2>3. Hapus arsip</h2>
      <p><strong>{preview.length} Story pertama</strong> ditemukan di {page.name}. Anda bisa menghapus batch ini saja, lalu mengambil batch berikutnya saat kuota tersedia.</p>
      <button className="danger" onClick={() => void deleteAll(true)}>Hapus {preview.length} Story ini</button>
      <button className="secondary" onClick={() => void deleteAll(false)}>Hapus semua otomatis</button>
    </section>}
    {phase === "delete" && <section className="card">
      <h2>Penghapusan berjalan</h2>
      <p>{succeeded} Story berhasil dihapus.</p>
      <button className="secondary" disabled={stop.current} onClick={() => { stop.current = true; setMessage("Menghentikan setelah batch yang berjalan selesai..."); }}>Hentikan</button>
    </section>}
    {report.length > 0 && phase === "idle" && <section className="card">
      <h2>Hasil</h2>
      <p>{succeeded} berhasil, {report.length - succeeded} gagal.</p>
      <button className="secondary" onClick={downloadCsv}>Unduh laporan CSV</button>
    </section>}
    <p className="note">Token hanya di memori halaman. Jangan bagikan token atau pasang aplikasi ini di server publik tanpa autentikasi.</p>
  </main>;
}
