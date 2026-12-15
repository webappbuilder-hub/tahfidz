# Product Requirements Document (PRD) — Aplikasi **Rumah Tahfidz**

> Dokumen ini disusun sesuai standar **ZettBOT by Zettbos** dan terbagi menjadi dua zona: **Zona Atas (Blueprint Produk)** dan **Zona Bawah (Master Context & Logika Sistem Terkini)**.

---

# ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)

## 1. Nama Projek & Problem Statement
- **Nama Aplikasi:** Rumah Tahfidz
- **Problem Statement:** Santri di lingkungan pondok/lembaga/masyarakat umumnya tidak memiliki laptop dan mengandalkan HP Android dengan kuota internet terbatas. Proses pencatatan setoran hafalan (*Ziyadah* & *Murojaah*), pemantauan ibadah harian (*Mutabaah Yaumiyah*), distribusi materi tahsin/tajwid, serta rekap progres 30 Juz oleh Ustaz/Ustazah masih sering tersebar di chat WhatsApp sehingga sulit dipantau, rawan hilang, dan lambat direkap.
- **Solusi:** Web app *mobile-first* ringan berbasis **Google Apps Script (GAS) + Google Sheets + Google Drive**, dibungkus dengan **PWA Wrapper Statis (GitHub + Vercel)** agar tampil layar penuh (*standalone*), tanpa banner peringatan Google, memiliki ikon kustom di layar utama HP Android, dan hemat kuota melalui *batch initial load*, *in-memory caching*, serta *backend pagination*.

---

## 2. Peran Pengguna (*User Roles*)
1. **Santri (`role: santri`):**
   - Login menggunakan Nomor WhatsApp & PIN (dengan *auto-login* di `localStorage` HP).
   - Melihat beranda sapaan, pembimbing, persentase progres 30 Juz & peta warna 114 Surah (**Hijau**: Lulus tuntas seluruh ayat, **Kuning**: Sedang berjalan/perlu perbaikan, **Abu-abu**: Belum disetor).
   - Mengirim laporan setoran (*Ziyadah* / *Murojaah*) dengan metode **Tatap Muka**, **Video Call**, atau **Rekaman Suara** (rekam langsung di web HP atau unggah file audio maks 8 MB), plus tombol konfirmasi ke WhatsApp pembimbing.
   - Mengisi *Mutabaah Yaumiyah* harian dan melihat riwayat setoran beserta koreksi Ustaz/Ustazah.
   - Membaca/menonton materi belajar (teks, PDF Drive, YouTube) serta mengganti PIN akun sendiri.
2. **Ustaz / Ustazah (`role: ustadz`):**
   - Semua kemampuan akses pemantauan: dashboard statistik (**Santri Aktif**, **Santri Non-Aktif**, **Antrean Verifikasi**, dan **Peringatan Dini >7 hari belum menyetor**).
   - Melihat direktori santri binaan/keseluruhan dengan filter ganda (**Status**: `Aktif` / `Non-Aktif` / `Semua` + **Kategori & Kelompok**: Karyawan per *Unit Kerja* atau Umum per *Domisili*), tambah/edit santri, ubah status Aktif/Non-Aktif, reset PIN santri, dan tombol pintas WhatsApp / Video Call.
   - Memverifikasi antrean setoran (filter metode, pemutar audio inline, aksi **Lulus**, **Perlu Perbaikan**, atau **Ulangi** beserta nilai 1–100 dan catatan koreksi), serta fitur **Catat Setoran Langsung** saat halaqah.
   - Mengelola materi belajar (tambah/hapus teks, YouTube, atau unggah PDF ke Drive) dan **Rekap/Ekspor Laporan Bulanan Santri** (CSV & Cetak Rapor Ringkas).
3. **Admin (`role: admin`):**
   - Memiliki seluruh hak akses Ustaz/Ustazah, ditambah kemampuan mengelola akun Ustaz/Ustazah maupun seluruh santri lintas pembimbing, serta melakukan inisialisasi/migrasi aman via `setupDatabase()`.

---

