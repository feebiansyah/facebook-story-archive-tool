# Hapus Story Arsip Fanpage

Tool lokal untuk menghapus Story arsip Fanpage lewat Meta Graph API. Satu Story video pernah diuji: `DELETE /{media_id}` dikonfirmasi Meta, lalu halaman Story yang sama di Meta Business Suite tidak dapat ditemukan. Penghapusan massal pada ribuan Story belum terbukti selesai tanpa batas kuota Meta.

## Jalankan

Butuh Node.js 20.9 atau lebih baru:

```bash
npm install
npm run dev
```

Buka http://localhost:3000:

1. Tempel User access token akun pengelola dan tekan **Tampilkan Fanpage**. Daftar Fanpage dimuat otomatis.
2. Pilih Fanpage dan tekan **Muat Story arsip**. Tool hanya membaca halaman pertama, hingga 100 Story, tanpa menyisir ribuan arsip sebelum mulai.
3. Jika Fanpage benar, tekan **Hapus semua Story arsip** dan ketik `HAPUS SEMUA`. Tool menghapus hingga tiga media secara bersamaan, menunggu sekitar 800 ms antar kelompok, lalu memuat kembali halaman pertama dan melanjutkan. Total arsip tidak diketahui di awal.
4. Jika header pemakaian Meta mencapai 70%, tempo diperlambat; pada 90%, tool jeda 60 detik. Jika Meta menolak salah satu permintaan, proses berhenti. Unduh laporan CSV; setelah kuota pulih, muat arsip kembali untuk melanjutkan sisa Story.

Jangan tutup tab selama proses berjalan. Permintaan DELETE yang responsnya terputus **tidak** diulang otomatis karena statusnya belum pasti. Token akun dan Page token hanya ada di memori halaman dan dikirim ke server lokal saat digunakan. Penghapusan media permanen dan bisa memengaruhi konten lain yang memakai media sama. Jangan bagikan token atau pasang tool ini di server publik tanpa autentikasi.

Service Railway `modest-fulfillment / fb-page-cleaner` sebelumnya memakai satu DELETE per postingan, paralel terbatas, jeda, dan header pemakaian kuota. Tool Story sekarang memakai pola serupa: satu DELETE per `media_id` yang berasal dari daftar Story arsip, tanpa GET tambahan per Story. Ini mengurangi panggilan API dibanding versi sebelumnya, tetapi tidak mengubah batas kuota aplikasi Meta.
