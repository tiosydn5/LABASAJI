# Panduan Deploy Produksi — LabaSaji (Supabase + Vercel + Rumahweb + Mayar.id)

Panduan ringkas langkah demi langkah untuk meluncurkan **LabaSaji** ke domain publik lengkap dengan sistem lisensi Pro (maks. 8 perangkat), klaim otomatis via email Mayar, Smart Install PWA, dan pembayaran **Mayar.id**.

---

## 1. Setup Database Supabase
1. Masuk ke [supabase.com](https://supabase.com) dan buat project baru (pilih region terdekat, misal **Singapore**).
2. Buka menu **SQL Editor** → **New Query**.
3. Salin seluruh isi file `supabase/schema.sql`, tempel ke editor, lalu klik **Run**.
4. Pastikan 2 tabel (`licenses` dan `license_devices`) terbentuk dengan status **RLS Enabled** (tanpa policy publik).
5. Buka **Project Settings → API** dan catat:
   - `Project URL` → untuk `SUPABASE_URL`
   - `service_role` secret key → untuk `SUPABASE_SERVICE_ROLE_KEY` *(jangan pernah bagikan ke publik)*

---

## 2. Deploy ke Vercel (dari Private GitHub Repo)
1. Push seluruh codebase LabaSaji ke repository GitHub (disarankan **Private**).
2. Masuk ke [vercel.com](https://vercel.com) → **Add New Project** → pilih repository `LABASAJI`.
3. Biarkan **Framework Preset: Other** tanpa build command (semua aset frontend termasuk Tailwind CSS, Lucide Icons, dan font Poppins sudah terkompilasi lokal di repo).
4. Buka **Settings → Environment Variables** dan tambahkan **5 variabel saja** (tidak ada env var wajib tambahan):
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `LICENSE_SIGNING_SECRET` *(string acak 32+ karakter, misal `openssl rand -hex 32`)*
   - `ADMIN_API_SECRET` *(string acak 24+ karakter untuk generate kode manual & `/admin.html`)*
   - `MAYAR_WEBHOOK_TOKEN` *(opsional tapi disarankan — samakan dengan token webhook di Mayar.id)*
5. Klik **Deploy**.

---

## 3. Sambungkan Domain `.my.id` (Rumahweb → Vercel DNS)
1. Di Vercel → **Settings → Domains**, tambahkan domain Anda (default di meta tags: `labasaji.my.id` dan `www.labasaji.my.id`).
2. Di **Clientzone Rumahweb → Domains → Manage DNS**, tambahkan:
   - Root domain (`@`): **A Record** → `76.76.21.21`
   - Subdomain (`www`): **CNAME Record** → `cname.vercel-dns.com`
3. **Catatan Domain Kustom:** Jika domain produksi Anda **berbeda** dari `https://labasaji.my.id`, sesuaikan URL pada:
   - `og:url`, `og:image`, dan `twitter:image` di `index.html`
   - Link aplikasi di `panduan-aktivasi.html` dan template WA di `js/admin.js`

---

## 4. Integrasi Mayar.id, Klaim Email Otomatis & Panduan PDF

### A. Webhook Otomatis + Klaim Pakai Email (`POST /api/claim-by-email`)
1. Di dashboard **Mayar.id → Pengaturan Webhook**, arahkan URL ke:
   `https://labasaji.my.id/api/webhook-mayar`
   (dengan token yang sama seperti `MAYAR_WEBHOOK_TOKEN` di Vercel).
2. Setiap pembayaran lunas otomatis menyimpan lisensi baru (8 perangkat) beserta `buyer_email` (lowercase) dan `buyer_name` di Supabase (idempoten berdasarkan `mayar_tx_id`).
3. Pembeli dapat langsung membuka `https://labasaji.my.id` → ketuk **Lite / Buka Pro** → pilih tab **"Baru bayar di Mayar? Pakai Email"** → isi **Email** & **Nama saat checkout** → LabaSaji Pro langsung aktif otomatis di perangkatnya tanpa menunggu admin kirim kode manual!

### B. Export `panduan-aktivasi.html` Menjadi PDF untuk Produk Digital Mayar.id
1. Buka `https://labasaji.my.id/panduan-aktivasi.html` di Chrome/Edge desktop.
2. Klik tombol melayang **"Cetak / Simpan sebagai PDF"** → pilih Destination **Save as PDF**, ukuran **A4**, centang **Background graphics**, lalu simpan sebagai `Panduan-Aktivasi-LabaSaji-Pro.pdf`.
3. Upload file PDF tersebut sebagai **File Produk Digital** di halaman produk **LabaSaji Pro (Rp 20.000 — Sekali Bayar, Hingga 8 Perangkat)** pada dashboard Mayar.id.
4. Salin link checkout produk Mayar Anda ke `MAYAR_CHECKOUT_URL` serta isi `SUPPORT_WHATSAPP` / `SUPPORT_EMAIL` di `js/config.js`, lalu commit & push.

### C. Generate Kode Manual dari HP/Laptop (`/admin.html`)
Untuk keperluan testing, reviewer, atau pembeli yang transfer langsung via WA di luar Mayar:
1. Buka `https://labasaji.my.id/admin.html` (halaman ini sudah dipasangi `noindex, nofollow` agar tidak muncul di Google).
2. Masukkan `ADMIN_API_SECRET` Anda (hanya disimpan di `sessionStorage` tab aktif; klik **Kunci Halaman** setelah selesai).
3. Pilih jumlah kode (`1–100`), kuota perangkat (`8`), dan catatan pembeli → klik **Generate Kode Lisensi** → klik **Salin Semua Kode** atau **Salin Template Pesan WA** siap kirim.
