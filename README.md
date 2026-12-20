# Facebook Story Archive Tool

Uji kelayakan kecil: masukkan token akun pengelola, pilih Fanpage dari daftar, lalu periksa Story per halaman (hingga 25 hasil per permintaan). Jika Anda memilihnya, coba menghapus **satu** Story yang memang boleh dihapus. Belum ada penghapusan massal.

## Jalankan di komputer sendiri

Butuh Node.js 20.9 atau lebih baru. Di folder proyek:

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Masukkan **User access token** dari akun Facebook pengelola yang memiliki izin `pages_show_list`, lalu klik **Tampilkan Fanpage**. Daftar diambil melalui `/me/accounts`; jika ada lebih dari 100, gunakan **Muat Fanpage berikutnya**. Pilih salah satu Fanpage dari daftar. Aplikasi memakai Page token yang diberikan oleh Meta untuk Fanpage tersebut secara otomatis. Arsip Story harus aktif pada Fanpage.

Tekan **Periksa arsip Fanpage**. Hasil menunjukkan jumlah Story yang dikembalikan Meta serta statusnya. Jika ada halaman selanjutnya, klik **Periksa halaman Story berikutnya**; hasil awal yang kosong belum membuktikan seluruh arsip kosong. Jika terlihat Story dan Anda mendapat izin untuk menghapusnya, tekan **Uji hapus ini** pada satu Story yang aman dihapus, lalu ketik `HAPUS`. Meta dapat menolak operasi DELETE meskipun pembacaan berhasil. Catat pesan dan kode kesalahannya sebagai hasil uji; jangan sertakan token dalam laporan.

Jika DELETE `post_id` ditolak, tombol **Periksa media** membaca `media_id` terkait tanpa menghapus apa pun. Hasil ini hanya menguji apakah objek foto/video dapat diakses; tidak berarti menghapus media akan otomatis menghapus Story arsip. Jangan mencoba DELETE media tanpa memastikan dampaknya.

Token akun dan Page token hasil `/me/accounts` hanya berada di memori halaman dan dikirim ke endpoint server lokal saat tombol ditekan. Token tidak disimpan ke file atau database dan tidak sengaja dicetak ke log. Server meneruskan token ke Meta melalui header Authorization. Jalankan hanya secara lokal; jangan memasukkan token pada deployment publik tanpa autentikasi. Jangan commit token, app secret, atau file `.env` ke GitHub.

## Makna hasil

- GET berhasil dan ada Story `ARCHIVED`: pembacaan arsip terbukti untuk Fanpage tersebut.
- DELETE mengembalikan `success: true`: penghapusan satu Story terbukti untuk Fanpage dan akses tersebut; selanjutnya baru desain penghapusan massal dengan konfirmasi dan laporan.
- Meta menolak DELETE: catat kode/error; jangan menjanjikan penghapusan massal sebelum penyebabnya dipastikan.
- Jika DELETE terhadap `post_id` menghasilkan kode 100/subkode 33, aplikasi menonaktifkan uji hapus lain pada Fanpage tersebut selama sesi ini. Ini membuktikan metode tersebut ditolak untuk akses yang diuji, bukan membuktikan semua kemungkinan integrasi Meta mustahil.
- Daftar kosong: belum membuktikan bahwa endpoint tidak didukung; periksa arsip Fanpage dan hak akses.
