# Panduan Menjalankan DanuarTrans & Konfigurasi PostgreSQL di Laragon

Aplikasi web **DanuarTrans** berjalan langsung di lingkungan full-stack ini pada port 3000 (`npm run dev`), dan seluruh skema PostgreSQL tersedia di `database/schema.sql`.

## 1. Akun Demo Sistem
- **Pelanggan**: `customer@danuartrans.id` (atau gunakan tombol masuk cepat demo di modal Login)
- **Admin PO**: `admin@danuartrans.id`
- **Petugas Terminal**: `petugas@danuartrans.id`

## 2. Konfigurasi PostgreSQL di Laragon (Untuk Deployment Lokal / Laravel)
1. Buka **Laragon** -> klik **Menu** -> **PostgreSQL** -> aktifkan layanan PostgreSQL (port default `5432`).
2. Buat database baru bernama `danuartrans_db` melalui pgAdmin / HeidiSQL / terminal Laragon:
   ```sql
   CREATE DATABASE danuartrans_db;
   ```
3. Jalankan file DDL `database/schema.sql` ke `danuartrans_db`:
   ```bash
   psql -U postgres -d danuartrans_db -f database/schema.sql
   ```
4. Pada konfigurasi `.env` Laravel lokal di Laragon:
   ```env
   DB_CONNECTION=pgsql
   DB_HOST=127.0.0.1
   DB_PORT=5432
   DB_DATABASE=danuartrans_db
   DB_USERNAME=postgres
   DB_PASSWORD=
   ```
5. Jalankan `php artisan migrate --seed` dan `php artisan serve` (atau akses virtual host `http://danuartrans.test` melalui Laragon).

## 3. Arsitektur Transaksi & Anti Double-Booking
- **Single PO & 1 Armada per Jadwal**: Setiap baris di `schedules` berelasi `N:1` ke `buses` dan `routes`.
- **Seat Locking (`FOR UPDATE`)**: Saat pelanggan memilih kursi, server mengunci baris kursi dengan batas waktu 10 menit (`reserved_until`).
- **Auto-Release**: Kursi yang melewati `reserved_until` otomatis dibebaskan oleh sweeper server.
- **Single-Use QR Check-In**: Tabel `check_ins` memiliki constraint `UNIQUE (ticket_id)` dan pengecekan status transaksi sehingga satu tiket hanya dapat digunakan check-in satu kali.
