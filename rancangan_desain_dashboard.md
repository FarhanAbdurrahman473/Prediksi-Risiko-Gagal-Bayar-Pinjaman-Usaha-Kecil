# Rancangan Desain Dashboard: Penilai Risiko Pinjaman Usaha Kecil

Dokumen ini melengkapi `rancangan_proyek_ML_ekonomi.md` (bagian 6, Aplikasi Web). Isinya spesifikasi desain untuk antarmuka web yang dibangun dengan Flask dan HTML/CSS/JavaScript buatan sendiri.

## 1. Konsep

| Item | Isi |
|---|---|
| Subjek | Prediksi peluang gagal bayar pinjaman usaha kecil (data SBA Amerika Serikat), dengan dua model: FNN dan TabNet |
| Pengguna | Asisten penguji dan teman sekelas yang mencoba aplikasi; secara peran, seorang petugas kredit yang menimbang satu pengajuan |
| Tugas utama | Memahami **berapa** risikonya dan **mengapa**, lalu mencoba "bagaimana kalau" tanpa pindah halaman |
| Nada | Tenang, teliti, tidak menakut-nakuti. Keputusan kredit menyangkut mata pencaharian orang |

**Satu gagasan: satu sumbu untuk seluruh cerita.**
Probabilitas gagal bayar digambar pada satu sumbu horizontal 0–100%. Di sumbu itu ada tiga hal tetap: rata-rata pinjaman, batas keputusan, dan posisi pemohon. Penjelasan SHAP digambar sebagai tangga yang bergerak dari rata-rata menuju posisi pemohon pada sumbu yang sama. Pembaca tidak perlu menerjemahkan antara "gauge", "grafik batang", dan "tabel": jarak dari rata-rata ke hasil *adalah* penjelasannya. Komponen ini disebut **penggaris risiko**. Ini satu-satunya elemen yang dibuat mencolok; elemen lain sengaja tenang.

### Penyesuaian dari rancangan sebelumnya

| Rancangan awal (bagian 6) | Sekarang | Alasan |
|---|---|---|
| Halaman Prediksi, Penjelasan, dan Simulasi *what-if* terpisah | Satu halaman **Penilaian** | Penggaris risiko sudah memuat ketiganya |
| Halaman Dashboard | Dipecah menjadi **Portofolio** (EDA) dan **Model** (perbandingan) | Dua pertanyaan berbeda, dua halaman lebih ringan |
| Beranda | Dihapus; Penilaian jadi halaman pertama dengan contoh siap pakai | Pengunjung langsung melihat hasil, tidak membaca pengantar |
| Unggah massal | Tetap | Tidak berubah |
| (baru) | **Tentang data**: sumber, keterbatasan, batasan penggunaan | Dibutuhkan untuk dokumentasi dan jawaban ke asisten |

Keputusan cakupan: **versi 1 tanpa mode gelap** dan hanya berbahasa Indonesia.

## 2. Token Desain

### 2.1 Warna

Warna dipakai untuk **makna**, bukan hiasan. Arah risiko selalu juga dikodekan dengan posisi (kiri atau kanan) dan tanda (+ atau −), sehingga tetap terbaca oleh pengguna buta warna.

| Nama | Hex | Peran | Kontras perkiraan (Kertas / Lembar) |
|---|---|---|---|
| Kertas | `#E8EDEB` | Latar halaman | (latar) |
| Lembar | `#FBFCFB` | Permukaan isian dan tabel | (latar) |
| Tinta cetak | `#262B31` | Teks, sumbu, garis data netral | 12 : 1 / 14 : 1 |
| Tinta biro | `#3A3FB5` | Semua yang berasal dari pemohon: nilai isian, penanda hasil, cincin fokus | 6,9 : 1 / 8 : 1 |
| Stempel | `#B0245A` | Faktor yang **menaikkan** risiko | 5,5 : 1 / 6,3 : 1 |
| Teal | `#14706A` | Faktor yang **menurunkan** risiko | 5,0 : 1 / 5,7 : 1 |

Angka kontras adalah hitungan kasar. Verifikasi dengan alat pemeriksa kontras sebelum dianggap final.

