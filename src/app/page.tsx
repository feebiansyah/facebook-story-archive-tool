"use client";

import { useRef, useState } from "react";

type Page = { id: string; name: string; access_token: string };
type Story = { post_id: string; media_id: string; media_type: string; status: string; creation_time?: number; url?: string };
type Outcome = { postId: string; mediaId: string; success: boolean; error?: string; code?: number };
type PagesResponse = { pages?: Page[]; after?: string | null; error?: string; code?: number };
type BulkResponse = { stories?: Story[]; after?: string | null; scanned?: number; outcomes?: Outcome[]; error?: string; code?: number; retryable?: boolean; reduceLimit?: boolean; outOfRange?: boolean };
type Phase = "idle" | "pages" | "scan" | "delete";
type TimeWindow = { since: number; until: number; after: string | null; limit: number; cursors: Set<string> };
type ScanCheckpoint = { pageId: string; after: string | null; stories: Story[]; checked: number; cursors: Set<string>; limit: number; windows: TimeWindow[] | null };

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
        if (!response.ok) throw new Error(result.code === 4
          ? "Meta membatasi permintaan aplikasi (kode 4). Hentikan percobaan dan tunggu batas pulih; mengganti Fanpage tidak akan membantu."
          : result.error ?? `HTTP ${response.status}`);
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
    let windows = previous?.windows ?? null;
    const save = () => { scanCheckpoint.current = { pageId: page.id, after, stories: found, checked, cursors, limit, windows }; };
    save();
    setPhase("scan"); setCanResume(false); setStories([]); setOutcomes([]); setScanned(checked); setMessage(`${resume ? "Melanjutkan" : "Memuat"} arsip ${page.name} dari ${checked} hasil...`);
    try {
      scanLoop: while (true) {
        const window = windows?.[windows.length - 1];
        if (windows && !window) break;
        let pageLimit = window?.limit ?? limit;
        const cursor = window?.after ?? after;
        let result: BulkResponse | null = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          let retryable = true;
          try {
            const response = await fetch("/api/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
              body: JSON.stringify({ action: "scan", pageId: page.id, token: page.access_token, after: cursor ?? undefined, limit: pageLimit,
                since: window?.since, until: window?.until }) });
            const data = (await response.json()) as BulkResponse;
            if (!response.ok) {
              if ([4, 17, 32, 613, 80001].includes(data.code ?? 0)) {
                retryable = false;
                throw new Error(`Meta membatasi permintaan API (kode ${data.code}). Hentikan percobaan; lanjutkan setelah batas pulih.`);
              }
              if (data.reduceLimit && pageLimit > 5) {
                pageLimit = pageLimit === 100 ? 25 : pageLimit === 25 ? 10 : 5;
                if (window) window.limit = pageLimit; else limit = pageLimit;
                save();
                setMessage(`Meta membatasi data setelah ${checked} hasil. Mencoba halaman lebih kecil (${pageLimit})...`);
                attempt = -1;
                continue;
              }
              if (data.reduceLimit && pageLimit === 5) {
                if (!window) {
                  const oldest = Math.min(...found.map((story) => story.creation_time ?? Infinity));
                  if (!Number.isFinite(oldest)) throw new Error("Meta membatasi arsip dan tanggal Story tidak tersedia untuk memisahkan pencarian.");
                  const parts: TimeWindow[] = [];
                  for (let upper = Math.min(Math.floor(Date.now() / 1000) + 86400, oldest + 1); upper > 1072915200;) {
                    const lower = Math.max(1072915200, upper - 180 * 86400);
                    parts.push({ since: lower, until: upper, after: null, limit: 100, cursors: new Set() });
                    upper = lower;
                  }
                  windows = parts.reverse();
                } else {
                  const middle = Math.floor((window.since + window.until) / 2);
                  if (middle <= window.since) throw new Error("Meta tetap membatasi arsip pada rentang waktu terkecil.");
                  windows!.pop();
                  windows!.push({ since: window.since, until: middle, after: null, limit: 100, cursors: new Set() });
                  windows!.push({ since: middle, until: window.until, after: null, limit: 100, cursors: new Set() });
                }
                save();
                setMessage(`Meta membatasi halaman setelah ${checked} hasil. Arsip dilanjutkan per rentang tanggal...`);
                continue scanLoop;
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
        if (result.outOfRange) throw new Error("Meta tidak menerapkan filter tanggal pada arsip; hasil tidak dapat dianggap lengkap.");
        for (const story of result.stories ?? []) if (!ids.has(story.media_id)) { found.push(story); ids.add(story.media_id); }
        checked += result.scanned ?? 0;
        setScanned(checked);
        setMessage(`${checked} hasil diperiksa, ${found.length} Story arsip ditemukan...`);
        if (window) {
          window.after = result.after ?? null;
          if (window.after && window.cursors.has(window.after)) throw new Error("Meta mengulang halaman Story pada satu rentang tanggal.");
          if (window.after) window.cursors.add(window.after);
          else windows!.pop();
        } else {
          after = result.after ?? null;
          if (after && cursors.has(after)) throw new Error("Meta mengulang halaman Story.");
          if (after) cursors.add(after);
        }
        if (found.length > 50000) throw new Error("Batas 50.000 Story tercapai.");
        save();
        if (!windows && !after) break;
      }
      setStories(found);
      scanCheckpoint.current = null;
      setMessage(found.length ? `${found.length} Story arsip siap dihapus. ${checked - found.length} hasil lain atau duplikat dilewati.` : "Tidak ada Story arsip yang dapat dihapus pada Fanpage ini.");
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
