# Panduan Deploy DanuarTrans di Railway + Domain Kustom

Proyek ini sudah dikonfigurasi khusus untuk **Railway** melalui `railway.toml`, `Dockerfile`, endpoint kesehatan `/api/health`, serta dukungan volume persisten (`DATA_DIR`).

---

## 1. Persiapan Kode (GitHub / Railway CLI)
1. Unduh / ekspor seluruh folder proyek ini.
2. Upload ke repository **GitHub** pribadi Anda (pastikan file `railway.toml` dan `Dockerfile` ikut ter-push).

---

## 2. Buat Layanan di Railway
1. Buka [railway.app](https://railway.app) → klik **New Project** → **Deploy from GitHub Repo** → pilih repository DanuarTrans Anda.
2. Railway akan otomatis membaca `railway.toml` dan membuild aplikasi menggunakan `Dockerfile` serta mengecek `/api/health`.

---

## 3. Atur Environment Variables (Wajib)
Masuk ke service Anda → tab **Variables** → tambahkan:

```env
NODE_ENV=production
SESSION_SECRET=ganti_dengan_string_acak_minimal_32_karakter
DATA_DIR=/app/data
```

*(Opsional setelah domain aktif)*:
```env
APP_URL=https://domainanda.com
```

> **Penting:** Railway otomatis menyuntikkan variabel `PORT` secara dinamis—**tidak perlu** mengunci `PORT` secara manual di Variables, karena `server.ts` sudah otomatis membaca `process.env.PORT`.

---

## 4. Pasang Persistent Volume (Agar Data Tidak Hilang Saat Redeploy)
Karena aplikasi menyimpan data transaksi di `danuartrans-db.json`:
1. Di kanvas proyek Railway, klik kanan service Anda (atau tab **Volumes**) → **Add Volume**.
2. Isi **Mount Path**: `/app/data`.
3. Pastikan `DATA_DIR=/app/data` sudah terpasang di **Variables**.

---

## 5. Pasang Domain Kustom (`danuartrans.id` / Subdomain)
1. Buka service → **Settings → Networking → Public Networking**.
2. Klik **Generate Domain** terlebih dahulu jika ingin mengetes via domain gratis `*.up.railway.app`.
3. Untuk domain pribadi:
   - Klik **+ Custom Domain** → masukkan domain Anda (mis. `tiket.danuartrans.id` atau `danuartrans.id`).
   - Railway akan menampilkan **CNAME Record** (dan record verifikasi TXT jika diperlukan).
   - Buka panel DNS registrar domain Anda (Niagahoster / DomaiNesia / Cloudflare / Namecheap) lalu tambahkan record persis sesuai yang diberikan Railway.
   - Jika memakai **Cloudflare**, disarankan set status proxy ke **DNS Only (awan abu-abu)** terlebih dahulu sampai sertifikat SSL Railway terbit, baru boleh diaktifkan jika perlu.
4. Setelah status di Railway berubah menjadi **Verified / Active**, website dan HTTPS langsung aktif di domain kustom Anda.

---

## 6. Cek Cepat Setelah Deploy
- Buka `https://domainanda.com/api/health` → harus merespons `{"ok":true,"service":"danuartrans",...}`.
- Uji login dengan tombol demo (**Pelanggan**, **Petugas**, **Admin PO**) dan lakukan simulasi pemesanan tiket.