Aturan pakai:
- Tinta biro bermakna "ini data pemohon", seperti isian formulir yang ditulis dengan pulpen. Teks cetak berwarna Tinta cetak. Pembedaan ini membuat pembaca langsung tahu mana masukan dan mana keluaran sistem.
- Stempel dan Teal tidak dipakai untuk membedakan model atau kategori. Model dibedakan dengan gaya garis (lihat 5.3).
- Garis pemisah: Tinta cetak pada opasitas 18%.
- Peta ubin dan sel *confusion matrix* memakai campuran warna dari token di atas lewat `color-mix`, bukan warna baru.

### 2.2 Tipografi

| Peran | Font | Pemakaian |
|---|---|---|
| Antarmuka dan data | **Public Sans** | Isian, label, tabel, angka, sumbu grafik. Dikembangkan untuk U.S. Web Design System, selaras dengan data yang berasal dari lembaga pemerintah AS |
| Narasi | **Source Serif 4** | Judul bagian dan kalimat vonis. Memberi nada "memo kredit" yang manusiawi |

Dua keluarga ini jelas berbeda (sans geometris-netral dan serif transisional), dan masing-masing punya satu tugas.

| Tingkat | Ukuran | Berat | Pemakaian |
|---|---|---|---|
| Keterangan | 0,833 rem (13 px) | 400 | Sumbu, catatan kaki |
| Badan | 1 rem (16 px) | 400 | Isian, teks, tabel |
| Label penting | 1,2 rem | 600 | Label isian, judul kolom |
| Judul bagian | 1,44 rem | 600, serif | Judul tiap bagian |
| Kalimat vonis | 1,728 rem | 600, serif | "Perlu ditinjau" |
| Angka hasil | 2,488 rem | 600, sans | "31%" |

Skala rasio 1,2. Aturan:
- Semua angka memakai `font-variant-numeric: tabular-nums`. Periksa dukungan fitur `tnum` pada berkas font yang dipakai.
- Tabel: angka rata kanan, teks rata kiri.
- Panjang baris teks maksimal 68 karakter. Serif memakai tinggi baris 1,3 untuk judul dan 1,55 untuk paragraf; sans 1,5.
- Label memakai *sentence case*. Tidak ada huruf kapital semua, tidak ada label kecil di atas judul, tidak ada kata tunggal yang diberi aksen di dalam judul.
- Format angka memakai `Intl.NumberFormat('id-ID')`: pemisah ribuan titik, desimal koma (`48.000`, `0,87`).

Tumpukan font:

```css
--font-ui: "Public Sans", system-ui, "Segoe UI", sans-serif;
--font-narasi: "Source Serif 4", Georgia, "Times New Roman", serif;
```

Muat dari Google Fonts dengan `display=swap` dan `preconnect`. Opsional: unduh berkas `woff2` dan sajikan dari `static/fonts/` agar tidak bergantung pihak ketiga.

### 2.3 Spasi, bentuk, dan gerak

- Spasi (px): 4, 8, 12, 16, 24, 32, 48, 72.
- Radius sesuai peran: lembar isian 6 px; kolom isian dan tombol 3 px; bulat penuh hanya untuk penanda hasil dan jempol penggeser.
- Tidak ada bayangan. Lembar dibedakan dari Kertas oleh warna dan garis tepi 1 px.
- Tombol utama: isi Tinta cetak, teks Lembar. Tombol sekunder: garis tepi 1 px. Tidak ada panah pada teks tombol.
- Cincin fokus: 3 px Tinta biro dengan jarak 2 px.
- Area sentuh minimal 44 × 44 px.

**Gerak.** Satu momen terorkestrasi: saat Penilaian pertama kali dimuat, tangga faktor terbentuk satu per satu dari rata-rata ke hasil, sekitar 700 ms, sekali saja. Sisanya hanya gerak yang menjawab tindakan pengguna: penanda bergeser 200 ms saat nilai berubah, bagian lipat terbuka. Tidak ada animasi masuk per bagian dan tidak ada efek melayang pada hover. Dengan `prefers-reduced-motion`, semuanya langsung ke keadaan akhir.

## 3. Tata Letak

