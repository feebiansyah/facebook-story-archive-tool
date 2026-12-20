"use client";

import { useState } from "react";

type Story = { post_id: string; status: string; creation_time?: number; media_type?: string; url?: string };
type Result = { stories?: Story[]; success?: boolean; error?: string; code?: number; subcode?: number };

export default function Home() {
  const [pageId, setPageId] = useState("");
  const [pageToken, setPageToken] = useState("");
  const [stories, setStories] = useState<Story[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [tested, setTested] = useState(false);

  async function run(action: "list" | "delete", postId?: string) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/probe", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ action, pageId: pageId.trim(), pageToken: pageToken.trim(), postId }),
      });
      const result = (await response.json()) as Result;
      if (!response.ok) {
        const detail = [result.code && `kode ${result.code}`, result.subcode && `subkode ${result.subcode}`]
          .filter(Boolean).join(", ");
        setMessage(`Meta menolak permintaan: ${result.error ?? "Kesalahan tidak diketahui"}${detail ? ` (${detail})` : ""}`);
      } else if (action === "list") {
        setTested(true);
        setStories(result.stories ?? []);
        setMessage(result.stories?.length
          ? `Berhasil membaca ${result.stories.length} Story arsip dari Fanpage ini.`
          : "Permintaan berhasil, tetapi tidak ada Story arsip pada hasil pertama. Periksa pengaturan arsip Fanpage.");
      } else if (result.success) {
        setStories((items) => items.filter((item) => item.post_id !== postId));
        setMessage(`Meta mengembalikan success: true untuk Story ${postId}. Penghapusan satu Story terbukti berhasil.`);
      } else {
        setMessage("Meta tidak mengonfirmasi penghapusan Story ini.");
      }
    } catch {
      setMessage("Gagal menghubungi server lokal. Periksa terminal dan koneksi internet.");
    } finally {
      setBusy(false);
    }
  }

  function deleteOne(story: Story) {
    const answer = window.prompt(`Story ${story.post_id} akan dihapus PERMANEN dari Fanpage ${pageId}.\n\nKetik HAPUS untuk menguji satu Story ini:`);
    if (answer === "HAPUS") void run("delete", story.post_id);
  }

  return (
    <main className="container">
      <span className="eyebrow">UJI KELAYAKAN · SATU FANPAGE</span>
      <h1>Facebook Story Archive Tool</h1>
      <p>Uji cepat apakah akses Fanpage Anda bisa membaca arsip dan menghapus satu Story. Tidak ada penghapusan massal di versi ini.</p>
      <section className="card">
        <h2>1. Masukkan akses Fanpage</h2>
        <p className="note">Gunakan <strong>Page access token</strong> untuk Fanpage yang Anda kelola. Input ini hanya dipakai saat tombol ditekan dan tidak disimpan oleh aplikasi.</p>
        <label htmlFor="page-id">Page ID</label>
        <input id="page-id" inputMode="numeric" autoComplete="off" value={pageId}
          onChange={(event) => { setPageId(event.target.value); setStories([]); setTested(false); }} placeholder="Contoh: 123456789" />
        <label htmlFor="page-token">Page access token</label>
        <input id="page-token" type="password" autoComplete="off" value={pageToken}
          onChange={(event) => { setPageToken(event.target.value); setStories([]); setTested(false); }} placeholder="Tempel token Fanpage di sini" />
        <button disabled={busy || !/^\d+$/.test(pageId.trim()) || !pageToken.trim()} onClick={() => void run("list")}>
          {busy ? "Memeriksa…" : "2. Cek maksimal 5 Story arsip"}
        </button>
      </section>
      {message && <p className="result" role="status">{message}</p>}
      {tested && stories.length > 0 && (
        <section className="card">
          <h2>3. Uji hapus satu Story (opsional)</h2>
          <p className="note">Pilih hanya Story yang memang boleh dihapus. Tombol hapus meminta Anda mengetik HAPUS. Tindakan ini permanen.</p>
          <ul className="stories">{stories.map((story) => (
            <li key={story.post_id}>
              <div>
                <strong>{story.media_type ?? "Story"} · {story.post_id}</strong>
                <span>{story.creation_time ? new Date(story.creation_time * 1000).toLocaleString("id-ID") : "Tanggal tidak tersedia"}</span>
                {story.url && <a href={story.url} target="_blank" rel="noopener noreferrer">Lihat Story di Facebook</a>}
              </div>
              <button className="danger" disabled={busy || story.status !== "ARCHIVED"} onClick={() => deleteOne(story)}>Uji hapus ini</button>
            </li>
          ))}</ul>
        </section>
      )}
      <p className="note">Jangan unggah token atau tangkapan layar yang memperlihatkan token ke GitHub atau chat.</p>
    </main>
  );
}
