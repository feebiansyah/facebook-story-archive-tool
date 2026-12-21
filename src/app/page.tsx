"use client";

import { useRef, useState } from "react";

type Page = { id: string; name: string; access_token: string };
type Story = { post_id: string; media_id: string; media_type: string; status: string; creation_time?: number; url?: string };
type Outcome = { postId: string; mediaId: string; success: boolean; error?: string; code?: number };
type PagesResponse = { pages?: Page[]; after?: string | null; error?: string; code?: number };
type BulkResponse = { stories?: Story[]; after?: string | null; scanned?: number; outcomes?: Outcome[]; error?: string; code?: number; retryable?: boolean; reduceLimit?: boolean };
type Phase = "idle" | "pages" | "scan" | "delete";
type ScanCheckpoint = { pageId: string; after: string | null; stories: Story[]; checked: number; cursors: Set<string>; limit: number };

function localDate(timestamp?: number) {
  return timestamp ? new Date(timestamp * 1000).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB" : "Tanggal tidak tersedia";
}

export default function Home() {
  const [token, setToken] = useState("");
  const [pages, setPages] = useState<Page[]>([]);
  const [pageId, setPageId] = useState("");
  const [pageFilter, setPageFilter] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [stories, setStories] = useState<Story[]>([]);
  const [scanned, setScanned] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [message, setMessage] = useState("");
  const [canResume, setCanResume] = useState(false);
  const stopRequested = useRef(false);
  const scanCheckpoint = useRef<ScanCheckpoint | null>(null);
  const selected = pages.find((page) => page.id === pageId);
  const filteredPages = pages.filter((page) => page.id === pageId || `${page.name} ${page.id}`.toLowerCase().includes(pageFilter.toLowerCase()));
  const succeeded = outcomes.filter((item) => item.success).length;

  async function loadPages() {
    if (phase !== "idle" || token.trim().length < 10) return;
    setPhase("pages"); setPages([]); setPageId(""); setStories([]); setOutcomes([]); setMessage("Memuat Fanpage..."); scanCheckpoint.current = null; setCanResume(false);
    const found: Page[] = [];
    const seen = new Set<string>();
    const cursors = new Set<string>();
    let after: string | null = null;
    try {
      do {
        const response = await fetch("/api/probe", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
          body: JSON.stringify({ action: "pages", token: token.trim(), after: after ?? undefined }) });
        const result = (await response.json()) as PagesResponse;
        if (!response.ok) throw new Error(result.error ?? `HTTP ${response.status}`);
        for (const page of result.pages ?? []) if (!seen.has(page.id)) { found.push(page); seen.add(page.id); }
        setMessage(`${found.length} Fanpage ditemukan...`);
        after = result.after ?? null;
        if (after && cursors.has(after)) throw new Error("Meta mengulang halaman Fanpage.");
        if (after) cursors.add(after);
        if (found.length > 10000) throw new Error("Batas 10.000 Fanpage tercapai.");
      } while (after);
      setPages(found.sort((a, b) => a.name.localeCompare(b.name, "id")));
      setMessage(found.length ? `${found.length} Fanpage siap. Pilih satu Fanpage.` : "Tidak ada Fanpage. Periksa izin pages_show_list pada token.");
    } catch (error) {
      setMessage(`Gagal memuat daftar Fanpage: ${error instanceof Error ? error.message : "koneksi gagal"}.`);
    } finally { setPhase("idle"); }
  }

  async function scanArchive(resume = false) {
    if (!selected || phase !== "idle") return;
    const page = selected;
    const previous = resume && scanCheckpoint.current?.pageId === page.id ? scanCheckpoint.current : null;
    const found: Story[] = previous ? [...previous.stories] : [];
    const ids = new Set(found.map((story) => story.media_id));
    const cursors = new Set(previous?.cursors ?? []);
    let after: string | null = previous?.after ?? null;
    let checked = previous?.checked ?? 0;
    let limit = previous?.limit ?? 100;
    scanCheckpoint.current = { pageId: page.id, after, stories: found, checked, cursors, limit };
    setPhase("scan"); setCanResume(false); setStories([]); setOutcomes([]); setScanned(checked); setMessage(`${resume ? "Melanjutkan" : "Memuat"} arsip ${page.name} dari ${checked} hasil...`);
    try {
      do {
        let result: BulkResponse | null = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          let retryable = true;
          try {
            const response = await fetch("/api/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
              body: JSON.stringify({ action: "scan", pageId: page.id, token: page.access_token, after: after ?? undefined, limit }) });
            const data = (await response.json()) as BulkResponse;
            if (!response.ok) {
              if (data.reduceLimit && limit > 5) {
                limit = limit === 100 ? 25 : limit === 25 ? 10 : 5;
                scanCheckpoint.current = { pageId: page.id, after, stories: found, checked, cursors, limit };
                setMessage(`Meta membatasi ukuran halaman. Melanjutkan ${checked} hasil dengan ${limit} Story per permintaan...`);
                attempt = -1;
                continue;
              }
              retryable = data.retryable === true;
              if (!retryable || attempt === 3) throw new Error(data.error ?? `HTTP ${response.status}`);
            } else { result = data; break; }
          } catch (error) {
            if (attempt === 3 || !retryable) throw error;
          }
          setMessage(`Gangguan Meta setelah ${checked} hasil. Mencoba ulang (${attempt + 1}/3)...`);
          await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
        }
        if (!result) throw new Error("Meta belum merespons setelah beberapa percobaan.");
        for (const story of result.stories ?? []) if (!ids.has(story.media_id)) { found.push(story); ids.add(story.media_id); }
        checked += result.scanned ?? 0;
        setScanned(checked);
        setMessage(`${checked} hasil diperiksa, ${found.length} Story arsip ditemukan...`);
        after = result.after ?? null;
        if (after && cursors.has(after)) throw new Error("Meta mengulang halaman Story; pemindaian dihentikan.");
        if (after) cursors.add(after);
        if (checked > 50000) throw new Error("Batas 50.000 hasil tercapai.");
        scanCheckpoint.current = { pageId: page.id, after, stories: found, checked, cursors, limit };
      } while (after);
      setStories(found);
      scanCheckpoint.current = null;
      setMessage(found.length ? `${found.length} Story arsip siap dihapus. ${checked - found.length} hasil tanpa media yang sesuai atau ID ganda dilewati.` : "Tidak ada Story arsip yang dapat dihapus pada Fanpage ini.");
    } catch (error) {
      setCanResume(true);
      setMessage(`Terhenti setelah ${checked} hasil: ${error instanceof Error ? error.message : "koneksi gagal"}. Belum ada yang dihapus. Tekan Lanjutkan pemindaian.`);
    } finally { setPhase("idle"); }
  }

  async function deleteArchive() {
    if (!selected || !stories.length || phase !== "idle") return;
    const page = selected;
    const queue = stories;
    const answer = window.prompt(`Hapus permanen ${queue.length} Story arsip dari Fanpage ${page.name}?\n\nKetik HAPUS SEMUA untuk mulai:`);
    if (answer !== "HAPUS SEMUA") return;
    setPhase("delete"); stopRequested.current = false; setOutcomes([]); setMessage(`Memulai penghapusan ${queue.length} Story...`);
    const results: Outcome[] = [];
    try {
      for (let index = 0; index < queue.length && !stopRequested.current; index += 3) {
        const batch = queue.slice(index, index + 3);
        const response = await fetch("/api/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
          body: JSON.stringify({ action: "delete", pageId: page.id, token: page.access_token,
            items: batch.map(({ post_id, media_id, media_type }) => ({ post_id, media_id, media_type })) }) });
        const result = (await response.json()) as BulkResponse;
        if (!response.ok || !result.outcomes) throw new Error(result.error ?? "Respons Meta tidak diketahui. Periksa arsip sebelum mengulang.");
        results.push(...result.outcomes);
        setOutcomes([...results]);
        const successCount = results.filter((item) => item.success).length;
        setMessage(`${successCount} dari ${queue.length} berhasil dihapus (${Math.round(successCount / queue.length * 100)}%).`);
        if (result.outcomes.length !== batch.length || result.outcomes.some((item) => !item.success)) {
          const failure = result.outcomes.find((item) => !item.success);
          throw new Error(`Meta menolak Story ${failure?.postId ?? batch[0].post_id}: ${failure?.error ?? "batch tidak lengkap"}.`);
        }
      }
      setMessage(stopRequested.current
        ? `Dihentikan: ${results.filter((item) => item.success).length} dari ${queue.length} berhasil. Muat arsip lagi untuk sisa Story.`
        : `Selesai: ${results.filter((item) => item.success).length} Story berhasil dihapus. Muat arsip lagi untuk memastikan sisanya.`);
    } catch (error) {
      setMessage(`Proses berhenti setelah ${results.filter((item) => item.success).length} berhasil. ${error instanceof Error ? error.message : "Respons tidak diketahui."} Muat arsip lagi sebelum melanjutkan.`);
    } finally { setStories([]); setPhase("idle"); }
  }

  function downloadCsv() {
    const lines = ["post_id,media_id,status,kode,error", ...outcomes.map((item) => {
      const error = /^[=+\-@]/.test(item.error ?? "") ? `'${item.error}` : item.error ?? "";
      return [item.postId, item.mediaId, item.success ? "BERHASIL" : "GAGAL", item.code ?? "", `"${error.replaceAll('"', '""')}"`].join(",");
    })];
    const url = URL.createObjectURL(new Blob(["\uFEFF", lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `hasil-story-${pageId}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <main className="container">
    <h1>Hapus Story Arsip Fanpage</h1>
    <p>Hubungkan akun, pilih Fanpage, lalu hapus Story arsip secara massal.</p>

    <section className="card">
      <h2>1. Token akun Facebook</h2>
      <input aria-label="Access token akun Facebook" type="password" autoComplete="off" placeholder="Tempel token akun pengelola" value={token} disabled={phase !== "idle"}
        onChange={(event) => { setToken(event.target.value); setPages([]); setPageId(""); setStories([]); setOutcomes([]); setMessage(""); scanCheckpoint.current = null; setCanResume(false); }} />
      <button disabled={phase !== "idle" || token.trim().length < 10} onClick={() => void loadPages()}>{phase === "pages" ? "Memuat..." : "Tampilkan Fanpage"}</button>
    </section>

    {pages.length > 0 && <section className="card">
      <h2>2. Pilih Fanpage</h2>
      {pages.length > 20 && <input aria-label="Cari Fanpage" placeholder="Cari nama Fanpage" value={pageFilter} disabled={phase !== "idle"} onChange={(event) => setPageFilter(event.target.value)} />}
      <select aria-label="Pilih Fanpage" value={pageId} disabled={phase !== "idle"} onChange={(event) => { setPageId(event.target.value); setStories([]); setOutcomes([]); setScanned(0); setMessage(""); scanCheckpoint.current = null; setCanResume(false); }}>
        <option value="">-- Pilih Fanpage ({pages.length}) --</option>
        {filteredPages.map((page) => <option key={page.id} value={page.id}>{page.name} ({page.id})</option>)}
      </select>
      {selected && <button disabled={phase !== "idle"} onClick={() => void scanArchive()}>{phase === "scan" ? "Memuat arsip..." : "Muat Story arsip"}</button>}
      {selected && canResume && <button className="secondary" disabled={phase !== "idle"} onClick={() => void scanArchive(true)}>Lanjutkan pemindaian</button>}
    </section>}

    {message && <p className="result" role="status">{message}</p>}
    {phase === "scan" && <p className="note">{scanned} hasil sudah dibaca. Belum ada Story yang dihapus.</p>}
    {selected && stories.length > 0 && <section className="card">
      <h2>3. Hapus arsip</h2>
      <p><strong>{stories.length} Story arsip</strong> di {selected.name} siap dihapus. Semua halaman arsip telah diperiksa.</p>
      <p className="note">Contoh Story terawal pada hasil API:</p>
      <ul>{stories.slice(0, 3).map((story) => <li key={story.post_id}>
        {story.media_type} · {localDate(story.creation_time)} {story.url && <a href={story.url} target="_blank" rel="noopener noreferrer">Lihat</a>}
      </li>)}</ul>
      <button className="danger" disabled={phase !== "idle"} onClick={() => void deleteArchive()}>Hapus semua {stories.length} Story</button>
    </section>}

    {phase === "delete" && <section className="card">
      <h2>Penghapusan berjalan</h2>
      <p>{succeeded} berhasil dari {stories.length} Story.</p>
      <progress max={stories.length} value={succeeded} style={{ width: "100%" }} />
      <button className="secondary" disabled={stopRequested.current} onClick={() => { stopRequested.current = true; setMessage("Menghentikan setelah tiga Story yang sedang diproses..."); }}>Hentikan</button>
    </section>}

    {outcomes.length > 0 && phase === "idle" && <section className="card">
      <h2>Hasil</h2>
      <p>{succeeded} berhasil, {outcomes.length - succeeded} gagal.</p>
      <button className="secondary" onClick={downloadCsv}>Unduh laporan CSV</button>
    </section>}
    <p className="note">Token hanya dipakai selama halaman terbuka. Jangan bagikan token atau jalankan aplikasi ini di server publik tanpa pengamanan.</p>
  </main>;
}