Prinsip:
- Rata kiri di seluruh halaman. Tidak ada teks rata tengah.
- Kontainer maksimal 1200 px, grid 12 kolom, jarak antarkolom 24 px, bantalan halaman 24 px (16 px di ponsel).
- Hanya **satu** lembar berpermukaan: formulir isian di Penilaian. Grafik dan hasil diletakkan langsung di atas Kertas tanpa kotak, dipisahkan oleh ruang dan judul.
- Titik patah: 1100 px dan 700 px.

### 3.1 Penilaian (halaman pertama)

Desktop (di atas 1100 px): formulir 4 kolom di kiri, penggaris risiko 8 kolom di kanan.

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Timbang      Penilaian   Portofolio   Model   Unggah massal   Tentang data               │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│                                                                                          │
│  ┌─────────────────────┐   Ini contoh pengajuan. Ubah isian di kiri dan lihat risikonya  │
│  │ Sektor usaha        │   bergeser.                                                     │
│  │ [Restoran & hotel ▾]│                                                                 │
│  │                     │   31%   Perlu ditinjau                                          │
│  │ Tenor (bulan)       │   13 poin di atas rata-rata pinjaman (18%).                     │
│  │ ──────●────── [ 36 ]│                                                                 │
│  │                     │   Model  (FNN | TabNet)     [ ] Tampilkan model lain            │
│  │ Nilai pinjaman (USD)│                                                                 │
│  │ [ 48.000          ] │   ┌─────────────────────────────────────────────────────────┐   │
│  │                     │   │ Penggaris risiko: sumbu 0–100%, penanda, tangga faktor   │   │
│  │ Porsi jaminan SBA   │   │ (rincian di bagian 4)                                    │   │
│  │ ────●────────── 50% │   │                                                         │   │
│  │                     │   │                                                         │   │
│  │ Jumlah karyawan     │   └─────────────────────────────────────────────────────────┘   │
│  │ [ 6 ]               │                                                                 │
│  │                     │   [Jadikan pembanding]                                          │
│  │ Usaha baru   (•) Ya │                                                                 │
│  │ ▸ Data lain (8)     │                                                                 │
│  │ [Kembalikan contoh] │                                                                 │
│  └─────────────────────┘                                                                 │
│                                                                                          │
│  Untuk pembelajaran. Data pinjaman SBA Amerika Serikat sampai 2010. Bukan keputusan kredit. │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

Ponsel (di bawah 700 px): penggaris mini menempel di atas selama pengguna mengisi formulir, sehingga penanda terlihat bergerak. Tangga faktor lengkap ada di bawah formulir.

```text
┌────────────────────────────────────┐
│ Timbang                  Menu      │
├────────────────────────────────────┤
│ 31%  Perlu ditinjau                │  ← menempel di atas
│ ├────┼─────────▼──┼───────────────┤│
│  rata-rata 18%      batas 40%      │
├────────────────────────────────────┤
│ Sektor usaha                       │
│ [Restoran & hotel              ▾]  │
│ Tenor (bulan)                      │
│ ─────●────────────────  [ 36 ]     │
│ Nilai pinjaman (USD)               │
│ [ 48.000                        ]  │
│ Porsi jaminan SBA                  │
│ ────●─────────────────   50%       │
│ ▸ Data lain (8)                    │
├────────────────────────────────────┤
│ Faktor penentu                     │
│ Tenor 36 bulan          ▕███▏  +9  │
│ Sektor restoran         ▕██▏   +4  │
│ Nilai pinjaman $48.000  ▕█▏    −3  │
└────────────────────────────────────┘
```

Tablet (700–1100 px): formulir menjadi blok dua kolom di atas, penggaris risiko selebar penuh di bawahnya.

### 3.2 Portofolio

