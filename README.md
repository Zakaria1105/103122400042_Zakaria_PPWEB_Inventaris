# Laporan Praktikum Pemrograman Web — Aplikasi Inventaris Toko (Modul 11–14)

- **Nama:** Zakaria
- **NIM:** 103122400042
- **Kelas:** SE-08-02
- **Program Studi:** S1 Rekayasa Perangkat Lunak, Universitas Telkom Direktorat Kampus Purwokerto
- **Repositori Aplikasi:** https://github.com/Zakaria1105/103122400042_Zakaria_PPWEB_Inventaris
- **URL Frontend Produksi:** https://inventaris-fe-zakaria.vercel.app
- **URL Backend Produksi:** https://103122400042zakariappwebinventaris.vercel.app

Seluruh hasil tangkapan layar bukti pengerjaan dan pengujian untuk setiap modul disimpan di folder [`screenshots/`](./screenshots/) dengan pembagian subfolder `modul-11` sampai `modul-14`.

## Teknologi dan Arsitektur

- **Backend (`inventaris-be`):** NestJS 12 ESM, Prisma 6.19.3, PostgreSQL, `bcrypt`, JWT, `helmet`, `express-rate-limit`, Google Gemini API
- **Frontend (`inventaris-fe`):** React, Vite
- **Database Cloud:** Neon PostgreSQL
- **Deployment:** Vercel Frontend dan Vercel Serverless Runtime Node.js 24.x untuk backend

## Struktur Direktori

```text
.
├── inventaris-be/
├── inventaris-fe/
├── screenshots/
│   ├── modul-11/
│   ├── modul-12/
│   ├── modul-13/
│   └── modul-14/
└── README.md
```

---

## Modul 11 — Autentikasi JWT dan Keamanan Dasar

### Ringkasan Implementasi

- Menambahkan model `User` pada skema Prisma dan menjalankan migrasi database PostgreSQL dengan nama migrasi `add_user`.
- Membangun endpoint autentikasi `/auth/register` dan `/auth/login` menggunakan hashing password `bcrypt`, pembuatan token JWT, serta validasi variabel lingkungan melalui `validateEnv`.
- Menerapkan proteksi endpoint menggunakan `JwtAuthGuard` dan `JwtStrategy`, pencatatan aktivitas request melalui `LoggerMiddleware`, keamanan HTTP header menggunakan `helmet`, serta pembatasan request.
- Mengintegrasikan antarmuka React pada `inventaris-fe` untuk alur pendaftaran, login, logout, dan penanganan respons `401 Unauthorized`.

### Bukti Screenshot

Seluruh tangkapan layar bukti implementasi dan pengujian Modul 11 tersimpan di folder [`screenshots/modul-11/`](./screenshots/modul-11/).

---

## Modul 12 — Pengujian dan Optimisasi Performa

### Ringkasan Implementasi

- Membuat unit test pada layanan backend dengan mock Prisma untuk memastikan logika bisnis berjalan sesuai spesifikasi tanpa bergantung pada koneksi database langsung.
- Membuat pengujian end-to-end menggunakan Supertest untuk memvalidasi alur permintaan dan respons endpoint API.
- Mengoptimalkan performa query database melalui penerapan pagination dan penambahan index melalui migrasi Prisma.
- Melakukan evaluasi dampak optimisasi query menggunakan `EXPLAIN ANALYZE` pada PostgreSQL.

### Bukti Screenshot

Seluruh tangkapan layar bukti database, hasil unit test, hasil end-to-end test, dan output `EXPLAIN ANALYZE` Modul 12 tersimpan di folder [`screenshots/modul-12/`](./screenshots/modul-12/).

---

## Modul 13 — Integrasi AI Google Gemini

### Ringkasan Implementasi

- Mengintegrasikan Google Gemini API pada backend `inventaris-be` untuk memproses input teks bahasa natural menjadi data produk terstruktur secara otomatis.
- Menyediakan fitur **Buat Produk dari Bahasa Natural (AI)** pada frontend `inventaris-fe` agar pengguna dapat mengisi form produk otomatis dari satu kalimat, seperti nama barang, SKU, kategori, harga, stok, dan stok minimum.
- Melakukan unit testing dan validasi endpoint terhadap fitur parsing produk berbasis AI.

### Bukti Screenshot

Seluruh tangkapan layar bukti pengujian fitur parsing produk AI dan validasi endpoint Modul 13 tersimpan di folder [`screenshots/modul-13/`](./screenshots/modul-13/).

---

## Modul 14 — Deployment Cloud dan Integrasi Produksi

### Ringkasan Implementasi

- Memigrasikan database produksi ke **Neon PostgreSQL** dengan tabel `users`, `categories`, dan `products`.
- Melakukan deployment frontend `inventaris-fe` ke **Vercel** dengan `VITE_API_URL` mengarah ke URL backend produksi.
- Melakukan deployment backend `inventaris-be` ke **Vercel Serverless** dengan runtime `nodejs24.x` sebagai alternatif gratis dari Render.
- Menyelesaikan kendala runtime `ERR_REQUIRE_ESM` akibat paket CommonJS `@nestjs/throttler` yang memanggil `require('@nestjs/common')` pada NestJS 12 ESM dengan menggantinya menggunakan `express-rate-limit` pada commit `2a941c6`.
- Melengkapi tujuh environment variables di proyek backend Vercel: `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `GEMINI_API_KEY`, dan `GEMINI_MODEL`.

### Hasil Verifikasi Produksi

- Pengujian endpoint terproteksi `GET https://103122400042zakariappwebinventaris.vercel.app/products` tanpa token menghasilkan respons JSON `401 Unauthorized` (`statusCode: 401`, `path: "/products"`).
- Pengujian end-to-end melalui `https://inventaris-fe-zakaria.vercel.app` berjalan penuh meliputi login pengguna, pengelolaan kategori (`makanan`, `minuman`), serta penyimpanan dan penampilan data produk (`Indomie Goreng`, SKU `IND-001`, kategori `makanan`, harga `Rp 3.500`, stok `50`).

### Bukti Screenshot

Seluruh tangkapan layar Modul 14 tersimpan di folder [`screenshots/modul-14/`](./screenshots/modul-14/):

| File | Keterangan |
| --- | --- |
| `m14-01-neon-tables.png` | Daftar tabel `users`, `categories`, dan `products` pada database Neon |
| `m14-02-render-live.png` | Dashboard deployment backend Vercel dengan status `Ready` |
| `m14-03-render-endpoint-check.png` | Hasil pengujian `curl.exe -i` ke endpoint `/products` dengan respons `401 Unauthorized` |
| `m14-04-vercel-deployed.png` | Dashboard deployment frontend Vercel dengan status `Ready` |
| `m14-05-prod-app-e2e.png` | Tampilan aplikasi produksi yang sudah terhubung dengan data kategori dan produk |

HASIL DARI SS NYA ADA DI FOLDER SCREENSHOT
---

## Cara Menjalankan di Lingkungan Lokal

```bash
# Backend
cd inventaris-be
npm install
npx prisma migrate dev
npm run start:dev

# Frontend (terminal terpisah)
cd inventaris-fe
npm install
npm run dev
```
