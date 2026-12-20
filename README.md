# Facebook Story Archive Tool

Tool lokal untuk membaca Story arsip dan menghapus media Story lewat Graph API. Percobaan satu media mengembalikan `success: true`; API tidak menampilkan lagi Story itu, dan perbandingan tangkapan layar arsip memperlihatkan satu video 5 detik hilang. Hapus massal tersedia untuk Fanpage yang dipilih, dengan pratinjau jumlah, konfirmasi, tombol hentikan, serta laporan CSV. Dampak penghapusan media pada konten lain tetap perlu dipertimbangkan.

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

Percobaan sebelumnya pada `DELETE /{post_id}` ditolak Meta dengan kode 100/subkode 33. Repo lama `fb-page-cleaner` dan `fanpage-cleaner` bekerja untuk Page Post biasa. Jalur media memakai `DELETE /{media_id}` untuk foto/video; Meta belum menjamin bahwa semua Story arsip akan berperilaku sama seperti Story uji pertama.

## Hapus massal

Pilih Fanpage, tekan **Muat seluruh Story arsip**, lalu lihat jumlah dan lima contoh pertama. Semua halaman hasil dibaca sebelum ada penghapusan. Jika jumlah dan Fanpage sudah benar, tekan **Hapus … Story arsip** dan ketik `HAPUS SEMUA`. Tool memproses hingga lima media per batch, memverifikasi setiap ID sebelum DELETE, dan berhenti saat ada kesalahan. Tombol **Hentikan setelah batch ini** menghentikan batch berikutnya. Jangan tutup tab saat berjalan. Setelah selesai, unduh CSV berisi ID dan hasil; pindai ulang dan periksa arsip di Meta Business Suite. Jika proses terputus atau Meta tidak merespons, periksa Story terakhir sebelum mengulang.

Token akun dan Page token hanya ada di memori halaman, dikirim ke endpoint server lokal saat tombol ditekan, dan tidak disimpan ke file atau database. Jalankan secara lokal. Jangan commit token atau file `.env` ke GitHub, dan jangan masukkan token pada deployment publik tanpa autentikasi.