Pertanyaan yang dijawab: "Seperti apa data pinjaman yang dipakai model?"

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ header                                                                     │
├────────────────────────────────────────────────────────────────────────────┤
│ Dari {jumlah} pinjaman sampai 2010, {persen}% berakhir gagal bayar.        │ ← kalimat dari data
│                                                                            │
│ Sektor usaha                         Negara bagian                         │
│ ┌─────────────────────────────┐      ┌───────────────────────────────┐     │
│ │ batang horizontal terurut,  │      │ peta ubin 51 petak, warna     │     │
│ │ garis acuan rata-rata       │      │ menyimpang dari rata-rata     │     │
│ └─────────────────────────────┘      └───────────────────────────────┘     │
│                                                                            │
│ Gagal bayar per tahun persetujuan                                          │
│ ┌────────────────────────────────────────────────────────────────────┐     │
│ │ garis waktu dengan pita resesi besar (Des 2007 – Jun 2009)          │     │
│ └────────────────────────────────────────────────────────────────────┘     │
│ Catatan bias: pinjaman tahun-tahun akhir hanya tercatat jika hasilnya      │
│ sudah diketahui, sehingga angkanya bisa condong.                           │
└────────────────────────────────────────────────────────────────────────────┘
```

### 3.3 Model

Pertanyaan yang dijawab: "Model mana yang lebih baik, dan pada batas keputusan berapa?"

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ header                                                                     │
├────────────────────────────────────────────────────────────────────────────┤
│ {Model terbaik} menangkap {recall}% gagal bayar, {model lain} {recall}%.   │ ← kalimat dari metrics.json
│                                                                            │
│ Metrik                               Kurva                                 │
│ ┌───────────────────────────┐        ┌─────────────────────────────┐       │
│ │ baris per metrik, dua     │        │ PR dan ROC, dibedakan oleh  │       │
│ │ titik per baris + selisih │        │ gaya garis                  │       │
│ └───────────────────────────┘        └─────────────────────────────┘       │
│                                                                            │
│ Geser batas keputusan   ──────●────────   0,40                             │
│ ┌──────────────────────────┐ ┌──────────────────────────┐                  │
│ │ confusion matrix FNN     │ │ confusion matrix TabNet  │                  │
│ └──────────────────────────┘ └──────────────────────────┘                  │
│                                                                            │
│ Faktor terpenting secara keseluruhan (rata-rata |SHAP|, data uji)          │
└────────────────────────────────────────────────────────────────────────────┘
```

### 3.4 Unggah massal

Satu area unggah di atas, tabel hasil di bawah. Setiap baris tabel punya penggaris mini (garis 0–100% dengan satu penanda) sehingga hasil bisa dipindai tanpa membaca angka. Tombol **Unduh hasil (CSV)** di kanan atas tabel. Tabel bisa diurutkan menurut risiko.

## 4. Komponen Utama: Penggaris Risiko

### 4.1 Anatomi

```text
 0%          18%               31%     40%                                         100%
 ├───────────┼─────────────────┼───────┼─────────────────────────────────────────────┤
             ▲                 ▼       ┆
        rata-rata          pemohon     batas keputusan

 Tenor 36 bulan                    ·········▕█████████▏                       +9
 Sektor restoran                   ··················▕████▏                   +4
 Porsi jaminan SBA 50%             ······················▕█▏                  +1
 Nilai pinjaman $48.000            ·····················▕██▏  (menurun)        −3
 Faktor kecil lainnya (12)         ····················▕█▏                     −1
 Hasil                             ···························●                  31%
```

Keterangan:
- **Sumbu** (Tinta cetak): 0–100% dengan tanda di 0, 25, 50, 75, 100.
- **Rata-rata** (tanda berlabel pada sumbu): nilai dasar dari penjelas SHAP (`expected_value`), bukan angka yang diketik tangan. Dengan begitu tangga selalu tepat berujung di hasil.
- **Batas keputusan** (takik putus-putus): ambang yang dipilih di data validasi.
- **Penanda pemohon**: lingkaran Tinta biro pada probabilitas hasil, dengan garis pemandu tipis turun ke baris "Hasil".
- **Tangga**: tiap baris satu faktor, diurutkan menurut |kontribusi|. Batang membentang dari posisi kumulatif sebelumnya ke posisi sesudahnya. Batang ke kanan berwarna Stempel (+), ke kiri berwarna Teal (−). Lima faktor teratas ditampilkan; sisanya dijumlahkan menjadi satu baris "Faktor kecil lainnya (n)".
- Label faktor di kiri, nilai di kanan, dengan tanda + atau − yang selalu tampil. Satuan: **poin** (poin persentase).
- Pemberi label langsung di sumbu; tidak ada legenda.

### 4.2 Aturan data

Kontribusi dihitung pada **ruang probabilitas** (penjelas SHAP dijalankan pada keluaran probabilitas, bukan logit), sehingga penjumlahannya konsisten dengan jarak pada sumbu.

