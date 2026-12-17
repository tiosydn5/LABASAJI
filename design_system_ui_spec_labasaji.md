# Design System & UI Specification — LabaSaji

**Aesthetic Direction:** *Crisp Culinary Workspace* — Cerah, kontras tinggi, disiplin angka, dan bebas gangguan visual (*zero visual noise*). Terinspirasi dari kerapihan *modern SaaS* yang lega dan presisi, namun diadaptasi khusus untuk kecepatan operasional UMKM kuliner di HP maupun desktop.

---

## 1. Design Principles

1. **Numbers First (Disiplin Angka):** Semua nominal uang, HPP, dan persentase margin harus menjadi fokus visual utama dengan perataan sejajar (`tabular-nums`).
2. **Flat & Crisp Surface:** Hindari *drop shadow* berat atau gradasi berlebihan. Gunakan kontras halus antara *canvas* dan kartu putih dengan garis tepi tipis (`1px hairline border`).
3. **Color with Meaning:** Warna aksen hanya dipakai untuk aksi utama dan penanda status (Sehat / Waspada / Boncos), bukan sekadar hiasan.
4. **Thumb-Friendly Mobile, Airy Desktop:** Navigasi beradaptasi penuh—*Top Navigation Bar* yang bersih di desktop, berubah menjadi *Bottom Tab Bar* yang nyaman dijangkau jempol di layar HP.

---

## 2. Color Tokens

### Surface & Neutrals
| Token | Hex | Kegunaan |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F7F5F0` | Background utama halaman (*Warm Alabaster*) |
| `--bg-surface` | `#FFFFFF` | Permukaan kartu Bento, modal, dan input (*Pure White*) |
| `--bg-subtle` | `#F3F1EC` | Background sekunder, *hover state* baris tabel, *segmented control track* |
| `--border-default` | `#E7E5E0` | Garis tepi standar semua kartu & input (`1px solid`) |
| `--border-strong` | `#D6D3CD` | Garis tepi saat *hover* atau pemisah bagian penting |

### Typography Colors
| Token | Hex | Kegunaan |
| :--- | :--- | :--- |
| `--text-primary` | `#18181B` | Judul halaman, angka KPI utama, nama menu (*Charcoal Ink*) |
| `--text-secondary` | `#52525B` | Sub-judul, isi teks utama, deskripsi singkat |
| `--text-muted` | `#71717A` | Label KPI, satuan bahan, timestamp, placeholder (*Stone Gray*) |

### Brand & Semantic Status
| Token | Hex (Text/Icon) | Hex (Soft Bg) | Kegunaan |
| :--- | :--- | :--- | :--- |
| `--brand-primary` | `#047857` | `#ECFDF5` | Tombol CTA utama, tab aktif, profit, status **Sehat** (Margin >= 35%) |
| `--brand-hover` | `#065F46` | — | Hover state tombol utama |
| `--status-warning` | `#B45309` | `#FFFBEB` | Status **Waspada** (Margin 20–34%), stok menipis, kasbon jatuh tempo |
| `--status-danger` | `#BE123C` | `#FFF1F2` | Status **Boncos / Kritis** (Margin < 20%), stok habis, tombol hapus |
| `--status-info` | `#1D4ED8` | `#EFF6FF` | Penanda channel Ojol, info netral, tip kalkulator |

---

## 3. Typography

* **Font Family:** `Poppins` (Google Fonts: weights `400`, `500`, `600`, `700`).
* **Numeric Alignment:** Terapkan `font-variant-numeric: tabular-nums;` pada seluruh elemen angka (Rupiah, gramasi, persentase, jam).

### Type Scale
| Role | Size | Weight | Line Height | Tracking |
| :--- | :--- | :--- | :--- | :--- |
| **KPI Hero Number** | `28px` – `32px` | `600` (SemiBold) | `1.15` | `-0.02em` |
| **Page Title** | `20px` – `22px` | `600` (SemiBold) | `1.25` | `-0.01em` |
| **Card Title** | `15px` | `600` (SemiBold) | `1.35` | `0` |
| **Body / List Item** | `14px` | `400` / `500` | `1.5` | `0` |
| **Label / Metadata** | `12px` | `500` (Medium) | `1.4` | `0.01em` |
| **Micro Badge** | `11px` | `600` (SemiBold) | `1.2` | `0.02em` |

---

## 4. Layout & Navigation Architecture

### Container & Spacing
* **Max Width (Desktop):** `1200px` centered (`margin: 0 auto`).
* **Page Padding:** `24px` (Desktop), `16px` (Mobile).
* **Bento Grid Gap:** `16px` (Desktop), `12px` (Mobile).
* **Card Internal Padding:** `20px` (Desktop), `16px` (Mobile).

### Border Radius
* **Bento Card / Modal:** `16px` (`rounded-2xl`)
* **Button / Input / Select:** `10px` (`rounded-[10px]`)
* **Badge / Pill / Segmented Tab:** `9999px` (`rounded-full`)

### Responsive Navigation
* **Desktop (`>= 1024px`) — Top Navigation Bar (Height: `64px`, Sticky):**
  * **Kiri:** Logo LabaSaji + Nama Usaha aktif (klik untuk cepat ke Pengaturan).
  * **Tengah:** *Segmented Pill Tabs* (`Dashboard`, `Dapur & HPP`, `Kasir`, `Simulasi`, `Belanja`).
  * **Kanan:** Selector Periode (`Hari Ini` / `Minggu Ini` / `Bulan Ini`) + Tombol Ikon Pengaturan.
