"use client";

import { useState } from "react";

type Page = { id: string; name: string; access_token: string };
type Story = { post_id: string; status: string; creation_time?: number; media_type?: string; media_id?: string; url?: string; scanAfter?: string | null };
type Result = { pages?: Page[]; after?: string | null; stories?: Story[]; scanned?: number; statuses?: Record<string, number>; success?: boolean; mediaReadable?: boolean; mediaId?: string; mediaType?: string; canDelete?: boolean | null; mediaDeleted?: boolean; storyStillListed?: boolean | null; reason?: string; error?: string; code?: number; subcode?: number };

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
  const [inspectedMedia, setInspectedMedia] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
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
          setInspectedMedia((current) => ({ ...current, [postId]: result.mediaId! }));
        }
        setMessage(result.mediaReadable
          ? `Media ${result.mediaType ?? "Story"} dengan ID ${result.mediaId} bisa dibaca lewat API.${result.canDelete === true ? " Meta menandai foto ini bisa dihapus, tetapi belum membuktikan Story arsip ikut terhapus." : " Ini belum membuktikan media atau Story dapat dihapus."}`
          : `Media Story ini belum dapat dibaca lewat API: ${result.reason ?? "tidak ada informasi"}${result.code ? ` (kode ${result.code})` : ""}.`);
      } else if (action === "deleteMedia") {
        setInspectedMedia((current) => { const next = { ...current }; if (postId) delete next[postId]; return next; });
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
    } finally {
      setBusy(false);
    }
  }

  function deleteOneMedia(story: Story) {
    const mediaId = inspectedMedia[story.post_id];
    if (!mediaId || mediaId !== story.media_id) return;
    const answer = window.prompt(
      `UJI API SATU MEDIA. Story ${story.post_id} memakai media ${mediaId}. Penghapusan media dapat memengaruhi penggunaan lain dan tidak dijamin menghapus arsip Story.\n\nPastikan ini konten yang boleh dihapus permanen. Ketik HAPUS MEDIA untuk melanjutkan:`
    );
    if (answer === "HAPUS MEDIA") void run("deleteMedia", story.post_id, story.scanAfter ?? undefined);
  }

  return (
    <main className="container">
      <span className="eyebrow">UJI KELAYAKAN · PILIH FANPAGE</span>
      <h1>Facebook Story Archive Tool</h1>
      <p>Masukkan token akun pengelola, pilih Fanpage, lalu periksa arsipnya. Belum ada penghapusan massal.</p>
      <section className="card">
        <h2>1. Hubungkan akun pengelola</h2>
        <label htmlFor="account-token">Access token akun Facebook</label>
        <input id="account-token" type="password" autoComplete="off" value={accountToken}
          onChange={(event) => { setAccountToken(event.target.value); setPages([]); setSelectedId(""); setStories([]); setTested(false); setNextCursor(null); setNextStoryCursor(null); setScanned(0); setStatusCounts({}); setInspectedMedia({}); }}
          placeholder="Tempel token akun pengelola Fanpage" />
        <button disabled={busy || accountToken.trim().length < 10} onClick={() => void run("pages")}>Tampilkan Fanpage</button>
      </section>
      {pages.length > 0 && (
        <section className="card">
          <h2>2. Pilih Fanpage</h2>
          <label htmlFor="page-select">Fanpage ({pages.length} dimuat)</label>
          <select id="page-select" value={selectedId} onChange={(event) => {
            setSelectedId(event.target.value); setStories([]); setTested(false); setMessage(""); setNextStoryCursor(null); setScanned(0); setStatusCounts({}); setInspectedMedia({});
          }}>
            <option value="">-- Pilih Fanpage --</option>
            {pages.map((page) => <option key={page.id} value={page.id}>{page.name} ({page.id})</option>)}
          </select>
          {nextCursor && <button className="secondary" disabled={busy} onClick={() => void run("pages", undefined, nextCursor)}>Muat Fanpage berikutnya</button>}
          <button disabled={busy || !selectedPage} onClick={() => void run("list")}>Periksa arsip Fanpage</button>
        </section>
      )}
      {message && <p className="result" role="status">{message}</p>}
      {tested && <section className="card">
        <h2>Hasil pemeriksaan</h2>
        <p>Meta mengembalikan {scanned} Story: {Object.entries(statusCounts).map(([status, count]) => `${status} ${count}`).join(", ") || "tanpa data"}. Story arsip yang bisa dipilih: {stories.length}.</p>
        {nextStoryCursor && <button className="secondary" disabled={busy} onClick={() => void run("list", undefined, nextStoryCursor)}>Periksa halaman Story berikutnya</button>}
      </section>}
      {tested && stories.length > 0 && (
        <section className="card">
          <h2>3. Periksa jalur media (opsional)</h2>
          <p className="note">Periksa media Story dahulu. Uji hapus media hanya untuk satu konten yang memang boleh dihapus permanen; penghapusan media belum terbukti menghapus arsip Story.</p>
          <ul className="stories">{stories.map((story) => (
            <li key={story.post_id}>
              <div>
                <strong>{story.media_type ?? "Story"} · {story.post_id}</strong>
                <span>{story.creation_time ? new Date(story.creation_time * 1000).toLocaleString("id-ID") : "Tanggal tidak tersedia"}</span>
                {story.url && <a href={story.url} target="_blank" rel="noopener noreferrer">Lihat Story di Facebook</a>}
              </div>
              <div className="actions">
                <button className="secondary" disabled={busy} onClick={() => void run("inspect", story.post_id, story.scanAfter ?? undefined)}>Periksa media</button>
                {inspectedMedia[story.post_id] === story.media_id &&
                  <button className="danger" disabled={busy} onClick={() => deleteOneMedia(story)}>Uji hapus media ini</button>}
              </div>
            </li>
          ))}</ul>
        </section>
      )}
      <p className="note">Token tidak disimpan. Jangan unggah token ke GitHub atau bagikan dalam chat.</p>
    </main>
  );
}