```json
{
  "model": "fnn",
  "probability": 0.31,
  "base_value": 0.18,
  "threshold": 0.40,
  "band": "review",
  "contributions": [
    {"feature": "Term", "label": "Tenor pinjaman", "display": "36 bulan", "delta": 0.09},
    {"feature": "Sector", "label": "Sektor usaha", "display": "Restoran & hotel", "delta": 0.04}
  ]
}
```

Uji otomatis: `sum(delta) == probability - base_value` dengan toleransi 0,005. Jika gagal, jangan gambar tangga; tampilkan teks galat (lihat 6.2).

Pita vonis, dengan konstanta yang boleh diubah dan harus dicatat di README:

| Pita | Kondisi | Teks |
|---|---|---|
| `ok` | p < 0,5 × batas | Risiko rendah |
| `review` | 0,5 × batas ≤ p < batas | Perlu ditinjau |
| `high` | p ≥ batas | Risiko tinggi |

Warna halaman tidak berubah mengikuti vonis. Vonis hanya berupa kalimat serif dengan batang vertikal pendek di sisi kiri (warna netral untuk `ok` dan `review`, Stempel untuk `high`) dan selalu disertai teks.

### 4.3 Interaksi

1. **Muat pertama:** penanda berada di rata-rata, lalu tangga terbentuk menuju hasil (momen gerak tunggal, bagian 2.3).
2. **Ubah isian:** penggeser dan pilihan langsung memperbarui; isian teks diperbarui saat Enter atau saat kehilangan fokus. Permintaan ditunda 300 ms dan permintaan lama dibatalkan dengan `AbortController`.
3. **Tampil bertahap:** `/api/predict` cepat, sehingga penanda bergeser lebih dulu. `/api/explain` lebih lambat, sehingga baris tangga lama dikaburkan hingga 40% dengan teks "Penjelasan diperbarui" sampai hasil baru tiba. Baris lama tidak boleh tampak seolah sesuai hasil baru.
4. **Pembanding:** tombol **Jadikan pembanding** menyimpan hasil saat ini sebagai penanda bayangan (garis putus-putus, di bawah sumbu). Pengguna menggeser isian dan melihat selisihnya. Setelah disimpan, muncul pemberitahuan "Pembanding disimpan."
5. **Tampilkan model lain:** takik berongga di atas sumbu berlabel nama model dan persentasenya ("TabNet 27%"). Penjelasan SHAP tetap hanya untuk model aktif.
6. **Sorotan dua arah:** menunjuk atau memfokuskan satu baris tangga menyorot nilai isian terkait di formulir, dan sebaliknya.
7. **Isian turunan:** `SBA_Appv`, `SBA_Portion`, `RealEstate`, dan `SameState` dihitung otomatis dari isian lain, tampil sebagai teks baca-saja berketerangan "dihitung otomatis". Pengguna tidak mengisi nilai yang saling bertentangan.

### 4.4 Aksesibilitas penggaris

- Wadah penggaris memakai `role="img"` dengan `aria-label` berisi ringkasan: "Peluang gagal bayar 31 persen, 13 poin di atas rata-rata 18 persen. Faktor terbesar: tenor 36 bulan, plus 9 poin."
- Wilayah `aria-live="polite"` memperbarui ringkasan itu saat hasil berubah.
- Daftar faktor juga tersedia sebagai tabel yang bisa dibaca pembaca layar (`<table>` dengan kolom Faktor, Nilai, Pengaruh). Baris tangga dapat difokuskan dengan papan tombol.
- Arah pengaruh selalu muncul sebagai kata dan tanda ("menaikkan +9", "menurunkan −3"), tidak hanya warna.

### 4.5 Implementasi

SVG buatan sendiri (`static/js/ruler.js`), tanpa pustaka grafik, dengan skala linear `x = padding + p * (lebar − 2·padding)`. Label yang bertabrakan diatur bergantian atas dan bawah; nama panjang dipotong dengan tooltip berisi nama lengkap.

## 5. Visualisasi Lain

### 5.1 Peta ubin negara bagian (Portofolio)

