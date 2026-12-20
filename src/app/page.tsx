export default function Home() {
  return (
    <main className="container">
      <span className="eyebrow">PROYEK AWAL</span>
      <h1>Facebook Story Archive Tool</h1>
      <p>
        Halaman awal untuk meninjau Story arsip dari Fanpage yang Anda kelola.
        Integrasi Meta Graph API akan ditambahkan setelah uji akses dan izin berhasil.
      </p>
      <section className="card" aria-label="Tahap pengembangan">
        <h2>Rencana fitur</h2>
        <ol>
          <li>Hubungkan akun dan tampilkan Fanpage yang tersedia.</li>
          <li>Tinjau Story arsip menurut Fanpage dan tanggal.</li>
          <li>Uji penghapusan satu Story pada Fanpage milik Anda.</li>
          <li>Tambahkan pilihan dan penghapusan massal bila API mengizinkan.</li>
        </ol>
      </section>
      <p className="note">Belum ada token yang diminta atau Story yang dihapus oleh versi ini.</p>
    </main>
  );
}
