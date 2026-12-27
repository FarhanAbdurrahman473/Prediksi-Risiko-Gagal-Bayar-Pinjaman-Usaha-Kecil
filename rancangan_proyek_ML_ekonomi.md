# Rancangan Proyek Ujian Akhir Machine Learning, Kelas D (Tema: Economy)

## 1. Identitas Proyek

| Item | Isi |
|---|---|
| Tema | Economy |
| Judul | Prediksi Risiko Gagal Bayar Pinjaman Usaha Kecil Menggunakan Feedforward Neural Network dan TabNet Berbasis Web dengan Explainable AI (SHAP) |
| Jenis data | Tabular (numerik dan kategorikal) |
| Tugas | Klasifikasi biner: **lunas (PIF)** atau **gagal bayar (CHGOFF)** |
| Slot spreadsheet | Kelas D, bagian Economy (No. 16–20 masih kosong pada file yang dikirim) |

Segera isi spreadsheet agar topik ini tidak diambil orang lain.

### Topik ekonomi yang sudah terisi (hindari)

| Kelas | Topik |
|---|---|
| A | Prediksi Click-Through Rate iklan digital |
| B | Konsumen layanan keuangan (data teks) |
| C | Pendapatan taksi New York, atrisi karyawan, fitur saham IDX, harga properti, sentimen ulasan e-commerce |
| D | Belum ada |

## 2. Latar Belakang dan Tujuan

Usaha kecil berperan besar dalam penciptaan lapangan kerja, tetapi pinjaman kepada usaha kecil memiliki risiko gagal bayar. Proyek ini membangun sistem pendukung keputusan yang memperkirakan probabilitas gagal bayar sebuah pengajuan pinjaman dan menjelaskan faktor penyebabnya.

**Tujuan:**
1. Membangun dan membandingkan dua model deep learning untuk data tabular.
2. Menjelaskan hasil prediksi dengan SHAP.
3. Menyediakan aplikasi web yang bisa dicoba secara publik.

**Rumusan masalah:**
1. Model mana yang lebih baik mendeteksi pinjaman gagal bayar, FNN atau TabNet?
2. Fitur apa yang paling memengaruhi risiko gagal bayar?

## 3. Dataset

**Utama: Should This Loan be Approved or Denied? (U.S. Small Business Administration)**

- Kaggle: https://www.kaggle.com/datasets/mirbektoktogaraev/should-this-loan-be-approved-or-denied
- Artikel sumber: Li, Mickel & Taylor (2018), *Journal of Statistics Education*. https://doi.org/10.1080/10691898.2018.1434342
- Ukuran: **899.164 baris, 27 kolom**, periode 1987–2014
- Target: `MIS_Status` (PIF atau CHGOFF), dengan CHGOFF sekitar 17–18% (cek ulang saat EDA)

| Syarat tugas | Minimum | Dataset ini |
|---|---|---|
| Jumlah data | 50.000 | 899.164 |
| Jumlah kolom | 12 | 27 |
| Augmentasi | Maksimal 1:4 | Tidak diperlukan |

**Cadangan:** Census-Income (KDD), https://archive.ics.uci.edu/dataset/117 (299.285 baris, sekitar 40 fitur, lisensi CC BY 4.0). Tugasnya memprediksi kelompok pendapatan di atas atau di bawah USD 50 ribu. Kolom *instance weight* tidak boleh dipakai sebagai fitur.

## 4. Persiapan Data

### 4.1 Kolom yang wajib dibuang

| Kolom | Alasan |
|---|---|
| `ChgOffDate`, `ChgOffPrinGr` | **Kebocoran data**: berisi informasi setelah gagal bayar |
| `BalanceGross` | Informasi setelah pinjaman berjalan |
| `DisbursementDate`, `DisbursementGross` | Baru diketahui setelah pengajuan disetujui |
| `LoanNr_ChkDgt`, `Name`, `City`, `Zip` | Identitas atau kardinalitas terlalu tinggi |
| `Bank` | Kardinalitas tinggi (opsional: coba *frequency encoding*) |

### 4.2 Pembersihan