## 3. Arsitektur & Lingkungan Kerja
- **Saran Arsitektur (Monolith GAS + PWA Wrapper):**
  - Karena aplikasi ditujukan agar mudah di-copy-paste ke editor Google Apps Script tanpa build tool rumit, dipilih pola **Monolith Terstruktur** untuk GAS (3 berkas inti: `setup.gs`, `code.gs`, `index.html`) ditambah **3 berkas pembungkus statis** (`wrapper/index.html`, `wrapper/manifest.json`, `wrapper/vercel.json`) untuk GitHub + Vercel.
- **Lapisan Sistem:**
  - **Backend & API:** Google Apps Script (`code.gs`, `setup.gs`) menggunakan `google.script.run` dan `LockService`.
  - **Database Utama:** Google Sheets aktif (5 tab tanpa karakter `_`: `Users`, `SetoranHafalan`, `MutabaahYaumiyah`, `MateriBelajar`, `Konfigurasi`).
  - **Media Storage:** Google Drive folder induk `Rumah_Tahfidz_Drive` dengan subfolder `Audio_Setoran` dan `Materi_Belajar`.
  - **Frontend SPA:** `index.html` (HTML5, Tailwind CSS CDN, Vanilla JS, SVG inline minimalis *Anti-AI*, *in-memory cache* per menu, tanpa dummy hardcoded).
  - **PWA Wrapper:** `wrapper/index.html`, `wrapper/manifest.json`, `wrapper/vercel.json` (menampung URL `/exec` GAS dalam `100dvh` iframe bersih dengan izin mikrofon `Permissions-Policy` dan ikon layar utama).

---

