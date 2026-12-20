# Facebook Story Archive Tool

Uji kelayakan kecil untuk satu Fanpage: membaca maksimal lima Story arsip dan, jika Anda memilihnya, mencoba menghapus **satu** Story yang memang boleh dihapus. Belum ada penghapusan massal.

## Jalankan di komputer sendiri

Butuh Node.js 20.9 atau lebih baru. Di folder proyek:

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Isi **Page ID** dan **Page access token** dari Fanpage yang Anda kelola. Token akun pribadi tidak otomatis berfungsi untuk endpoint ini; pilih Page token di Meta Graph API Explorer atau peroleh dari aplikasi Meta yang memiliki izin Page yang sesuai. Arsip Story harus aktif pada Fanpage.

Tekan **Cek maksimal 5 Story arsip**. Jika terlihat Story dan Anda mendapat izin untuk menghapusnya, tekan **Uji hapus ini** pada satu Story yang aman dihapus, lalu ketik `HAPUS`. Meta dapat menolak operasi DELETE meskipun pembacaan berhasil. Catat pesan dan kode kesalahannya sebagai hasil uji; jangan sertakan token dalam laporan.

Token hanya berada di memori halaman dan dikirim ke endpoint server lokal saat tombol ditekan. Token tidak disimpan ke file atau database dan tidak sengaja dicetak ke log. Server meneruskan token ke Meta melalui header Authorization. Hindari memasukkan token pada situs yang tidak Anda percayai atau deployment publik tanpa autentikasi. Jangan commit token, app secret, atau file `.env` ke GitHub.

## Makna hasil

- GET berhasil dan ada Story `ARCHIVED`: pembacaan arsip terbukti untuk Fanpage tersebut.
- DELETE mengembalikan `success: true`: penghapusan satu Story terbukti untuk Fanpage dan akses tersebut; selanjutnya baru desain penghapusan massal dengan konfirmasi dan laporan.
- Meta menolak DELETE: catat kode/error; jangan menjanjikan penghapusan massal sebelum penyebabnya dipastikan.
- Daftar kosong: belum membuktikan bahwa endpoint tidak didukung; periksa arsip Fanpage dan hak akses.