1. Buang baris tanpa `MIS_Status`.
2. Ubah kolom uang (`GrAppv`, `SBA_Appv`) dari teks seperti `$60,000.00` menjadi angka.
3. Rapikan nilai tidak valid pada `LowDoc`, `RevLineCr`, `NewExist`, dan `ApprovalFY`. Masukkan ke kategori `Unknown` atau perbaiki tipenya.
4. Batasi data ke pinjaman dengan `DisbursementDate` sampai 2010, sesuai saran artikel sumber. Pinjaman yang lebih baru cenderung hanya tercatat hasil akhirnya bila sudah cepat gagal atau cepat lunas, sehingga menimbulkan bias. Lakukan filter ini **sebelum** kolom tanggal dibuang.

### 4.3 Fitur akhir (17 fitur)

| Fitur | Keterangan |
|---|---|
| `State`, `BankState` | Negara bagian peminjam dan bank |
| `Sector` | Dua digit pertama `NAICS` |
| `Term` | Tenor dalam bulan |
| `NoEmp` | Jumlah karyawan |
| `NewExist` | Usaha baru atau lama |
| `CreateJob`, `RetainedJob` | Lapangan kerja dibuat dan dipertahankan |
| `IsFranchise` | Turunan dari `FranchiseCode` (0 atau 1 berarti bukan waralaba) |
| `UrbanRural` | Perkotaan atau pedesaan |
| `RevLineCr`, `LowDoc` | Jenis fasilitas kredit |
| `GrAppv`, `SBA_Appv` | Nilai disetujui dan nilai dijamin SBA |
| `SBA_Portion` | `SBA_Appv / GrAppv` |
| `RealEstate` | 1 jika `Term >= 240` |
| `SameState` | 1 jika `State == BankState` |

Fitur `Recession` yang ada di artikel sumber **tidak dipakai**, karena saat pengajuan belum diketahui apakah pinjaman akan melewati masa resesi.

### 4.4 Pembagian dan transformasi

- Split *stratified* 70% train, 15% validasi, 15% test dengan `random_state=42`.
- *Scaler* dan *encoder* hanya di-*fit* pada data train.
- Numerik: `log1p` untuk nilai uang dan jumlah karyawan, lalu `StandardScaler`.
- Kategorikal: indeks kategori untuk *embedding*, dengan satu indeks khusus untuk nilai yang belum pernah muncul.
- Ketidakseimbangan kelas: *class weight* pada fungsi loss.

## 5. Pemodelan

| Peran | Model | Konfigurasi awal |
|---|---|---|
| Model 1 | Feedforward Neural Network + *entity embedding* | Dense 256-128-64, BatchNorm, ReLU, Dropout 0,3, AdamW lr 0,001, batch 1024 |
| Model 2 | TabNet (`pytorch-tabnet`) | n_d = n_a = 16, n_steps = 3, gamma = 1,3, batch 4096, virtual batch 256 |
| Pembanding (opsional) | XGBoost | Hanya *baseline*, bukan model deep learning |

- **Early stopping** berdasarkan PR-AUC validasi.
- **Tuning** dengan Optuna, sekitar 20–30 percobaan per model. Boleh memakai sampel data saat tuning.
- **Training** di Google Colab atau Kaggle Notebook agar mendapat GPU.

### Eksperimen

| Kode | Eksperimen | Pertanyaan yang dijawab |
|---|---|---|
| E1 | FNN dan TabNet tanpa *class weight* | Bagaimana performa dasarnya? |
| E2 | Ditambah *class weight* | Apakah deteksi gagal bayar membaik? |
| E3 | Ditambah tuning dan optimasi *threshold* | Berapa performa terbaiknya? |
| E4 | Model terbaik tanpa `Term` dan `RealEstate` | Seberapa bergantung model pada tenor, dan apakah ada indikasi kebocoran? |

### Metrik

Accuracy, Precision, Recall, F1 (kelas gagal bayar dan macro), ROC-AUC, PR-AUC, dan *confusion matrix*.