## 4. Alur Kerja Aplikasi (*User Flow*)
1. **Setup Awal (Admin):** Admin menempelkan `setup.gs`, `code.gs`, `index.html` di Apps Script -> menjalankan `setupDatabase()` -> sheet, kolom, folder Drive, dan data contoh awal otomatis terbentuk tanpa menimpa data yang sudah ada (*Safe Migration*). Admin men-deploy Web App (`Execute as: Me`, `Who has access: Anyone`) lalu menyalin URL `/exec` ke `wrapper/index.html` dan deploy ke Vercel.
2. **Akses & Login di HP:** Santri/Ustaz membuka domain Vercel -> memasang ke layar utama via banner panduan PWA (jika belum `standalone`). Memasukkan No. WA (`08...` otomatis dinormalisasi ke `628...`) dan PIN (4–6 digit). Sesi tersimpan aman di `localStorage` dalam `try...catch`.
3. **Pengambilan Data Awal & Caching:** Setelah login/*auto-login*, frontend memanggil `getInitialData()` satu kali untuk mengambil profil, ringkasan progres, halaman pertama riwayat setoran (20 baris), mutabaah terbaru, materi terbaru, serta ringkasan direktori santri (khusus ustaz/admin). Perpindahan antar menu membaca *in-memory cache* klien (0 detik loading); pencarian/filter/halaman berikutnya memanggil backend secara *on-demand*.
4. **Setoran & Verifikasi:** Santri memilih Ziyadah/Murojaah + Metode + Juz/Surah/Ayat (+ opsional rekam suara di browser atau pilih file audio maks 8 MB) -> `submitSetoran()` mengunggah audio ke Drive (jika ada) dan menyimpan baris baru dengan ID `STR-YYYYMM-XXX` -> santri bisa menekan tombol **Konfirmasi WhatsApp Ustaz**. Ustaz membuka tab **Verifikasi** -> memutar audio (jika ada) -> klik **Lulus** / **Perlu Perbaikan** / **Ulangi** -> `verifikasiSetoran()` memperbarui sheet dan memicu pembaruan progres santri.
5. **Mutabaah, Materi, Rekap & PIN:** Santri mengisi toggle ibadah harian (`submitMutabaah()`). Ustaz menambah materi PDF/YouTube (`saveMateri()`), mengunduh/mencetak Rekap Laporan Bulanan (`getRekapBulanan()`), atau menambah/mengedit/menonaktifkan santri (`saveSantri()`, `toggleStatusSantri()`, `resetPinUser()`).

---

## 5. Desain Basis Data (Google Sheets — Tanpa Karakter `_`, Pemetaan Berbasis Indeks Kolom)

### Tab 1: `Users`
| Indeks | Kolom | Tipe Data | Contoh Isi |
|---|---|---|---|
| `0` (A) | `UserID` | String (Auto `USR-YYYYMM-XXX`) | `USR-202612-001` |
| `1` (B) | `NamaLengkap` | String | `Ustadz Ahmad Fauzi` |
| `2` (C) | `NoWA` | String (Normalisasi `628...`) | `6281234567890` |
| `3` (D) | `PIN` | String (4–6 digit) | `123456` |
| `4` (E) | `Role` | Enum (`admin` \| `ustadz` \| `santri`) | `ustadz` |
| `5` (F) | `Status` | Enum (`Aktif` \| `Non-Aktif`) | `Aktif` |
| `6` (G) | `Kategori` | Enum (`Karyawan` \| `Umum` \| `-`) | `Karyawan` |
| `7` (H) | `Kelompok` | String (Unit Kerja / Domisili) | `Unit Keperawatan` |
| `8` (I) | `PembimbingID` | String (`UserID` ustadz / `-`) | `USR-202612-002` |
| `9` (J) | `TanggalDaftar` | String (`YYYY-MM-DD`) | `2026-12-01` |

### Tab 2: `SetoranHafalan`
| Indeks | Kolom | Tipe Data | Contoh Isi |
|---|---|---|---|
| `0` (A) | `SetoranID` | String (Auto `STR-YYYYMM-XXX`) | `STR-202612-001` |
| `1` (B) | `Tanggal` | String (`YYYY-MM-DD HH:mm`) | `2026-12-15 08:30` |
| `2` (C) | `SantriID` | String (`UserID`) | `USR-202612-004` |
| `3` (D) | `NamaSantri` | String | `Muhammad Ridwan` |
| `4` (E) | `PembimbingID` | String (`UserID`) | `USR-202612-002` |
| `5` (F) | `JenisSetoran` | Enum (`Ziyadah` \| `Murojaah`) | `Ziyadah` |
| `6` (G) | `Metode` | Enum (`Tatap Muka` \| `Video Call` \| `Rekaman Suara`) | `Rekaman Suara` |
| `7` (H) | `Juz` | Number (1–30) | `30` |
| `8` (I) | `Surah` | String (Nama Surah baku) | `An-Naba'` |
| `9` (J) | `AyatAwal` | Number | `1` |
| `10` (K) | `AyatAkhir` | Number | `20` |
| `11` (L) | `AudioURL` | String (URL Drive / `-`) | `https://drive.google.com/...` |
| `12` (M) | `CatatanSantri` | String | `Mohon koreksi mad thabi'i` |
| `13` (N) | `StatusVerifikasi` | Enum (`Menunggu Konfirmasi` \| `Lulus` \| `Perlu Perbaikan` \| `Ulangi`) | `Lulus` |
| `14` (O) | `Nilai` | Number (0–100) / Empty | `92` |
| `15` (P) | `CatatanUstadz` | String | `Lancar, perhatikan ghunnah ayat 14` |
| `16` (Q) | `WaktuVerifikasi` | String (`YYYY-MM-DD HH:mm`) | `2026-12-15 10:15` |

### Tab 3: `MutabaahYaumiyah`
| Indeks | Kolom | Tipe Data | Contoh Isi |
|---|---|---|---|
| `0` (A) | `MutabaahID` | String (Auto `MTB-YYYYMM-XXX`) | `MTB-202612-001` |
| `1` (B) | `Tanggal` | String (`YYYY-MM-DD`) | `2026-12-15` |
| `2` (C) | `SantriID` | String (`UserID`) | `USR-202612-004` |
| `3` (D) | `NamaSantri` | String | `Muhammad Ridwan` |
| `4` (E) | `Shalat5Waktu` | String (`Ya` \| `Tidak`) | `Ya` |
| `5` (F) | `ShalatDhuha` | String (`Ya` \| `Tidak`) | `Ya` |
| `6` (G) | `QiyamulLail` | String (`Ya` \| `Tidak`) | `Tidak` |
| `7` (H) | `TilawahHalaman` | Number | `4` |
| `8` (I) | `DzikirPagiPetang` | String (`Ya` \| `Tidak`) | `Ya` |
| `9` (J) | `PuasaSunnah` | String (`Ya` \| `Tidak`) | `Tidak` |
| `10` (K) | `Catatan` | String | `Alhamdulillah khatam juz 29` |

### Tab 4: `MateriBelajar`
| Indeks | Kolom | Tipe Data | Contoh Isi |
|---|---|---|---|
| `0` (A) | `MateriID` | String (Auto `MTR-YYYYMM-XXX`) | `MTR-202612-001` |
| `1` (B) | `Tanggal` | String (`YYYY-MM-DD`) | `2026-12-10` |
| `2` (C) | `Judul` | String | `Hukum Nun Sukun & Tanwin` |
| `3` (D) | `Kategori` | Enum (`Tajwid` \| `Tahsin` \| `Motivasi`) | `Tajwid` |
| `4` (E) | `Deskripsi` | String | `Penjelasan Idzhar, Idgham, Iqlab, Ikhfa...` |
| `5` (F) | `LinkYouTube` | String / `-` | `https://youtu.be/...` |
| `6` (G) | `FileDriveURL` | String / `-` | `https://drive.google.com/...` |
| `7` (H) | `PembuatNama` | String | `Ustadz Ahmad Fauzi` |

### Tab 5: `Konfigurasi`
| Indeks | Kolom | Tipe Data | Contoh Isi |
|---|---|---|---|
| `0` (A) | `Key` | String | `FolderAudioID` / `FolderMateriID` / `FolderRootID` |
| `1` (B) | `Value` | String | `1AbCdEf...` |

---

## 6. Aturan Validasi & Logika Khusus
1. **Normalisasi No. WA & Keamanan Login:**
   - Setiap input nomor WA dibersihkan dari spasi/strip/`+`; awalan `08...` otomatis dikonversi ke `628...` sebelum pencocokan atau penyimpanan.
   - PIN divalidasi 4–6 digit angka.
   - Akun dengan `Status === 'Non-Aktif'` **diblokir saat login** (dan saat *auto-login* dicek ulang di server) dengan pesan sopan untuk menghubungi Ustaz/Admin.
2. **Penomoran ID Otomatis Anti-Tabrakan (`LockService`):**
   - Semua ID baru (`USR-YYYYMM-XXX`, `STR-YYYYMM-XXX`, `MTB-YYYYMM-XXX`, `MTR-YYYYMM-XXX`) dihitung oleh backend dengan memindai nomor urut tertinggi (`MAX + 1`) pada prefix bulan berjalan di dalam `LockService.getScriptLock()`, bukan `rowCount + 1`.
3. **Perhitungan Progres 30 Juz & 114 Surah (Akumulasi Ayat Unik Lulus):**
   - Hanya setoran berstatus `Lulus` (baik `Ziyadah` maupun boleh dihitung dari cakupan surah yang tuntas—khusus progres hafalan utama dihitung dari akumulasi rentang ayat unik yang sudah **Lulus** per surah, di mana total ayat Al-Qur'an = `6.236` ayat).
   - **Status Warna Surah:**
     - **Hijau (`Lulus`):** Jumlah ayat unik yang berstatus `Lulus` pada surah tersebut mencapai **100% total ayat surah**.
     - **Kuning (`Sedang Berjalan`):** Memiliki sebagian ayat berstatus `Lulus` (<100%), atau memiliki setoran aktif berstatus `Menunggu Konfirmasi` / `Perlu Perbaikan` / `Ulangi`.
     - **Abu-abu (`Belum Disetor`):** Belum ada setoran sama sekali pada surah tersebut.
4. **Audio Mobile (Rekam Langsung + Unggah File + Batas 8 MB):**
   - Menyediakan perekam suara *in-app* berbasis `MediaRecorder` di browser HP dengan deteksi otomatis izin mikrofon; jika browser/iframe memblokir mikrofon, otomatis menampilkan panduan ringan untuk memilih file rekaman bawaan HP via `<input type="file" accept="audio/*">`.
   - Ukuran file audio/PDF divalidasi maksimal **8 MB** di frontend dan backend sebelum dekode Base64 ke Google Drive.
   - File audio yang diunggah ke folder `Audio_Setoran` diatur akses `DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW` agar pemutar audio HTML5 di sisi Ustaz dapat memutarnya langsung (`https://drive.google.com/uc?export=download&id=FILE_ID` atau preview fallback).
5. **Backend Search, Filter & Pagination (Hemat Kuota):**
   - Riwayat setoran, mutabaah, materi, dan direktori santri mendukung parameter `page`, `limit` (default `20`), `search`, serta filter spesifik (`status`, `kategori`, `kelompok`, `metode`) yang diproses di `code.gs`.
   - Frontend menyimpan hasil halaman yang sudah dimuat ke *in-memory cache* agar perpindahan antar menu instan (0 detik) dan menyediakan tombol muat halaman berikutnya + tombol *Refresh Data*.
6. **Mutabaah Yaumiyah Harian (Upsert Per Tanggal):**
   - Jika santri mengirim Mutabaah pada tanggal yang sama di hari ini, backend memperbarui (*upsert*) entri tanggal tersebut agar tidak duplikat.
7. **Larangan Nested Template Literals:**
   - Kode HTML/JS frontend dilarang menggunakan *nested template literals* (backtick di dalam backtick); perenderan DOM dinamis memakai konkatenasi string klasik yang aman dan ter-escape (mencegah XSS).

---

## 7. Rencana Antarmuka (*UI Blueprint — Mobile-First Anti-AI*)
- **Header Ringkas (`sticky top-0`):** Ikon SVG bulan sabit & mushaf, nama aplikasi **Rumah Tahfidz**, badge role/refresh, serta tombol **Ganti PIN** & **Keluar**.
- **Banner Panduan Pasang PWA:** Muncul otomatis jika aplikasi belum berjalan dalam mode `standalone`, dilengkapi tombol buka modal panduan Android Chrome / iOS Safari.
- **Bottom Navigation Bar (`fixed bottom-0`):**
  - **Untuk Santri (4 Menu Utama + 1 Overflow/Profil):** `Beranda`, `Setoran`, `Mutabaah`, `Materi & Riwayat`, `Akun` (termasuk Ganti PIN & Info Pembimbing).
  - **Untuk Ustaz / Admin (4 Menu Utama + Drawer/Menu "Lainnya"):** `Dashboard`, `Verifikasi`, `Santri`, `Materi`, dan tombol `Lainnya` (memuat **Catat Setoran Langsung**, **Rekap Bulanan/Ekspor CSV**, serta **Ganti PIN**).
- **Komponen Visual:**
  - Kartu metrik **Grid 2 kolom** kompak (tidak ditumpuk vertikal 1 kolom).
  - Ikon SVG vektor garis minimalis seragam (tanpa emoji berlebihan).
  - Kartu vertikal responsif (anti-horizontal-scroll di 360px–414px) dengan baris teks utuh (*wrap* rapi, tanpa pemotongan paksa info penting).
  - Loading overlay halus dan toast notifikasi mengambang.

---

## 8. Kriteria Pengujian (*Acceptance Checklist*)
1. `setupDatabase()` dijalankan berulang kali di Apps Script tidak menghapus data lama dan tidak membuat sheet duplikat; 5 tab terbentuk tanpa karakter `_` dan 2 folder Drive terbuat.
2. Login dengan `08...` maupun `628...` dan PIN benar berhasil masuk sesuai role; akun `Non-Aktif` ditolak saat login; refresh halaman tetap *auto-login*.
3. Santri mengirim setoran (dengan rekam langsung atau pilih audio <= 8 MB) -> file tersimpan di `Audio_Setoran`, muncul di riwayat sebagai `Menunggu Konfirmasi`, dan tombol WhatsApp membuka `api.whatsapp.com` dengan pesan terisi.
4. Ustaz membuka antrean verifikasi -> memutar audio -> konfirmasi **Lulus** dengan nilai & catatan -> progres 30 Juz & warna surah santri langsung terbarui.
5. Ustaz menggunakan filter ganda Santri (Status + Kategori/Kelompok), Catat Setoran Langsung, Tambah/Hapus Materi (termasuk PDF), Reset PIN, dan Ekspor Rekap Bulanan CSV.
6. Wrapper Vercel menampilkan aplikasi penuh `100dvh` tanpa banner Google dan mendukung *Add to Home Screen* di Android.

---

# ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)

- **Status Arsitektur & Lingkungan Aktif:**
  - Mode: Implementasi lengkap v1.0.0 selesai dibuat pada workspace (`setup.gs`, `code.gs`, `index.html`, `wrapper/index.html`, `wrapper/manifest.json`, `wrapper/vercel.json`).
  - Gaya UI: Mobile-First Light Mode (`#065F46` Emerald, `#D97706` Emas, `#F8FAFC` Background, `#FFFFFF` Card, `#E2E8F0` Border), SVG inline, Grid 2 kolom untuk statistik, Bottom Navigation + Drawer Lainnya, Client-Side In-Memory Cache.
- **Skema Kolom Database Terkini yang Sedang Berjalan:**
  - `Users` (0..9): `UserID, NamaLengkap, NoWA, PIN, Role, Status, Kategori, Kelompok, PembimbingID, TanggalDaftar`
  - `SetoranHafalan` (0..16): `SetoranID, Tanggal, SantriID, NamaSantri, PembimbingID, JenisSetoran, Metode, Juz, Surah, AyatAwal, AyatAkhir, AudioURL, CatatanSantri, StatusVerifikasi, Nilai, CatatanUstadz, WaktuVerifikasi`
  - `MutabaahYaumiyah` (0..10): `MutabaahID, Tanggal, SantriID, NamaSantri, Shalat5Waktu, ShalatDhuha, QiyamulLail, TilawahHalaman, DzikirPagiPetang, PuasaSunnah, Catatan`
  - `MateriBelajar` (0..7): `MateriID, Tanggal, Judul, Kategori, Deskripsi, LinkYouTube, FileDriveURL, PembuatNama`
  - `Konfigurasi` (0..1): `Key, Value` (`FolderRootID`, `FolderAudioID`, `FolderMateriID`)
  - Seluruh pembacaan baris di `code.gs` menggunakan pemetaan indeks array (`COL_USERS.*`, `COL_SETORAN.*`, `COL_MUTABAAH.*`, `COL_MATERI.*`, `COL_KONFIG.*`).
- **Logika Bisnis & Formula Hitung yang Berlaku Saat Ini:**
  - Akumulasi progres 30 Juz & 114 Surah berdasarkan gabungan interval ayat unik yang berstatus `Lulus` per surah (`total 6.236 ayat`).
  - Normalisasi WA: `08...` -> `628...`.
  - Login Santri `Non-Aktif`: Diblokir.
  - Batas unggah media (Audio/PDF): Maksimal `8 MB`.
  - Pagination backend default: `20` item per halaman.
  - ID Sekuensial: `USR-YYYYMM-XXX`, `STR-YYYYMM-XXX`, `MTB-YYYYMM-XXX`, `MTR-YYYYMM-XXX` dilindungi `LockService`.
- **Log Pembaruan Resmi:**
  - **v1.0.0 (2026-12-15):** Rilis awal lengkap — `setup.gs` (Safe Migration + Drive + 7 user/setoran/mutabaah/materi awal), `code.gs` (API GAS lengkap + pagination + PIN + Rekap Bulanan), `index.html` (SPA mobile-first + rekam audio/upload fallback + cache), dan paket `wrapper/` untuk GitHub + Vercel PWA.
  - **v1.0.1 (2026-12-15):** Konfigurasi `GAS_EXEC_URL` di `wrapper/index.html` dengan URL `/exec` produksi dan optimasi `setup.gs` (`autoResizeColumns` batch berproteksi `try...catch`, batas aman baris `formatUsersTextColumns_()`, serta `SpreadsheetApp.flush()` sebelum resize).
