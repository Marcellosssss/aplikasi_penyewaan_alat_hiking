# Aplikasi Penyewaan Alat Hiking

Aplikasi web manajemen alat hiking, stok, dan penyewaan berbasis **Node.js (Express)**, **HTML/CSS/JavaScript**, dan **SQLite**.

## Fitur Utama

- **Daftar Alat**: Tambah, ubah, dan hapus alat beserta kategori, harga sewa per hari, dan total stok.
- **Indikator Stok**: Bar ketersediaan menampilkan jumlah alat yang masih tersedia dari total stok.
- **Pencatatan Penyewaan**: Catat nama dan nomor HP penyewa, alat, jumlah, serta tanggal sewa dan tanggal kembali, lengkap dengan estimasi biaya.
- **Stok Otomatis**: Stok berkurang saat alat disewa dan bertambah saat ditandai kembali. Penyewaan ditolak jika stok tidak cukup.
- **Status Penyewaan**: Indikator status dipinjam atau dikembalikan, dengan penyewaan yang masih berjalan tampil paling atas..

## Cara Menjalankan

1. Pastikan **Node.js versi 22.5 atau lebih baru** sudah terpasang.
2. Pasang dependensi:

   ```bash
   npm install
   ```

3. Jalankan server:

   ```bash
   npm start
   ```

4. Buka `http://localhost:3000` di browser. Database `data/rental.db` dan 5 data alat contoh dibuat otomatis saat pertama kali dijalankan.
