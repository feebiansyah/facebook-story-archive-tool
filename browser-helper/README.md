# Browser Helper (tahap pemeriksaan)

Ekstensi Chrome lokal untuk memeriksa struktur daftar Story arsip yang terlihat di Meta Business Suite. **Tidak menghapus Story dan tidak meminta token.** Ini adalah landasan untuk membuat otomasi yang mengikuti antarmuka Meta setelah selector barisnya terverifikasi pada halaman pengguna.

Cara memasang saat siap diuji:

1. Buka `chrome://extensions`, aktifkan **Developer mode**.
2. Klik **Load unpacked** dan pilih folder `browser-helper`.
3. Buka `https://business.facebook.com/latest/posts/archive_stories?asset_id=ID_FANPAGE` pada akun yang sudah login.
4. Klik ikon ekstensi, lalu **Periksa daftar**.

Hasil hanya memuat jumlah baris dan contoh teks yang terlihat. Jangan kirim token atau data akun yang tidak ingin dibagikan. Tahap berikutnya harus diverifikasi pada satu Story sebelum penghapusan berulang dapat ditambahkan.
