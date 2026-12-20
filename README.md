# Facebook Story Archive Tool

Uji kelayakan API untuk membaca Story arsip dan menguji penghapusan **satu media** dari Fanpage. Belum ada fitur hapus massal karena hubungan antara penghapusan media dan hilangnya Story arsip harus dibuktikan terlebih dahulu.

## Jalankan

Butuh Node.js 20.9 atau lebih baru. Di folder proyek:

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Masukkan User access token akun pengelola yang memiliki izin `pages_show_list`, lalu klik **Tampilkan Fanpage**. Aplikasi mengambil Page access token melalui `/me/accounts`. Pilih Fanpage dan tekan **Periksa arsip Fanpage**. Bila masih ada halaman hasil berikutnya, gunakan tombol lanjut.

Pada satu Story arsip yang memang boleh dihapus permanen:

1. Tekan **Periksa media**. Ini hanya GET pada `media_id` Story; belum menghapus apa pun. Jika Meta menyediakan gambar media, pratinjau muncul di samping tanggal dan tautan Story.
2. Jika media terbaca dan tombol **Uji hapus media ini** tersedia, pilih hanya satu Story percobaan. Media bisa dipakai oleh konten lain. Ketik `HAPUS MEDIA` saat diminta. Aplikasi melakukan `DELETE /{media_id}` sekali dengan Page token, kemudian membaca ulang daftar Story.
3. Kotak **Story yang terakhir diuji** tetap menampilkan pratinjau, tanggal, ID, dan tautan setelah penghapusan selama halaman belum ditutup. Cocokkan gambar serta tanggalnya di **Meta Business Suite → Konten → Cerita → Diarsipkan**. Hanya jika Story benar-benar hilang dan tidak ada dampak lain, jalur API ini layak dijadikan dasar desain hapus massal. Catat hasilnya tanpa membagikan token.

Percobaan sebelumnya pada `DELETE /{post_id}` ditolak Meta dengan kode 100/subkode 33. Repo lama `fb-page-cleaner` dan `fanpage-cleaner` bekerja untuk Page Post biasa; metode itu tidak membuktikan Story arsip dapat dihapus. Meta mendokumentasikan operasi DELETE untuk objek foto/video, tetapi belum ada jaminan bahwa penghapusan media Story juga menghapus entri arsipnya.

Token akun dan Page token hanya ada di memori halaman, dikirim ke endpoint server lokal saat tombol ditekan, dan tidak disimpan ke file atau database. Jalankan secara lokal. Jangan commit token atau file `.env` ke GitHub, dan jangan masukkan token pada deployment publik tanpa autentikasi.