Satu petak per negara bagian dan DC pada grid yang meniru letak geografis (simpan koordinat sebagai `static/data/state_tiles.json`). Tidak memakai pustaka peta. Warna: skala menyimpang dengan titik tengah di rata-rata portofolio; di atas rata-rata condong ke Stempel, di bawah condong ke Teal. Tiap petak memuat singkatan dan persen. Sediakan `<details>` "Lihat sebagai tabel" untuk pembaca layar.

### 5.2 Sektor usaha (Portofolio)

Batang horizontal diurutkan menurut tingkat gagal bayar, warna Tinta cetak satu rupa, dengan garis vertikal putus-putus di rata-rata dan labelnya langsung di garis. Setiap nama sektor memuat kode NAICS dua digit dan tautan "Nilai pinjaman di sektor ini" yang memindahkan ke Penilaian dengan sektor terisi.

### 5.3 Perbandingan model (Model)

- **Metrik:** satu baris per metrik (Accuracy, Precision, Recall, F1, ROC-AUC, PR-AUC), dua titik per baris pada sumbu mini, angka persisnya di samping, dan kolom selisih. Rentang sumbu per baris menyesuaikan nilai kedua model dan ditulis di ujungnya, sehingga selisih kecil tetap terlihat.
- **Kurva PR dan ROC:** model dibedakan oleh gaya garis, bukan warna: FNN garis tegas, TabNet garis putus-putus, XGBoost (bila ada) titik-titik dan abu-abu. Label langsung di ujung garis.
- **Geser batas keputusan:** penggeser mengubah *confusion matrix*, precision, recall, dan F1 secara langsung. Hitungan dilakukan di peramban dari `score_histogram` (200 bin per kelas per model) yang diekspor saat evaluasi, sehingga server tidak menghitung apa pun. Tandai batas F1 tertinggi dan batas pilihan.
- **Confusion matrix:** sel diarsir Tinta cetak pada opasitas sebanding jumlah. Sel "gagal bayar tapi diprediksi lunas" (kesalahan paling mahal) diberi garis tepi dan keterangan teks, bukan warna lain.
- **Faktor terpenting:** batang rata-rata |SHAP| dari sampel data uji (misalnya 2.000 baris), dihitung sekali saat pelatihan dan disimpan di `metrics.json`.

### 5.4 Kerangka grafik garis (Chart.js)

Chart.js hanya untuk kurva PR/ROC dan garis waktu. Sesuaikan agar tidak tampak bawaan: tanpa garis grid kecuali garis dasar dan beberapa tanda penting, font Public Sans 13 px dengan angka tabular, label langsung, tanpa legenda, dan tanpa bayangan.

## 6. Teks Antarmuka

Gaya: bahasa Indonesia sehari-hari, *sentence case*, kata kerja aktif, satu tugas per teks. Satu istilah dipakai konsisten: **gagal bayar** (CHGOFF), **lunas** (PIF), **risiko** (peluang gagal bayar), **poin** (poin persentase).

### 6.1 Nama bidang

| Kolom | Label di antarmuka |
|---|---|
| `Sector` | Sektor usaha |
| `Term` | Tenor pinjaman (bulan) |
| `GrAppv` | Nilai pinjaman disetujui (USD) |
| `SBA_Appv` | Jaminan SBA (USD), dihitung otomatis |
| `SBA_Portion` | Porsi jaminan SBA |
| `RealEstate` | Dijaminkan properti (tenor 240 bulan atau lebih), dihitung otomatis |
| `NoEmp` | Jumlah karyawan |
| `NewExist` | Usaha baru (berdiri 2 tahun atau kurang) |
| `CreateJob` | Lapangan kerja baru |
| `RetainedJob` | Lapangan kerja dipertahankan |
| `IsFranchise` | Waralaba |
| `UrbanRural` | Lokasi usaha (perkotaan atau pedesaan) |
| `RevLineCr` | Kredit bergulir |
| `LowDoc` | Pengajuan dokumen ringkas |
| `State` | Negara bagian usaha |
| `BankState` | Negara bagian bank |
| `SameState` | Bank dan usaha satu negara bagian, dihitung otomatis |

Tooltip tiap bidang hanya menjelaskan **arti** kolom, bukan arah pengaruhnya, agar tidak mengesankan sebab-akibat.

### 6.2 Keadaan khusus

