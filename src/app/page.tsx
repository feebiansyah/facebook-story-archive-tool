"use client";

import { useRef, useState } from "react";

type Page = { id: string; name: string; access_token: string };
type Story = { post_id: string; status: string; creation_time?: number; media_type?: string; media_id?: string; url?: string; scanAfter?: string | null };
type Result = { pages?: Page[]; after?: string | null; stories?: Story[]; scanned?: number; statuses?: Record<string, number>; success?: boolean; mediaReadable?: boolean; mediaId?: string; mediaType?: string; canDelete?: boolean | null; previewUrl?: string | null; mediaDeleted?: boolean; storyStillListed?: boolean | null; reason?: string; error?: string; code?: number; subcode?: number };
type InspectedMedia = { id: string; previewUrl?: string | null };
type LastTest = { story: Story; previewUrl?: string | null; outcome: string };
type BulkOutcome = { postId: string; mediaId: string; success: boolean; error?: string; code?: number };
type BulkResult = { stories?: Story[]; after?: string | null; scanned?: number; outcomes?: BulkOutcome[]; error?: string; code?: number };

export default function Home() {
  const [accountToken, setAccountToken] = useState("");
  const [pages, setPages] = useState<Page[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [nextStoryCursor, setNextStoryCursor] = useState<string | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [scanned, setScanned] = useState(0);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [tested, setTested] = useState(false);
  const [inspectedMedia, setInspectedMedia] = useState<Record<string, InspectedMedia>>({});
  const [lastTest, setLastTest] = useState<LastTest | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkStories, setBulkStories] = useState<Story[]>([]);
  const [bulkReport, setBulkReport] = useState<BulkOutcome[]>([]);
  const [bulkMessage, setBulkMessage] = useState("");
  const [bulkScanned, setBulkScanned] = useState(0);
  const stopBulk = useRef(false);
  const selectedPage = pages.find((page) => page.id === selectedId);

  async function run(action: "pages" | "list" | "inspect" | "deleteMedia", postId?: string, after?: string) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/probe", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({
          action, token: action === "pages" ? accountToken.trim() : selectedPage?.access_token,
          pageId: selectedPage?.id, postId, after,
        }),
      });
      const result = (await response.json()) as Result;
      if (!response.ok) {
        const codes = [result.code && `kode ${result.code}`, result.subcode && `subkode ${result.subcode}`]
          .filter(Boolean).join(", ");
        setMessage(`Permintaan gagal: ${result.error ?? "Kesalahan tidak diketahui"}${codes ? ` (${codes})` : ""}`);
        if (action === "deleteMedia") setLastTest((current) => current ? { ...current, outcome: "Meta menolak uji hapus. Media belum terkonfirmasi terhapus." } : null);
      } else if (action === "pages") {
        setPages((current) => after ? [...current, ...(result.pages ?? []).filter((item) => !current.some((p) => p.id === item.id))] : (result.pages ?? []));
        setNextCursor(result.after ?? null);
        setMessage(result.pages?.length ? `${result.pages.length} Fanpage ditemukan${after ? " pada halaman berikutnya" : ""}. Pilih Fanpage untuk cek arsip.`
          : "Belum ada Fanpage pada hasil ini. Periksa izin pages_show_list pada token akun.");
      } else if (action === "list") {
        setTested(true);
        setStories((current) => after ? [...current, ...(result.stories ?? []).filter((item) => !current.some((s) => s.post_id === item.post_id))] : (result.stories ?? []));
        setScanned((current) => (after ? current : 0) + (result.scanned ?? 0));
        setStatusCounts((current) => {
          const next = after ? { ...current } : {} as Record<string, number>;
          for (const [status, count] of Object.entries(result.statuses ?? {})) next[status] = (next[status] ?? 0) + count;
          return next;
        });
        setNextStoryCursor(result.after ?? null);
        setMessage(result.stories?.length
          ? `${result.stories.length} Story arsip ditemukan pada halaman hasil ini.`
          : result.after
            ? `Belum ada Story arsip pada ${result.scanned ?? 0} hasil ini. Masih ada halaman berikutnya; lanjutkan pencarian.`
            : "Tidak ada Story arsip yang dikembalikan Meta pada hasil yang diperiksa. Periksa apakah arsip Fanpage aktif.");
      } else if (action === "inspect") {
        if (result.mediaReadable && postId && result.mediaId &&
          (result.mediaType?.toLowerCase() === "video" || result.canDelete === true)) {
          setInspectedMedia((current) => ({ ...current, [postId]: { id: result.mediaId!, previewUrl: result.previewUrl } }));
        }
        setMessage(result.mediaReadable
          ? `Media ${result.mediaType ?? "Story"} dengan ID ${result.mediaId} bisa dibaca lewat API.${result.canDelete === true ? " Meta menandai foto ini bisa dihapus, tetapi belum membuktikan Story arsip ikut terhapus." : " Ini belum membuktikan media atau Story dapat dihapus."}`
          : `Media Story ini belum dapat dibaca lewat API: ${result.reason ?? "tidak ada informasi"}${result.code ? ` (kode ${result.code})` : ""}.`);
      } else if (action === "deleteMedia") {
        setInspectedMedia((current) => { const next = { ...current }; if (postId) delete next[postId]; return next; });
        if (result.mediaDeleted && result.storyStillListed === false) {
          setStories((current) => current.filter((story) => story.post_id !== postId));
        }
        setLastTest((current) => current ? { ...current, outcome: result.mediaDeleted
          ? result.storyStillListed === false ? "Media terhapus; Story tidak muncul pada halaman API yang dicek ulang." : "Media terhapus; status Story perlu diperiksa."
          : "Media belum terkonfirmasi terhapus." } : null);
        if (result.mediaDeleted) {
          setMessage(result.storyStillListed === true
            ? `Media berhasil dihapus menurut Meta, tetapi Story ${postId} masih terdaftar. Jangan lanjutkan penghapusan lain; periksa arsip di Meta Business Suite.`
            : `Meta mengonfirmasi media Story ${postId} terhapus. ${result.storyStillListed === false ? "Story tidak muncul pada halaman API yang dicek ulang." : "Pemeriksaan ulang daftar gagal."} Pastikan Story hilang di Meta Business Suite sebelum mencoba Story lain.`);
        } else {
          setMessage("Meta tidak mengonfirmasi penghapusan media. Jangan lanjutkan penghapusan lain.");
        }
      }
    } catch {
      setMessage("Gagal menghubungi server lokal. Periksa terminal dan koneksi internet.");
      if (action === "deleteMedia") setLastTest((current) => current ? { ...current, outcome: "Respons uji hapus tidak diketahui; periksa arsip sebelum mencoba lagi." } : null);
    } finally {
      setBusy(false);
    }
  }

  function deleteOneMedia(story: Story) {
    const mediaId = inspectedMedia[story.post_id]?.id;
    if (!mediaId || mediaId !== story.media_id) return;
    const answer = window.prompt(
      `UJI API SATU MEDIA. Story ${story.post_id} memakai media ${mediaId}. Penghapusan media dapat memengaruhi penggunaan lain dan tidak dijamin menghapus arsip Story.\n\nPastikan ini konten yang boleh dihapus permanen. Ketik HAPUS MEDIA untuk melanjutkan:`
    );
    if (answer === "HAPUS MEDIA") {
      setLastTest({ story, previewUrl: inspectedMedia[story.post_id]?.previewUrl, outcome: "Mengirim uji hapus satu media..." });
      void run("deleteMedia", story.post_id, story.scanAfter ?? undefined);
    }
  }

  async function scanAll() {
    if (!selectedPage || bulkBusy) return;
    setBulkBusy(true); setBulkStories([]); setBulkReport([]); setBulkScanned(0); setBulkMessage("Memuat Story arsip...");
    const found: Story[] = [];
    const seen = new Set<string>();
    const cursors = new Set<string>();
    let cursor: string | null = null;
    let scanned = 0;
    try {
      do {
        const response = await fetch("/api/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
          body: JSON.stringify({ action: "scan", pageId: selectedPage.id, token: selectedPage.access_token, after: cursor ?? undefined }) });
        const result = (await response.json()) as BulkResult;
        if (!response.ok) throw new Error(`${result.error ?? "Pemeriksaan gagal"}${result.code ? ` (kode ${result.code})` : ""}`);
        for (const story of result.stories ?? []) if (!seen.has(story.post_id) && !seen.has(`media:${story.media_id}`)) {
          found.push(story); seen.add(story.post_id); seen.add(`media:${story.media_id}`);
        }
        scanned += result.scanned ?? 0;
        setBulkScanned(scanned);
        setBulkMessage(`${scanned} hasil diperiksa, ${found.length} Story arsip siap ditinjau...`);
        cursor = result.after ?? null;
        if (cursor && cursors.has(cursor)) throw new Error("Meta mengulang halaman hasil; pemeriksaan dihentikan.");
        if (cursor) cursors.add(cursor);
        if (scanned > 50000) throw new Error("Batas pemeriksaan 50.000 hasil tercapai; belum ada penghapusan.");
      } while (cursor);
      setBulkStories(found);
      setBulkMessage(`${found.length} Story arsip siap. ${scanned - found.length} hasil lain atau ID media ganda dilewati. Belum ada yang dihapus.`);
    } catch (error) {
      setBulkMessage(`Pemeriksaan belum lengkap: ${error instanceof Error ? error.message : "kesalahan tidak diketahui"}. Belum ada yang dihapus.`);
    } finally { setBulkBusy(false); }
  }

  async function deleteAll() {
    if (!selectedPage || !bulkStories.length || bulkBusy) return;
    const page = selectedPage;
    const confirmed = window.prompt(`Hapus ${bulkStories.length} media Story arsip di Fanpage ${page.name}? Penghapusan permanen dan media bisa dipakai oleh konten lain. Pastikan daftar dan Fanpage benar.\n\nKetik HAPUS SEMUA untuk mulai:`);
    if (confirmed !== "HAPUS SEMUA") return;
    setBulkBusy(true); stopBulk.current = false; setBulkReport([]);
    const outcomes: BulkOutcome[] = [];
    try {
      for (let offset = 0; offset < bulkStories.length && !stopBulk.current; offset += 5) {
        const batch = bulkStories.slice(offset, offset + 5);
        const response = await fetch("/api/bulk", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
          body: JSON.stringify({ action: "delete", pageId: page.id, token: page.access_token, items: batch.map(({ post_id, media_id, media_type }) => ({ post_id, media_id, media_type })) }) });
        const result = (await response.json()) as BulkResult;
        if (!response.ok || !result.outcomes) throw new Error(result.error ?? "Respons batch tidak diketahui. Periksa arsip sebelum memulai lagi.");
        outcomes.push(...result.outcomes);
        setBulkReport([...outcomes]);
        const succeeded = outcomes.filter((item) => item.success).length;
        setBulkMessage(`${succeeded} media dihapus dari ${bulkStories.length} Story arsip; ${outcomes.length - succeeded} gagal.`);
        if (result.outcomes.length !== batch.length || result.outcomes.some((item) => !item.success)) {
          const failure = result.outcomes.find((item) => !item.success);
          throw new Error(`Berhenti pada Story ${failure?.postId ?? batch[0].post_id}: ${failure?.error ?? "hasil batch belum lengkap"}. Periksa arsip sebelum memulai ulang.`);
        }
        if (offset + 5 < bulkStories.length) await new Promise((resolve) => setTimeout(resolve, 350));
      }
      setBulkMessage(stopBulk.current
        ? `Dihentikan. ${outcomes.filter((item) => item.success).length} berhasil dari ${bulkStories.length}. Periksa arsip dan pindai ulang sebelum melanjutkan.`
        : `Selesai: ${outcomes.filter((item) => item.success).length} media berhasil dihapus. Periksa arsip Fanpage untuk memastikan Story hilang.`);
    } catch (error) {
      setBulkMessage(`Proses berhenti. ${outcomes.filter((item) => item.success).length} media berhasil. ${error instanceof Error ? error.message : "Respons tidak diketahui."}`);
    } finally { setBulkBusy(false); setBulkStories([]); }
  }

  function downloadReport() {
    const csv = ["post_id,media_id,status,kode,error", ...bulkReport.map((item) => {
      const safeError = /^[=+\-@]/.test(item.error ?? "") ? `'${item.error}` : item.error ?? "";
      return [item.postId, item.mediaId, item.success ? "BERHASIL" : "GAGAL", item.code ?? "", `"${safeError.replaceAll('"', '""')}"`].join(",");
    })].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = `story-arsip-${selectedId}-hasil.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <main className="container">
      <span className="eyebrow">UJI KELAYAKAN · PILIH FANPAGE</span>
      <h1>Facebook Story Archive Tool</h1>
      <p>Masukkan token akun pengelola, pilih Fanpage, lalu periksa arsipnya. Belum ada penghapusan massal.</p>
      <section className="card">
        <h2>1. Hubungkan akun pengelola</h2>
        <label htmlFor="account-token">Access token akun Facebook</label>
        <input id="account-token" type="password" autoComplete="off" disabled={bulkBusy} value={accountToken}
          onChange={(event) => { setAccountToken(event.target.value); setPages([]); setSelectedId(""); setStories([]); setTested(false); setNextCursor(null); setNextStoryCursor(null); setScanned(0); setStatusCounts({}); setInspectedMedia({}); setBulkStories([]); setBulkReport([]); setBulkMessage(""); }}
          placeholder="Tempel token akun pengelola Fanpage" />
        <button disabled={busy || bulkBusy || accountToken.trim().length < 10} onClick={() => void run("pages")}>Tampilkan Fanpage</button>
      </section>
      {pages.length > 0 && (
        <section className="card">
          <h2>2. Pilih Fanpage</h2>
          <label htmlFor="page-select">Fanpage ({pages.length} dimuat)</label>
          <select id="page-select" value={selectedId} disabled={bulkBusy} onChange={(event) => {
            setSelectedId(event.target.value); setStories([]); setTested(false); setMessage(""); setNextStoryCursor(null); setScanned(0); setStatusCounts({}); setInspectedMedia({}); setBulkStories([]); setBulkReport([]); setBulkMessage("");
          }}>
            <option value="">-- Pilih Fanpage --</option>
            {pages.map((page) => <option key={page.id} value={page.id}>{page.name} ({page.id})</option>)}
          </select>
          {nextCursor && <button className="secondary" disabled={busy || bulkBusy} onClick={() => void run("pages", undefined, nextCursor)}>Muat Fanpage berikutnya</button>}
          <button disabled={busy || bulkBusy || !selectedPage} onClick={() => void run("list")}>Periksa arsip Fanpage</button>
        </section>
      )}
      {message && <p className="result" role="status">{message}</p>}
      {lastTest && <section className="card" aria-label="Story yang terakhir diuji">
        <h2>Story yang terakhir diuji</h2>
        {lastTest.previewUrl && <img src={lastTest.previewUrl} alt="Pratinjau Story yang diuji" style={{ width: 130, maxHeight: 230, objectFit: "contain" }} />}
        <p>{lastTest.story.media_type ?? "Story"} · {lastTest.story.creation_time ? new Date(lastTest.story.creation_time * 1000).toLocaleString("id-ID") : "Tanggal tidak tersedia"}</p>
        <p>ID Story: {lastTest.story.post_id} · ID media: {lastTest.story.media_id ?? "tidak tersedia"}</p>
        {lastTest.story.url && <a href={lastTest.story.url} target="_blank" rel="noopener noreferrer">Buka Story yang diuji di Facebook</a>}
        <p>{lastTest.outcome}</p>
      </section>}
      {tested && <section className="card">
        <h2>Hasil pemeriksaan</h2>
        {lastTest && <p className="note">Angka di bawah berasal dari pembacaan sebelum uji hapus. Tekan Periksa arsip Fanpage untuk memperbarui.</p>}
        <p>Meta mengembalikan {scanned} Story: {Object.entries(statusCounts).map(([status, count]) => `${status} ${count}`).join(", ") || "tanpa data"}. Story arsip yang bisa dipilih: {stories.length}.</p>
        {nextStoryCursor && <button className="secondary" disabled={busy || bulkBusy} onClick={() => void run("list", undefined, nextStoryCursor)}>Periksa halaman Story berikutnya</button>}
      </section>}
      {tested && stories.length > 0 && (
        <section className="card">
          <h2>3. Periksa jalur media (opsional)</h2>
          <p className="note">Periksa media Story dahulu. Uji hapus media hanya untuk satu konten yang memang boleh dihapus permanen; penghapusan media belum terbukti menghapus arsip Story.</p>
          <ul className="stories">{stories.map((story) => (
            <li key={story.post_id}>
              <div>
                {inspectedMedia[story.post_id]?.previewUrl &&
                  <img src={inspectedMedia[story.post_id].previewUrl!} alt="Pratinjau Story" style={{ width: 100, maxHeight: 180, objectFit: "contain" }} />}
                <strong>{story.media_type ?? "Story"} · {story.post_id}</strong>
                <span>{story.creation_time ? new Date(story.creation_time * 1000).toLocaleString("id-ID") : "Tanggal tidak tersedia"}</span>
                {story.url && <a href={story.url} target="_blank" rel="noopener noreferrer">Lihat Story di Facebook</a>}
              </div>
              <div className="actions">
                <button className="secondary" disabled={busy || bulkBusy} onClick={() => void run("inspect", story.post_id, story.scanAfter ?? undefined)}>Periksa media</button>
                {inspectedMedia[story.post_id]?.id === story.media_id &&
                  <button className="danger" disabled={busy || bulkBusy} onClick={() => deleteOneMedia(story)}>Uji hapus media ini</button>}
              </div>
            </li>
          ))}</ul>
        </section>
      )}
      {selectedPage && <section className="card">
        <h2>Hapus massal Story arsip</h2>
        <p className="note">Satu Fanpage yang dipilih. Muat seluruh arsip dahulu, tinjau jumlah dan contoh Story, lalu mulai penghapusan lewat API. Biarkan tab ini terbuka selama proses.</p>
        <button className="secondary" disabled={busy || bulkBusy} onClick={() => void scanAll()}>Muat seluruh Story arsip</button>
        {bulkMessage && <p className="result" role="status">{bulkMessage}</p>}
        {bulkScanned > 0 && <p>{bulkScanned} hasil telah diperiksa.</p>}
        {bulkStories.length > 0 && <>
          <p><strong>{bulkStories.length} Story arsip</strong> akan diproses di {selectedPage.name}. Contoh lima yang pertama:</p>
          <ul>{bulkStories.slice(0, 5).map((story) => <li key={story.post_id}>
            {story.media_type} · {story.creation_time ? new Date(story.creation_time * 1000).toLocaleString("id-ID") : story.post_id} {story.url && <a href={story.url} target="_blank" rel="noopener noreferrer">Lihat</a>}
          </li>)}</ul>
          <button className="danger" disabled={bulkBusy} onClick={() => void deleteAll()}>Hapus {bulkStories.length} Story arsip</button>
        </>}
        {bulkBusy && bulkStories.length > 0 && <button className="secondary" onClick={() => { stopBulk.current = true; setBulkMessage("Menghentikan setelah batch berjalan selesai..."); }}>Hentikan setelah batch ini</button>}
        {bulkReport.length > 0 && <button className="secondary" disabled={bulkBusy} onClick={downloadReport}>Unduh hasil CSV ({bulkReport.length})</button>}
      </section>}
      <p className="note">Token tidak disimpan. Jangan unggah token ke GitHub atau bagikan dalam chat.</p>
    </main>
  );
}
