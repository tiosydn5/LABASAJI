# PRD: LabaSaji — Aplikasi Anti-Boncos & Kalkulator HPP Khusus UMKM Kuliner (F&B)

## 1. Product Overview
**LabaSaji** adalah aplikasi web **Local-First PWA** (Progressive Web App) yang dirancang khusus untuk pemilik UMKM kuliner (kedai kopi, katering rumahan, bakery, rice bowl, warung, jajanan). Berbeda dari aplikasi pembukuan umum, LabaSaji berfokus pada akurasi **HPP resep (termasuk konversi satuan, faktor susut, dan sub-resep)**, **penentuan harga jual aman di aplikasi Ojol**, **simulasi promo/bundling**, serta **kontrol kas & stok harian** tanpa biaya langganan bulanan.

## 2. Target Audience
- Pemilik UMKM F&B skala mikro–kecil (omzet Rp 3 juta – Rp 100 juta/bulan).
- Menggunakan HP sebagai perangkat utama operasional, dengan dukungan tampilan rapi di tablet/desktop.
- Sering mengalami masalah: jualan ramai tapi uang tidak terkumpul, rugi di potongan GoFood/GrabFood/ShopeeFood, dan bingung saat harga bahan baku naik.

## 3. Tech Stack & Architecture
- **Frontend:** HTML5, Vanilla JavaScript (ES Modules), Tailwind CSS.
- **Storage:** IndexedDB (local-first, tanpa backend/login wajib) agar data persisten, cepat, dan aman di perangkat user.
- **PWA:** `manifest.json` + Service Worker (`sw.js`) untuk mode offline penuh dan instalasi ke Home Screen.
- **Export & Print:** JSON Backup/Restore, CSV Export, dan `@media print` untuk laporan A4 & struk.
- **Bahasa & Format:** Bahasa Indonesia (default), format mata uang Rupiah (`Rp 15.000`), pemisah ribuan titik.

## 4. UI/UX Design Direction
- **Layout:** Mobile-first dengan bottom navigation bar (5 tab utama) pada mobile, dan sidebar ringkas pada desktop. Dashboard menggunakan struktur **Bento Grid**.
- **Color Palette:** Cerah, bersih, kontras tinggi (hindari dark-mode admin generik).
  - Background utama: Warm Off-White (`#FAF9F6`)
  - Surface / Card: Pure White (`#FFFFFF`) dengan border halus (`#E5E7EB`)
  - Primary Accent: Emerald Green (`#059669`) untuk profit/aksi utama
  - Secondary / Warning: Warm Amber (`#D97706`) untuk margin tipis & stok menipis
  - Danger / Alert: Rose Red (`#E11D48`) untuk kondisi rugi/boncos
  - Text Primary: Slate Dark (`#0F172A`), Text Muted: (`#64748B`)
- **Typography:** `Poppins` (Google Fonts) dengan hierarki angka yang tegas (`tabular-nums` untuk semua nominal uang & persentase).
- **Empty State:** Sediakan tombol "Muat Data Contoh" (Preset: Kedai Kopi / Rice Bowl / Bakery) agar user baru langsung paham cara kerjanya.

## 5. Core Modules & Functional Requirements

### Module 1: Dashboard "Radar Anti-Boncos" (Home)
- **KPI Bento Cards:** Omzet Hari Ini, Estimasi Profit Bersih Hari Ini, Progress Target Harian (%), Total Kasbon Belum Lunas.
- **Actionable Alerts (Bahasa Manusia):**
  - Peringatan menu dengan margin < 20% (terutama di channel Ojol).
  - Peringatan bahan baku dengan stok <= batas minimum.
  - Ringkasan "Top 3 Menu Paling Cuan" vs "Menu Margin Tipis".
- **Quick Actions:** Catat Penjualan, Cek Harga Ojol, Tambah Pengeluaran, Daftar Belanja.

### Module 2: Bahan Baku & Sub-Resep (Dapur)
- **CRUD Bahan Baku:** Nama, Kategori (Bahan Utama, Bumbu, Kemasan, Lainnya), Harga Beli, Jumlah Beli, Satuan Beli (`kg`, `gr`, `liter`, `ml`, `pcs`, `pack`), Satuan Pakai (`gr`, `ml`, `pcs`), **Faktor Susut / Yield %** (default 100%), Stok Saat Ini, Batas Minimum Stok.
- **Auto-Conversion & Yield Math:**
  - `effectiveQty = purchaseQty * conversionFactor * (yieldPercent / 100)`
  - `unitCost = purchasePrice / effectiveQty`
- **Impact Alert (Efek Harga Naik):** Saat `purchasePrice` bahan diubah, sistem otomatis menghitung ulang seluruh Sub-Resep dan Menu yang memakai bahan tersebut, lalu menampilkan modal ringkasan menu yang marginnya terdampak.
- **CRUD Sub-Resep:** Gabungan beberapa bahan baku untuk menghasilkan 1 batch (misal: 500 ml Saus Keju), otomatis menghitung biaya per satuan pakai (`ml`/`gr`/`porsi`).