| Keadaan | Teks |
|---|---|
| Penjelasan sedang dihitung | Penjelasan diperbarui. |
| Server sedang bangun (layanan gratis tidur setelah 15 menit) | Server sedang bangun. Biasanya butuh sekitar satu menit. Halaman akan mencoba lagi otomatis. |
| Server tidak merespons | Prediksi gagal. Server tidak merespons. Periksa koneksi, lalu pilih Coba lagi. |
| Tangga tidak konsisten (uji additivitas gagal) | Penjelasan tidak bisa ditampilkan karena angkanya tidak konsisten. Hasil prediksi tetap berlaku. |
| Isian di luar rentang data latih | Nilai ini di luar rentang data latih ({min}–{maks}). Hasilnya kurang bisa diandalkan. |
| Unggah CSV: kolom hilang | Kolom "{nama}" tidak ditemukan. Unduh templat CSV. |
| Unggah CSV: terlalu banyak baris | File berisi {n} baris. Batasnya {maks} baris. |
| Pembanding tersimpan | Pembanding disimpan. |
| Catatan kaki tetap | Untuk pembelajaran. Data pinjaman SBA Amerika Serikat sampai 2010. Bukan keputusan kredit. |

Isian di luar rentang data latih tidak diblokir, hanya diberi peringatan, karena pengguna mungkin sengaja menguji nilai ekstrem.

### 6.3 Contoh awal

Contoh yang dimuat saat halaman pertama dibuka diambil dari **satu pinjaman nyata di data uji** (identitas sudah dibuang) yang prediksinya dekat dengan batas keputusan, sehingga penggeser terasa bermakna. Beri keterangan: "Contoh dari data uji."

## 7. Aksesibilitas dan Performa

Standar minimum:
- Responsif sampai lebar 360 px; tidak ada gulir horizontal pada badan halaman (tabel lebar bergulir di dalam wadahnya).
- Seluruh fungsi bisa dipakai dengan papan tombol; cincin fokus selalu terlihat.
- `prefers-reduced-motion` dihormati.
- Kontras teks minimal 4,5 : 1.
- Setiap grafik punya padanan teks atau tabel.
- Bidang isian punya `<label>` terkait dan pesan galat yang dibacakan (`aria-describedby`).

Anggaran performa (layanan gratis hanya 0,1 CPU dan 512 MB RAM):
- Data Portofolio dan Model berupa JSON statis yang dihitung sekali saat pelatihan; total kurang dari 150 KB.
- Hanya satu pustaka JS pihak ketiga (Chart.js).
- Target `/api/predict` di bawah 300 ms dan `/api/explain` di bawah 2 detik pada instans gratis. Jika SHAP terlalu lambat, kurangi jumlah data *background* sebelum mengubah desain.
- Berkas statis diberi `Cache-Control` panjang dan nama berkas ber-*hash*.

## 8. Struktur Front-end

```text
app/
├── templates/
│   ├── base.html           # header, catatan kaki, tautan font
│   ├── assess.html         # Penilaian
│   ├── portfolio.html
│   ├── model.html
│   ├── batch.html
│   └── about.html
└── static/
    ├── css/
    │   ├── tokens.css      # variabel di bagian 2
    │   ├── base.css
    │   └── components.css  # formulir, penggaris, tabel
    ├── js/
    │   ├── ruler.js        # penggaris risiko (SVG)
    │   ├── assess.js       # formulir, debounce, pembanding
    │   ├── charts.js       # Chart.js + peta ubin
    │   └── format.js       # Intl id-ID
    └── data/
        ├── state_tiles.json
        └── features.json   # label, satuan, rentang, tooltip
```

Kerangka token:

```css
:root {
  --kertas: #E8EDEB;
  --lembar: #FBFCFB;
  --tinta-cetak: #262B31;
  --tinta-biro: #3A3FB5;
  --stempel: #B0245A;
  --teal: #14706A;
  --garis: color-mix(in srgb, var(--tinta-cetak) 18%, transparent);

  --font-ui: "Public Sans", system-ui, "Segoe UI", sans-serif;
  --font-narasi: "Source Serif 4", Georgia, "Times New Roman", serif;

  --ruang-1: 4px;  --ruang-2: 8px;  --ruang-3: 12px; --ruang-4: 16px;
  --ruang-5: 24px; --ruang-6: 32px; --ruang-7: 48px; --ruang-8: 72px;

  --radius-lembar: 6px;
  --radius-kontrol: 3px;
}

body {
  background: var(--kertas);
  color: var(--tinta-cetak);
  font: 400 1rem/1.5 var(--font-ui);
  font-variant-numeric: tabular-nums;
}

:focus-visible {
  outline: 3px solid var(--tinta-biro);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  * { animation: none !important; transition: none !important; }
}
```

