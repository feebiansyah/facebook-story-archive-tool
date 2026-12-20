# Facebook Story Archive Tool

Kerangka awal aplikasi web untuk meninjau Story arsip Fanpage Facebook. Saat ini hanya halaman pengantar; **belum terhubung ke Meta dan belum bisa menghapus Story**.

## Menjalankan secara lokal

Butuh Node.js yang kompatibel dengan Next.js 16 (minimal 20.9).

```bash
npm install
npm run dev
```

Buka http://localhost:3000.

## Rencana integrasi

1. Gunakan aplikasi Meta dan izin yang sesuai untuk mendapatkan Page access token dari akun pengelola Fanpage.
2. Baca daftar Fanpage dan Story berstatus `ARCHIVED` lewat Graph API, lalu tampilkan untuk ditinjau.
3. Uji penghapusan **satu** Story arsip dengan Page token dan periksa respons Meta; kemampuan penghapusan API dapat dibatasi.
4. Tambahkan penghapusan massal hanya jika uji berhasil, dengan pilihan Fanpage, rentang tanggal, konfirmasi, pembatasan laju, dan laporan hasil tiap Story.

Jangan pernah memasukkan access token, app secret, atau file `.env` asli ke GitHub. `.gitignore` sudah mengecualikan file `.env*`, kecuali contoh `.env.example`.

## Push ke GitHub

Jalankan dari dalam folder proyek setelah membuat repository kosong di GitHub:

```bash
git init
git add .
git commit -m "Initialize Facebook Story Archive Tool"
git branch -M main
git remote add origin URL_REPOSITORY_ANDA
git push -u origin main
```