* **Mobile (`< 1024px`) — Top Header + Bottom Tab Bar:**
  * **Top Header (`56px`):** Nama halaman aktif di kiri, selector periode & ikon pengaturan di kanan.
  * **Bottom Tab Bar (`64px` + safe area):** 5 tab utama (`Home`, `Dapur`, `[+] Kasir`, `Simulasi`, `Belanja`). Tombol tengah (`Kasir`) dibuat sedikit lebih menonjol dengan aksen `--brand-primary`.

---

## 5. Dashboard Bento Grid Anatomy (12 Columns)

Halaman utama **Dashboard** menggunakan grid 12 kolom di desktop (stack 1 kolom di mobile) dengan urutan prioritas dari atas ke bawah:

### Row 1: Ringkasan Hari Ini (3 Kartu Sejajar — `4 : 4 : 4`)
1. **Kartu Profit Bersih (Highlight):**
   * Label `Estimasi Profit Bersih` + badge persentase margin rata-rata.
   * Angka besar (`Rp ...`).
   * *Progress bar* tipis (`6px` height) menuju **Target Cuan Harian** beserta keterangan teks (misal: `72% dari target Rp 350.000`).
2. **Kartu Omzet & Channel:**
   * Label `Total Omzet` + jumlah transaksi (`14 transaksi`).
   * Angka besar (`Rp ...`).
   * *Mini stacked bar* perbandingan porsi **Offline vs Ojol** dengan legenda ringkas di bawahnya.
3. **Kartu Radar Margin:**
   * Label `Kesehatan Menu`.
   * 3 pill ringkas sejajar: `12 Sehat` (hijau), `3 Waspada` (kuning), `1 Boncos` (merah).
   * Tautan kecil di bawah: `Cek menu rawan boncos →`.

### Row 2: Fokus Operasional (Split Asimetris — `7 : 5`)
1. **Kiri (`col-span-7`) — Performa Menu & Margin Ojol:**
   * Header kartu: Judul + *mini segmented toggle* (`Offline` | `GoFood` | `GrabFood` | `ShopeeFood`).
   * Daftar maksimal 5 menu teratas/bermasalah dalam format baris bersih (tanpa garis vertikal):
     * Kiri: Nama Menu + HPP (`HPP Rp 8.400`).
     * Kanan: Harga Jual + *Pill Badge* Margin Bersih (`+42%` / `+14%`).
2. **Kanan (`col-span-5`) — Tumpukan 2 Kartu Ringkas:**
   * **Kartu A — Amplop Laba Hari Ini:**
     * Visualisasi 1 *stacked horizontal bar* (3 warna lembut) yang membagi profit hari ini ke: **Modal Putar**, **Gaji Owner**, dan **Dana Darurat** lengkap dengan nominal Rupiah-nya.
   * **Kartu B — Peringatan Dapur (Stok Kritis):**
     * Maksimal 3 baris bahan baku yang stoknya `<= minStock` dengan badge status merah/kuning.
     * Tombol aksi penuh lebar di bawah: `Buka Daftar Belanja →`.

### Row 3: Aktivitas Kasir & Kasbon (Full Width — `12`)
* Header: `Transaksi & Kasbon Terbaru` + tombol `Lihat Semua`.
* List ringkas (maksimal 5 baris):
  * Jam transaksi • Ringkasan item • Badge Channel (`Offline`, `GoFood`, dll.) • Nominal (`tabular-nums`) • Status (`Lunas` / `Kasbon`).
  * Aksi cepat di ujung kanan tiap baris: tombol ikon **Nota WA** (hijau) atau **Tagih WA** (amber untuk kasbon).

---

## 6. Component Specifications

### Cards
* Background `#FFFFFF`, border `1px solid #E7E5E0`, radius `16px`.
* Tidak menggunakan `box-shadow` pada kondisi default. Pada kartu yang bisa diklik (*interactive*), gunakan `hover:border-[#D6D3CD]` dan transisi `150ms ease`.

### Buttons
* **Primary:** Background `#047857`, teks `#FFFFFF`, radius `10px`, tinggi `40px` (`44px` di mobile).
* **Secondary:** Background `#FFFFFF`, border `1px solid #E7E5E0`, teks `#18181B`, hover `#F3F1EC`.
* **Ghost / Text Link:** Tanpa border, teks `#047857` atau `#52525B`, hover background `#F3F1EC`.
* **Danger:** Background `#FFF1F2`, teks `#BE123C`, hover `#FFE4E6`.

### Status Pill Badges
* Padding `4px 10px`, radius `9999px`, font `11px` SemiBold.
* Selalu pasangkan teks status dengan latar belakang *soft tint* (contoh: `bg-[#ECFDF5] text-[#047857]`) agar kontras tetap tinggi dan enak dibaca.

### Empty States (Onboarding)
* Jangan tampilkan kotak kosong melompong saat data masih `0`.
* Tampilkan 1 kartu bersih di tengah berisi kalimat singkat + tombol CTA **"Muat Data Contoh (Kedai Kopi / Rice Bowl / Bakery)"** agar pengguna langsung melihat cara kerja aplikasi dalam 1 klik.

---

## 7. Do's & Don'ts

* **DO:** Gunakan whitespace yang lega antar kartu dan antar baris agar mata tidak lelah saat melihat banyak angka.
* **DO:** Gunakan format Rupiah yang konsisten (`Rp 15.000`, tanpa `,00` di belakang).
* **DO:** Berikan *feedback* instan (toast notification ringkas di bawah/atas) setiap kali data disimpan, stok terpotong, atau nota WA disalin.
* **DON'T:** Jangan gunakan sidebar gelap (*dark admin template*), gradasi warna-warni, atau *drop shadow* tebal.
* **DON'T:** Jangan menumpuk lebih dari 3–4 metrik dalam satu kartu kecil.
* **DON'T:** Jangan menggunakan ilustrasi kartun besar atau ikon dekoratif yang tidak memiliki fungsi.