## 9. Peninjauan terhadap Pola Generik

Rencana ini ditinjau terhadap kebiasaan desain dashboard yang paling sering muncul. Bagian yang terasa seperti bawaan diganti dengan pilihan yang khusus untuk proyek ini.

| Draf awal | Diganti dengan | Alasan |
|---|---|---|
| Latar krem hangat, judul serif, aksen terakota | Kertas abu kehijauan dingin, aksen berdasarkan makna (biro, stempel, teal) | Kombinasi krem + serif + terakota adalah pola yang terlalu umum |
| Deretan kartu KPI berisi angka besar dan gradasi | Penggaris risiko sebagai bagian paling menonjol | Angka tunggal tidak menjelaskan *mengapa*; sumbu bersama menjelaskan |
| Gauge setengah lingkaran untuk risiko | Sumbu horizontal dengan rata-rata, batas, dan penanda | Sumbu bisa memuat penjelasan di atasnya; gauge tidak |
| Merah dan hijau untuk naik dan turun | Stempel dan Teal, ditambah tanda +/− dan posisi kiri/kanan | Aman untuk buta warna |
| Semua bagian dalam kartu bersudut sama dan bayangan sama | Satu lembar isian; grafik langsung di atas Kertas | Hirarki terbaca dari ruang, bukan dari kotak |
| Peta koroplet dengan pustaka peta | Peta ubin dari SVG/CSS | Lebih ringan di 512 MB RAM dan 0,1 CPU, dan lebih mudah dibaca untuk 51 wilayah |
| Batang berkelompok untuk membandingkan model | Titik per metrik, kolom selisih, dan penggeser batas | Selisih kecil terlihat; batas keputusan bisa dieksplorasi |
| Warna berbeda untuk tiap model | Gaya garis dan label langsung | Warna disisakan untuk makna risiko |
| Font bawaan (Inter, Roboto) dan label kapital kecil di atas judul | Public Sans + Source Serif 4; tanpa label kapital | Pilihan berdasarkan subjek, dan label tambahan dibuang |
| Animasi masuk di setiap bagian | Satu momen: tangga terbentuk sekali | Gerak hanya untuk menjelaskan cara membaca hasil |

## 10. Urutan Pengerjaan UI

- [ ] **Langkah 1:** Tulis `tokens.css`, `base.css`, dan kerangka `base.html`; cek tipografi dan kontras.
- [ ] **Langkah 2:** Bangun `ruler.js` dengan data tiruan (JSON bagian 4.2), termasuk uji additivitas.
- [ ] **Langkah 3:** Sambungkan formulir ke `/api/predict` dan `/api/explain` (debounce, batal permintaan, tampil bertahap).
- [ ] **Langkah 4:** Pembanding, model lain, dan keadaan khusus (bagian 6.2), termasuk server yang sedang bangun.
- [ ] **Langkah 5:** Halaman Portofolio dan Model dari JSON statis.
- [ ] **Langkah 6:** Unggah massal.
- [ ] **Langkah 7:** Pemeriksaan akhir.

Kriteria selesai:
- [ ] Tangga selalu berujung di penanda hasil (uji dengan 20 pengajuan acak).
- [ ] Berfungsi di lebar 360, 768, dan 1280 px.
- [ ] Seluruh alur Penilaian bisa dilakukan hanya dengan papan tombol.
- [ ] Simulasi buta warna di DevTools (protanopia, deuteranopia): arah pengaruh tetap terbaca.
- [ ] `prefers-reduced-motion` menghasilkan keadaan akhir tanpa animasi.
- [ ] Keadaan "server sedang bangun" diuji dengan layanan yang benar-benar tidur.
- [ ] Angka diformat `id-ID` di semua halaman.
- [ ] Skor aksesibilitas Lighthouse minimal 90.