Accuracy saja tidak cukup: model yang selalu menebak "lunas" sudah mendapat sekitar 82%. Jika skor hampir sempurna, periksa lagi kemungkinan kebocoran data.

### Tabel hasil (diisi setelah training)

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC |
|---|---|---|---|---|---|---|
| FNN | | | | | | |
| TabNet | | | | | | |
| XGBoost (opsional) | | | | | | |

## 6. Aplikasi Web

**Arsitektur:** HTML, CSS, JavaScript (Chart.js) → REST API Flask → model ONNX (`onnxruntime`)

Model dilatih dengan PyTorch lalu diekspor ke ONNX, sehingga server tidak perlu memasang PyTorch dan lebih hemat memori.

### Halaman dan fitur

| Halaman | Fitur |
|---|---|
| Beranda | Penjelasan masalah, dataset, dan cara pakai |
| Prediksi | Form pengajuan, pilihan model, *gauge* probabilitas, status: layak / perlu ditinjau / berisiko |
| Penjelasan | Grafik SHAP berisi faktor yang menaikkan dan menurunkan risiko |
| Simulasi *what-if* | Geser tenor, nilai pinjaman, atau porsi jaminan dan lihat perubahan risiko |
| Prediksi massal | Unggah CSV dan unduh hasilnya |
| Dashboard | Grafik EDA per sektor dan negara bagian, serta perbandingan metrik model |

Tampilan harus responsif di ponsel dan laptop. Tambahkan catatan bahwa aplikasi ini untuk pembelajaran, bukan keputusan kredit sungguhan.

