# Hapus Story Arsip Fanpage

Tool lokal untuk menghapus Story arsip Fanpage lewat Meta Graph API. Satu Story video sudah diuji: `DELETE /{media_id}` dikonfirmasi Meta, Story hilang dari hasil API, dan halaman video yang sama di Meta Business Suite tidak dapat ditemukan setelah refresh. Hasil setiap Fanpage lain tetap bergantung pada izin dan respons Meta.

## Jalankan

Butuh Node.js 20.9 atau lebih baru:

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Alurnya:

1. Tempel User access token akun pengelola, tekan **Tampilkan Fanpage**. Semua halaman daftar Fanpage dimuat otomatis. Gunakan pencarian nama jika daftar panjang.
2. Pilih satu Fanpage, tekan **Muat Story arsip**. Seluruh halaman arsip dipindai sampai selesai, tanpa penghapusan. Jika Meta meminta data lebih sedikit, ukuran halaman otomatis turun dari 100 ke 25, 10, lalu 5 Story; bila masih dibatasi, pemindaian mencoba membagi arsip ke rentang tanggal dan memecah rentang yang terlalu padat. Jika koneksi terputus, tool mencoba ulang lalu menyediakan **Lanjutkan pemindaian** dari hasil terakhir yang sudah dibaca selama tab tetap terbuka. Tombol hapus hanya muncul setelah seluruh pemindaian selesai. Jika Meta mengabaikan filter tanggal, aplikasi berhenti alih-alih menganggap hasil parsial lengkap.
3. Periksa nama Fanpage dan jumlahnya. Tekan **Hapus semua … Story**, lalu ketik `HAPUS SEMUA`. Media diproses dalam kelompok tiga secara bersamaan. Tool berhenti jika Meta menolak salah satu, atau setelah kelompok berjalan bila Anda tekan **Hentikan**.
4. Unduh laporan CSV dan pindai arsip lagi untuk mengetahui sisa Story.

Penghapusan permanen. Media mungkin dipakai oleh konten lain. Jangan tutup tab selama proses berjalan; jika koneksi terputus, pindai ulang arsip sebelum mengulang. Token akun dan Page token hanya disimpan di memori halaman dan diteruskan ke server lokal saat dipakai. Jangan bagikan token, masukkan ke GitHub, atau jalankan aplikasi ini pada server publik tanpa autentikasi.

Jika Meta mengembalikan kode `4` (*Application request limit reached*), aplikasi yang menerbitkan token mencapai batas permintaan. Hentikan percobaan dan tunggu hingga Meta memulihkan akses; mengganti Fanpage atau mengulang tombol tidak mempercepat pemulihan. Tool tidak menjadwalkan pemulihan otomatis karena lama pembatasan ditentukan Meta.
