# Panduan Hosting & Domain Kustom — DanuarTrans

URL bawaan `https://ais-pre-sz2avrzvf3supvb2biflpj-121819664122.asia-southeast1.run.app` adalah URL preview terkelola milik Google AI Studio, sehingga **tidak mendukung pemasangan domain kustom secara langsung dari panel AI Studio**.

Untuk menggunakan domain kustom Anda sendiri (misalnya `danuartrans.id` atau `tiket.danuartrans.com`), unduh/ekspor proyek ini lalu deploy ke hosting pribadi dengan salah satu cara berikut. Proyek ini sudah dilengkapi `Dockerfile`, `.dockerignore`, serta dukungan `PORT` produksi di `server.ts`.

---

## Persiapan Wajib Sebelum Deploy

1. Siapkan environment variables produksi:
   - `NODE_ENV=production`
   - `APP_URL=https://domainanda.com`
   - `SESSION_SECRET=<string-acak-minimal-32-karakter>` (agar sesi login tidak reset saat restart)
2. **Penyimpanan Data**:
   - Mode bawaan menyimpan data di `/app/data/danuartrans-db.json` (pastikan mount **Persistent Volume** ke `/app/data` jika menggunakan container/PaaS agar data transaksi tidak hilang saat redeploy).
   - Untuk skala produksi permanen, gunakan **PostgreSQL** dengan skema yang sudah tersedia di `database/schema.sql`.

---

## Opsi 1: Google Cloud Run (Akun GCP Pribadi) + Domain Kustom

1. Install **Google Cloud CLI (`gcloud`)** lalu login:
   ```bash
   gcloud auth login
   gcloud config set project NAMA_PROJECT_GCP_ANDA
   ```
2. Deploy langsung dari folder proyek (otomatis memakai `Dockerfile`):
   ```bash
   gcloud run deploy danuartrans-web \
     --source . \
     --region asia-southeast1 \
     --allow-unauthenticated \
     --set-env-vars NODE_ENV=production,SESSION_SECRET=ganti_dengan_secret_acak_panjang
   ```
3. Pasang domain kustom di **Cloud Run → Domain Mappings** (atau melalui Cloud Load Balancer / Cloudflare):
   - Tambahkan domain Anda (mis. `tiket.danuartrans.id`), lalu verifikasi kepemilikan domain via Google Search Console.
   - Tambahkan DNS Record (`CNAME` ke `ghs.googlehosted.com.` untuk subdomain, atau `A`/`AAAA` record sesuai instruksi Cloud Run) pada panel DNS registrar / Cloudflare Anda.
   - SSL/HTTPS otomatis aktif setelah propagasi DNS (sekitar 5–30 menit).

---

## Opsi 2: VPS Ubuntu (Nginx + PM2/Docker + SSL Gratis)

1. Install Node.js 22+, build aplikasi di server:
   ```bash
   npm install
   npm run build
   ```
2. Jalankan server di port `3000` menggunakan PM2:
   ```bash
   NODE_ENV=production SESSION_SECRET=secret_acak_panjang PORT=3000 pm2 start npm --name danuartrans -- start
   pm2 save
   ```
3. Arahkan DNS **A Record** domain Anda (`@` dan `www`) ke **IP Publik VPS**.
4. Konfigurasi Reverse Proxy Nginx (`/etc/nginx/sites-available/danuartrans`):
   ```nginx
   server {
       server_name danuartrans.id www.danuartrans.id;

       location / {
           proxy_pass http://127.0.0.1:3000;
           proxy_http_version 1.1;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```
5. Aktifkan HTTPS dengan Certbot:
   ```bash
   sudo certbot --nginx -d danuartrans.id -d www.danuartrans.id
   ```

---

## Opsi 3: PaaS (Railway / Render / Coolify)

1. Push proyek ke repository GitHub pribadi Anda.
2. Hubungkan repo ke Railway / Render / Coolify (otomatis mendeteksi `Dockerfile` atau `npm run build` + `npm start`).
3. Tambahkan Environment Variables (`NODE_ENV=production`, `SESSION_SECRET=...`), pasang Persistent Volume ke `/app/data`, lalu tambahkan **Custom Domain** di menu Settings dan salin **CNAME Record** ke Cloudflare/registrar domain Anda.