### API

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/api/meta` | Daftar pilihan untuk form |
| POST | `/api/predict` | Probabilitas gagal bayar |
| POST | `/api/explain` | Nilai SHAP untuk satu pengajuan |
| POST | `/api/batch` | Prediksi dari CSV (batasi jumlah baris) |
| GET | `/api/metrics` | Hasil evaluasi model |

## 7. Struktur Repository

```text
sba-loan-risk/
├── app/
│   ├── app.py
│   ├── inference.py
│   ├── explain.py
│   ├── templates/
│   └── static/            # css, js
├── sba_loan_risk.ipynb    # satu notebook: EDA, preprocessing, FNN, TabNet, evaluasi & SHAP, ekspor ONNX
├── src/preprocessing.py   # dipakai bersama oleh training dan web
├── models/                # .onnx, preprocessor.joblib, metrics.json
├── reports/figures/
├── data/                  # tidak di-commit
├── pyproject.toml
├── pdm.lock
├── requirements.txt
├── .gitignore
└── README.md
```

File CSV dataset berukuran besar, jadi jangan di-commit. Cantumkan cara mengunduhnya di README. Saat pengerjaan lokal, notebook membaca `../UAP/SBAnational.csv` (path lain bisa diatur lewat `resolve_data_path(...)` di sel konfigurasi).

Seluruh tahap notebook digabung dalam `sba_loan_risk.ipynb` dengan seksi Markdown: EDA → Preprocessing → Training FNN → Training TabNet → Eksperimen E1–E4 & Evaluasi → SHAP & Ekspor ONNX. Fungsi preprocessing tetap didefinisikan di `src/preprocessing.py` agar training dan aplikasi web memakai transformasi yang identik.

### Perintah PDM

```bash
pdm init
pdm add flask gunicorn onnxruntime numpy pandas scikit-learn joblib shap
pdm add -G train torch pytorch-tabnet xgboost optuna onnx matplotlib seaborn jupyter
pdm run flask --app app.app run
pdm export --prod --without-hashes -o requirements.txt
```

## 8. Deployment

**Pilihan utama: Render (paket gratis)**

| Pengaturan | Isi |
|---|---|
| Build command | `pip install -r requirements.txt` |
| Start command | `gunicorn app.app:app --workers 1 --bind 0.0.0.0:$PORT` |
| Environment | `PYTHON_VERSION=3.11.9` |

Hal yang perlu diperhatikan:
- RAM paket gratis hanya 512 MB, jadi gunakan ONNX dan 1 worker.
- Layanan tidur setelah 15 menit tanpa pengunjung. **Buka link beberapa menit sebelum demo.**
- Hugging Face Spaces untuk Docker dan Gradio pada CPU dasar kini membutuhkan langganan PRO, sehingga tidak disarankan.

## 9. Tahapan Pengerjaan

- [ ] **Tahap 1:** Daftarkan judul, unduh data, lakukan EDA.
- [ ] **Tahap 2:** Preprocessing. Uji juga lebih awal ekspor TabNet ke ONNX dengan model kecil. Jika gagal, ganti Model 2 dengan FT-Transformer dan sesuaikan judul.
- [ ] **Tahap 3:** Training E1 sampai E4.
- [ ] **Tahap 4:** Evaluasi dan SHAP.
- [ ] **Tahap 5:** Bangun aplikasi web. Cek pemakaian memori SHAP; jika melebihi batas, kurangi data *background*.
- [ ] **Tahap 6:** Deploy, tulis README, siapkan demo.

## 10. Isi README (sesuai ketentuan tugas)

1. **Project Description:** latar belakang dan tujuan.
2. **Installation Steps:** clone, `pdm install`, unduh data, jalankan aplikasi.
3. **Model Description:** arsitektur FNN dan TabNet serta analisis performa.
4. **Results and Analysis:** tabel metrik, *confusion matrix*, kurva ROC dan PR, grafik SHAP.
5. **Live Demo Link:** tautan Render.

## 11. Kaitan dengan Kriteria Penilaian

| Kriteria | Bobot | Yang disiapkan |
|---|---|---|
| Dataset dan masalah | 10 | Data resmi SBA dengan masalah ekonomi yang jelas |
| Memenuhi kriteria | 10 | 899 ribu baris, 27 kolom, dua model deep learning |
| Program berjalan tanpa error | 10 | Validasi input, uji lokal dan uji di server |
| Implementasi dan analisis model | 10 | Eksperimen E1–E4 |
| Penjelasan hasil analisis | 20 | Metrik, *confusion matrix*, SHAP |
| Deployment, fungsi, kreativitas | 10 | Web custom, *what-if*, prediksi massal |
| Dokumentasi dan GitHub | 10 | README lengkap, commit bertahap |
| Menjawab pertanyaan asisten | 20 | Latihan dari daftar di bawah |

## 12. Latihan Pertanyaan Asisten

**Apa itu data leakage di proyek ini?**
Model memakai informasi yang belum tersedia saat prediksi dibuat, misalnya `ChgOffPrinGr` yang baru terisi setelah gagal bayar.

**Mengapa tidak cukup melihat accuracy?**
Kelasnya tidak seimbang. Menebak "lunas" terus sudah menghasilkan accuracy tinggi tanpa mendeteksi satu pun gagal bayar.

**Apa beda precision dan recall di sini?**
Precision: dari yang diprediksi gagal bayar, berapa yang benar. Recall: dari semua yang benar-benar gagal bayar, berapa yang tertangkap.

**Kesalahan mana yang lebih mahal?**
Umumnya meloloskan peminjam yang akhirnya gagal bayar, karena bank kehilangan pokok pinjaman. Menolak peminjam baik menghilangkan potensi bunga.

**Apa beda FNN dan TabNet?**
FNN memproses semua fitur sekaligus lewat lapisan *dense*. TabNet memilih sebagian fitur secara bertahap dengan mekanisme *attention*.

**Apa arti nilai SHAP?**
Kontribusi tiap fitur yang mendorong prediksi naik atau turun dari nilai dasar. Ini menjelaskan perilaku model, bukan hubungan sebab-akibat.

**Bagaimana memilih threshold?**
Dipilih dari data validasi (misalnya F1 tertinggi atau biaya terendah), lalu diuji sekali pada data test.

**Apa keterbatasan proyek ini?**
Data berasal dari Amerika Serikat dan sudah lama, sehingga tidak bisa langsung diterapkan ke UMKM Indonesia. Data juga hanya berisi pinjaman yang **disetujui**, jadi model tidak pernah belajar dari pengajuan yang ditolak.