### Module 3: Resep Menu & Auto-Harga Ojol (Menu)
- **CRUD Menu:** Nama menu, kategori, foto opsional (compressed base64), daftar komposisi (Bahan Baku + Sub-Resep + Kemasan), biaya overhead/gas/listrik per porsi, dan hasil porsi per resep.
- **Auto-Pricing Multi-Channel:**
  - User mengatur target profit bersih (dalam `Rp` atau `%`) serta persentase komisi & biaya tetap per channel (bisa dikustomisasi di Pengaturan; default: Offline 0%, GoFood 20%+Rp1.000, GrabFood 20%, ShopeeFood 20%).
  - **Rumus Harga Jual Ojol (Reverse Markup):**
    `Harga Jual = (HPP_Total + Target_Profit + Biaya_Tetap) / (1 - Komisi_Desimal)`
  - Pembulatan otomatis ke kelipatan Rp 500 atau Rp 1.000 terdekat.
  - Status indikator margin: Sehat (>= 35% hijau), Waspada (20–34% kuning), Rawan Boncos (< 20% merah).

### Module 4: Simulator Promo, Bundling & BEP (Simulasi)
- **Cek Promo:** Pilih menu + channel, masukkan skema promo (Diskon %, Potongan Rp, atau Buy 1 Get 1), tampilkan langsung perbandingan profit normal vs profit setelah promo + status "Aman / Tipis / Boncos".
- **Kalkulator Bundling:** Pilih 2–4 menu, tentukan harga paket, tampilkan total HPP gabungan, margin paket, dan saran harga minimum.
- **Target Cuan & BEP Harian:** Input total biaya tetap bulanan (sewa, gaji, listrik) + target profit bulanan + jumlah hari buka/bulan → hasilkan target omzet & jumlah porsi harian.

### Module 5: Kasir Mini, Pengeluaran & Kasbon (Kasir)
- **POS Ringan:** Pilih channel transaksi (Offline / GoFood / GrabFood / ShopeeFood), tap menu, pilih metode bayar (Tunai / QRIS / Transfer / Kasbon).
- **Auto-Deduct Stok:** Saat transaksi disimpan, stok bahan baku terpotong otomatis sesuai resep menu yang terjual.
- **Nota WhatsApp:** Generate teks struk rapi (nama usaha, item, subtotal, total, tanggal) dengan tombol `wa.me` langsung ke nomor pelanggan atau tombol Copy.
- **Catat Pengeluaran:** Belanja bahan, operasional, gaji, dll.
- **Amplop Laba (Alokasi Profit):** Perhitungan otomatis pembagian laba bersih ke pos Modal Putar, Gaji Owner, dan Dana Darurat (persentase bisa diatur).
- **Buku Kasbon:** Daftar piutang pelanggan + tombol "Tagih via WA" dengan template pesan sopan otomatis.

### Module 6: Daftar Belanja Otomatis & Pengaturan
- **Restock List:** Otomatis menarik semua bahan dengan `stock <= minStock`, menghitung saran jumlah beli dan estimasi total biaya belanja, plus tombol **Copy ke WA**.
- **Pengaturan Usaha:** Nama usaha, nomor WA, default komisi tiap channel Ojol, persentase Amplop Laba.
- **Manajemen Data:** Muat Preset Demo, Export/Import Backup JSON, Export Laporan Transaksi ke CSV, Print Laporan Bulanan (PDF), dan Reset Data.

## 6. IndexedDB Schema (`LabaSajiDB`)
1. `settings`: `{ id: 'main', businessName, phone, channels: [...], envelopes: { modal: 50, owner: 30, emergency: 20 }, fixedCostsMonthly, targetProfitMonthly, openDaysMonthly }`
2. `ingredients`: `{ id, name, category, purchasePrice, purchaseQty, purchaseUnit, usageUnit, yieldPercent, unitCost, stock, minStock, updatedAt }`
3. `subRecipes`: `{ id, name, items: [{ ingredientId, qty }], yieldQty, yieldUnit, totalCost, unitCost, updatedAt }`
4. `menus`: `{ id, name, category, items: [{ type: 'ingredient'|'subRecipe', refId, qty }], packagingCost, overheadCost, hpp, prices: { offline, gofood, grabfood, shopeefood }, updatedAt }`
5. `transactions`: `{ id, date, channel, items: [{ menuId, name, qty, price, hpp }], totalRevenue, totalHpp, channelFee, netProfit, paymentMethod, customerName, customerPhone, isPaid }`
6. `expenses`: `{ id, date, category, title, amount, note }`

## 7. Phased Development Plan
- **Phase 1 (Foundation & UI Shell):** Setup struktur file, Tailwind CSS, Poppins font, navigasi responsif (mobile bottom bar + desktop sidebar), IndexedDB wrapper, dan sistem Preset Demo Data.
- **Phase 2 (Dapur & HPP Engine):** Modul Bahan Baku (konversi satuan + yield %), Sub-Resep, Kalkulator HPP Menu, Auto-Pricing Multi-Channel, dan Impact Alert kenaikan harga bahan.
- **Phase 3 (Operasional & Anti-Boncos):** Kasir Mini (auto-potong stok + Nota WA), Buku Kasbon, Pengeluaran, Daftar Belanja Otomatis, dan Amplop Laba.
- **Phase 4 (Simulasi, Dashboard & PWA Polish):** Simulator Promo & Bundling, Kalkulator BEP Harian, Radar Kesehatan Bisnis di Dashboard, Export JSON/CSV/Print PDF, serta Service Worker PWA offline.