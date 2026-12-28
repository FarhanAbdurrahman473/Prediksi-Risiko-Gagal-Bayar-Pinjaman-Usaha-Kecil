# 💸 Timbang - Prediksi Risiko Gagal Bayar Pinjaman SBA

### Sistem Machine Learning untuk Analisis Risiko Kredit Usaha Kecil

[![Python 3.10+](https://img.shields.io/badge/python-3.10+-blue.svg)](https://www.python.org/downloads/)
[![Flask](https://img.shields.io/badge/Flask-3.x-green.svg)](https://flask.palletsprojects.com/)
[![PDM](https://img.shields.io/badge/PDM-package_manager-purple.svg)](https://pdm-project.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

<div align="center">
  <img src="https://img.shields.io/badge/Baseline-875K%2B_Rows-blue" alt="Dataset">
  <img src="https://img.shields.io/badge/Models-5-brightgreen" alt="Models">
  <img src="https://img.shields.io/badge/Features-17-purple" alt="Features">
</div>

---

## Daftar Isi

- [Overview](#-overview)
- [Dataset](#-dataset)
- [Metodologi](#-metodologi)
- [Arsitektur dan Model](#-arsitektur-dan-model)
- [Perbandingan Performa](#-perbandingan-performa)
- [Analisis Hasil](#-analisis-hasil)
- [Visualisasi Lengkap](#-visualisasi-lengkap)
- [Fitur Aplikasi](#-fitur-aplikasi)
- [Instalasi](#-instalasi)
- [Penggunaan](#-penggunaan)
- [Live Demo](#-live-demo)
- [Struktur Proyek](#-struktur-proyek)
- [Teknologi](#-teknologi)
- [Referensi](#-referensi)

---

## 🎯 Overview

**Timbang** adalah aplikasi web berbasis Machine Learning untuk memperkirakan probabilitas gagal bayar pinjaman usaha kecil dari U.S. Small Business Administration (SBA).

Proyek ini membandingkan lima pendekatan: **FNN dengan Entity Embedding**, **TabNet**, **XGBoost**, **Random Forest**, dan **FNN ablasi**. Hasil model disajikan melalui dashboard interaktif yang mendukung prediksi tunggal, prediksi massal, simulasi, analisis faktor risiko, dan perbandingan performa.

### Konteks Akademik

- **Mata Kuliah:** Machine Learning
- **Semester:** 7
- **Kelas:** D
- **Tema:** Ekonomi
- **Institusi:** Universitas Muhammadiyah Malang
- **Jenis Proyek:** Ujian Akhir Praktikum (UAP)

### Sorotan Proyek

- ✅ Prediksi probabilitas gagal bayar secara real-time
- ✅ Lima model Machine Learning dan Deep Learning
- ✅ Pelatihan, tuning ambang, dan kalibrasi probabilitas
- ✅ Prediksi massal melalui unggahan CSV
- ✅ Analisis SHAP dan explainable AI
- ✅ Dashboard metrik, kurva ROC/PR, dan portofolio risiko
- ✅ Deployment model FNN ke format ONNX untuk inferensi ringan

> **Peringatan:** Aplikasi ini hanya merupakan alat bantu analisis berdasarkan data historis. Hasil prediksi **bukan keputusan kredit final** dan tidak menggantikan proses underwriting atau nasihat keuangan profesional.

---

## 📊 Dataset

### Informasi Dataset

- **Nama:** *Should This Loan be Approved or Denied?*
- **Sumber:** [Kaggle - SBA National Dataset](https://www.kaggle.com/datasets/mirbektoktogaraev/should-this-loan-be-approved-or-denied)
- **Periode:** 1987–2014
- **Ukuran Awal:** 899.164 baris dan 27 kolom
- **Ukuran Setelah Pembersihan:** 875.058 baris dan 18 kolom
- **Proporsi Gagal Bayar:** sekitar 17,8%
- **Split Data:** stratified 70% latih, 15% validasi, dan 15% uji

### Distribusi Target

| Status | Nilai Target | Distribusi |
|---|---:|---:|
| Pinjaman lunas | `P I F` | sekitar 82,2% |
| Gagal bayar | `CHGOFF` | sekitar 17,8% |

### Fitur yang Digunakan

| Kelompok | Fitur |
|---|---|
| Numerik | `Term`, `NoEmp`, `CreateJob`, `RetainedJob`, `GrAppv`, `SBA_Appv`, `SBA_Portion` |
| Biner | `IsFranchise`, `RealEstate`, `SameState` |
| Kategorikal | `State`, `BankState`, `Sector`, `NewExist`, `UrbanRural`, `RevLineCr`, `LowDoc` |

### Penanganan Ketidakseimbangan Kelas

Dataset memiliki ketidakseimbangan kelas yang cukup signifikan. Penanganan yang digunakan meliputi:

- Class weight pada model FNN
- `scale_pos_weight` pada XGBoost
- Subsampel seimbang pada Random Forest
- Pemilihan ambang dari F1 pada data validasi
- Evaluasi utama menggunakan PR-AUC, bukan akurasi saja

### Pencegahan Data Leakage

Kolom yang hanya diketahui setelah pinjaman gagal atau setelah pencairan dibuang dari pipeline, antara lain `ChgOffDate`, `ChgOffPrinGr`, `DisbursementDate`, `DisbursementGross`, dan `BalanceGross`.

Scaler serta vocabulary fitur kategorikal hanya di-fit pada data latih dan digunakan kembali untuk data validasi serta uji.

---

## 🧠 Metodologi

Pipeline pembelajaran Machine Learning proyek ini terdiri atas:

1. Pembersihan data dan validasi target
2. Pembatasan periode pencairan pinjaman
3. Pembentukan fitur melalui `build_features()`
4. Split data secara stratified
5. Encoding kategorikal dan standardisasi numerik
6. Pelatihan empat model utama dan satu model ablasi
7. Pemilihan ambang probabilitas berdasarkan F1 validasi
8. Kalibrasi probabilitas model FNN
9. Ekspor model FNN ke format ONNX
10. Penyajian prediksi dan penjelasan pada aplikasi web

> Pipelines training dan inferensi menggunakan fungsi preprocessing yang sama, yaitu `src/preprocessing.py`.

---

## 🏗️ Arsitektur dan Model

### 1. FNN + Entity Embedding

```text
Fitur Numerik ──────► StandardScaler ──┐
                                       ├──► Concatenate
Fitur Kategorikal ─► Entity Embedding ─┘
                                  │
                                  ▼
Dense(256) → BatchNorm → ReLU → Dropout(0.3)
                  │
                  ▼
Dense(128) → BatchNorm → ReLU → Dropout(0.3)
                  │
                  ▼
Dense(64) → ReLU → Sigmoid
```

- Optimizer: AdamW
- Loss: binary crossentropy
- Class weight: `n_neg/n_pos`
- Early stopping berdasarkan PR-AUC
- Kalibrasi: Isotonic Regression
- Format deployment: ONNX

### 2. TabNet

TabNet menggunakan attentive feature selection dengan sequential attention. Konfigurasi utama meliputi `n_d=n_a=16`, `n_steps=3`, dan evaluasi dengan PR-AUC.

- Cocok untuk data tabular
- Mendukung interpretasi pentingnya fitur
- Menghasilkan performa validasi yang kompetitif

### 3. XGBoost

Model gradient boosting berbasis pohon digunakan sebagai pembanding utama.

- `n_estimators`: 2000
- `max_depth`: 8
- `scale_pos_weight`: digunakan untuk ketidakseimbangan kelas
- `eval_metric`: `aucpr`
- Early stopping pada validasi

### 4. Random Forest

Random Forest digunakan sebagai pembanding ensemble berbasis pohon.

- 100 pohon
- `max_depth`: 14
- `min_samples_leaf`: 50
- `balanced_subsample`

### 5. FNN E4 — Ablasi

FNN E4 dilatih tanpa fitur `Term` dan `RealEstate` untuk mengukur kontribusi kedua variabel tersebut.

Eksperimen ini menunjukkan bahwa fitur `Term` sangat memengaruhi performa model. Namun, korelasi kuat bukan bukti hubungan sebab-akibat dan hasil perlu ditafsirkan secara hati-hati.

---

## 📊 Perbandingan Performa

Data uji adalah 15% dari 875.058 baris yang dipisahkan secara stratified. Ambang keputusan dipilih berdasarkan F1 pada data validasi.

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC | Ambang |
|---|---:|---:|---:|---:|---:|---:|---:|
| FNN + Embedding | 0.9238 | 0.8018 | 0.7598 | 0.7802 | 0.9532 | 0.8519 | 0.75 |
| TabNet | **0.9363** | **0.8306** | **0.8070** | **0.8186** | **0.9679** | **0.8860** | 0.77 |
| XGBoost | 0.9265 | 0.7958 | 0.7897 | 0.7928 | 0.9615 | 0.8445 | 0.64 |
| Random Forest | 0.9248 | 0.7929 | 0.7817 | 0.7873 | 0.9580 | 0.8541 | 0.69 |
| FNN E4 — Ablasi | 0.7932 | 0.4387 | 0.5778 | 0.4987 | 0.8004 | 0.4964 | 0.63 |

> Baseline menebak semua pinjaman lunas menghasilkan akurasi sekitar 82,2%.

### Kurva Precision-Recall

Gambar ini membandingkan trade-off precision dan recall untuk setiap model pada data uji.

![Kurva Precision-Recall](reports/figures/model_comparison_pr.png)

### Kurva ROC

Gambar ini membandingkan kemampuan setiap model membedakan pinjaman gagal bayar dan lunas pada berbagai ambang keputusan.

![Kurva ROC](reports/figures/model_comparison_roc.png)

---

## 🔍 Analisis Hasil

### Temuan Utama

- TabNet memperoleh performa uji terbaik pada seluruh metrik utama, termasuk PR-AUC 0.8860.
- Random Forest mencatat PR-AUC uji tertinggi keempat hanya sedikit di bawah FNN.
- FNN, TabNet, XGBoost, dan Random Forest memiliki performa yang relatif berdekatan.
- Penghapusan `Term` dan `RealEstate` menurunkan PR-AUC FNN secara drastis dari 0.8519 menjadi 0.4964.
- Kalibrasi Isotonic menurunkan Brier Score FNN dari 0.0783 menjadi 0.0569.

### Mengapa FNN Digunakan pada Deployment

Walaupun TabNet dan XGBoost mendapatkan hasil validasi yang kuat, aplikasi web men-deploy **FNN dalam format ONNX** karena:

- Tidak membutuhkan runtime PyTorch atau XGBoost di server
- Ukuran artefak lebih ringan
- Inferensi ONNX Runtime cepat
- Pipeline preprocessing dapat dipakai bersama untuk training dan web
- Probabilitas sudah dikalibrasi
- Penjelasan prediksi tersedia untuk model FNN

### Analisis Overfitting

| Model | Gap PR-AUC |
|---|---:|
| FNN | -0.6760 |
| FNN E4 | -0.3210 |
| TabNet | 0.0156 |
| XGBoost | 0.0331 |
| Random Forest | 0.0094 |

Nilai gap negatif pada FNN perlu ditafsirkan bersama metode pelatihan dan distribusi target. TabNet, XGBoost, dan Random Forest menunjukkan gap validasi latih yang relatif kecil.

### Pentingnya Fitur

Analisis SHAP tersedia untuk FNN, XGBoost, dan Random Forest pada halaman `Model`.

![SHAP FNN](reports/figures/shap_summary_fnn.png)

Grafik evaluasi tambahan tersedia pada bagian [Visualisasi Lengkap](#-visualisasi-lengkap).

---

## 🖼️ Visualisasi Lengkap

Bagian ini memuat seluruh 22 gambar hasil analisis yang tersimpan di [`reports/figures/`](reports/figures/). Setiap visualisasi menjelaskan proses pelatihan, perbandingan performa, kesalahan prediksi, atau interpretabilitas model.

### Distribusi Data

#### Distribusi Target

Menunjukkan proporsi pinjaman lunas (`P I F`) dan gagal bayar (`CHGOFF`) pada dataset setelah pembersihan.

![Distribusi Target](reports/figures/target_distribution.png)

### Kurva Perbandingan Model

#### Precision-Recall Model

Menunjukkan hubungan precision dan recall untuk kelima model. Kurva ini lebih informatif daripada ROC-AUC untuk kelas gagal bayar yang lebih sedikit.

![Perbandingan Precision-Recall](reports/figures/model_comparison_pr.png)

#### ROC Model

Menunjukkan kemampuan discriminasi setiap model pada seluruh ambang klasifikasi.

![Perbandingan ROC](reports/figures/model_comparison_roc.png)

### Kurva Pelatihan

#### FNN

Memvisualisasikan perkembangan loss, akurasi, dan PR-AUC FNN selama epoch training serta membandingkannya dengan data validasi.

![Kurva Training FNN](reports/figures/fnn_training_curve.png)

#### FNN E4

Memvisualisasikan pelatihan FNN ablasi yang mengecualikan fitur `Term` dan `RealEstate`.

![Kurva Training FNN E4](reports/figures/fnn_e4_training_curve.png)

#### TabNet

Memvisualisasikan loss dan metrik validasi TabNet selama proses training.

![Kurva Training TabNet](reports/figures/tabnet_training_curve.png)

#### XGBoost

Menunjukkan progres learning curve XGBoost, termasuk metrik yang digunakan untuk mengawasi early stopping.

![Kurva Training XGBoost](reports/figures/xgb_training_curve.png)

#### Random Forest

Menunjukkan hasil evaluasi dan karakteristik training Random Forest. Grafik ini digunakan sebagai pembanding model berbasis pohon.

![Kurva Training Random Forest](reports/figures/rf_training_curve.png)

### Confusion Matrix

#### FNN

Menampilkan True Negative, False Positive, False Negative, dan True Positive untuk prediksi FNN pada data uji.

![Confusion Matrix FNN](reports/figures/fnn_cm.png)

#### FNN E4

Menampilkan dampak penghilangan `Term` dan `RealEstate` terhadap jumlah kesalahan prediksi.

![Confusion Matrix FNN E4](reports/figures/fnn_e4_cm.png)

#### TabNet

Menunjukkan jumlah prediksi benar dan salah TabNet pada kedua kelas target.

![Confusion Matrix TabNet](reports/figures/tabnet_cm.png)

#### XGBoost

Menunjukkan distribusi prediksi XGBoost pada data uji.

![Confusion Matrix XGBoost](reports/figures/xgb_cm.png)

#### Random Forest

Menunjukkan distribusi prediksi Random Forest pada data uji.

![Confusion Matrix Random Forest](reports/figures/rf_cm.png)

#### Ringkasan Semua Confusion Matrix

Menggabungkan confusion matrix kelima model agar mudah dibandingkan dalam satu gambar.

![Perbandingan Semua Confusion Matrix](reports/figures/all_confusion_matrices.png)

### Analisis Overfitting

#### Gap Overfitting

Merangkum selisih performa antara data latih dan validasi untuk setiap model. Selisih yang lebih kecil umumnya menunjukkan generalisasi yang lebih stabil.

![Gap Overfitting](reports/figures/overfitting_gap.png)

#### Kurva Gap Overfitting

Menampilkan perubahan metrik atau gap performa secara lebih rinci untuk membantu membandingkan stabilitas model.

![Kurva Gap Overfitting](reports/figures/overfitting_gap_curves.png)

#### Akurasi pada Tahap Eksperimen

Memvisualisasikan akurasi pada eksperimen E1–E4, termasuk pengaruh class weight, tuning, dan penghapusan fitur.

![Akurasi Berdasarkan Tahap Eksperimen](reports/figures/validation_accuracy_by_stage.png)

### Analisis Kesalahan

#### Error Analysis

Merangkum kesalahan model berdasarkan segmen fitur, sehingga dapat dilihat kategori pinjaman mana yang cenderung salah diklasifikasikan.

![Error Analysis](reports/figures/error_analysis.png)

Data segmentasi kesalahan lengkap tersedia pada [`error_analysis.csv`](reports/figures/error_analysis.csv).

#### Contoh Salah Klasifikasi

Menampilkan contoh pinjaman yang diprediksi salah beserta konteks fiturnya untuk analisis kasus individual.

![Contoh Salah Klasifikasi](reports/figures/misclassification_examples.png)

Versi interaktif tersedia pada [`misclassification_examples.html`](reports/figures/misclassification_examples.html).

### Explainable AI — SHAP

#### SHAP FNN

Menunjukkan fitur yang meningkatkan atau menurunkan probabilitas gagal bayar pada prediksi FNN.

![SHAP FNN](reports/figures/shap_summary_fnn.png)

#### SHAP XGBoost

Menunjukkan nilai kontribusi dan urutan pentingnya fitur pada model XGBoost.

![SHAP XGBoost](reports/figures/shap_summary_xgb.png)

#### SHAP Random Forest

Menunjukkan dampak relatif setiap fitur terhadap prediksi Random Forest.

![SHAP Random Forest](reports/figures/shap_summary_rf.png)

---

## 🎨 Fitur Aplikasi

### Prediksi Tunggal

Memasukkan data pinjaman secara manual lalu menampilkan:

- Probabilitas gagal bayar
- Status prediksi
- Tingkat risiko
- Ambang model
- Kontribusi faktor risiko

### Prediksi Massal

Mengunggah CSV berisi hingga 500 baris dan mengunduh hasil prediksi dalam format CSV.

- Templat CSV tersedia pada halaman unggah massal
- Mendukung pemilihan model
- Menambahkan probabilitas, label, tingkat risiko, dan nama model

### Simulasi Risiko

Pengguna dapat mengubah parameter pinjaman untuk melihat pengaruhnya terhadap probabilitas gagal bayar.

### Dashboard

- Distribusi portofolio
- Metrik status pinjaman
- Visualisasi data
- Ringkasan risiko

### Halaman Model

- Perbandingan lima model
- Tabel metrik
- Kurva ROC dan Precision-Recall
- Confusion matrix
- Hasil eksperimen dan ablasi

---

## 🚀 Instalasi

### Prasyarat

- Python 3.10–3.12
- PDM
- Git

### 1. Clone Repositori

```bash
git clone https://github.com/FarhanAbdurrahman473/Prediksi-Risiko-Gagal-Bayar-Pinjaman-Usaha-Kecil.git
cd UAP
```

### 2. Install Dependensi

```bash
pdm install
```

Untuk pelatihan ulang dan eksperimen notebook:

```bash
pdm install -G train
```

### 3. Siapkan Dataset

Unduh dataset dari Kaggle, terima ketentuan dataset, lalu letakkan file sebagai:

```text
UAP/SBAnational.csv
```

Dataset mentah tidak di-commit ke repository.

### 4. Jalankan Aplikasi

```bash
pdm run dev
```

Buka `http://127.0.0.1:5000`.

Mode produksi lokal:

```bash
pdm run start
```

---

## 💻 Penggunaan

### Menjalankan Flask

```bash
pdm run flask --app app.app run
```

### Melatih Ulang Model

1. Pastikan `SBAnational.csv` berada pada root folder `UAP`.
2. Buka `sba_loan_risk.ipynb`.
3. Jalankan semua sel dengan pilihan **Restart & Run All**.
4. Notebook menghasilkan artefak pada folder `models/` dan grafik pada folder `reports/`.

### Prediksi Melalui API

Contoh endpoint prediksi:

```http
POST /api/predict
Content-Type: application/json
```

```json
{
  "Term": 84,
  "NoEmp": 5,
  "CreateJob": 0,
  "RetainedJob": 5,
  "GrAppv": 100000,
  "SBA_Appv": 80000,
  "SBA_Portion": 0.8,
  "IsFranchise": 0,
  "RealEstate": 0,
  "SameState": 1,
  "State": "CA",
  "BankState": "CA",
  "Sector": "72",
  "NewExist": "EXISTING",
  "UrbanRural": "URBAN",
  "RevLineCr": "N",
  "LowDoc": "N",
  "model": "fnn"
}
```

### Endpoint Aplikasi

| Endpoint | Fungsi |
|---|---|
| `/` | Prediksi tunggal |
| `/dashboard` | Dashboard portfolio |
| `/unggah-massal` | Prediksi CSV massal |
| `/model` | Perbandingan model |
| `/tentang-data` | Informasi dataset |
| `/api/meta` | Metadata fitur dan model |
| `/api/predict` | Prediksi satu pinjaman |
| `/api/batch` | Prediksi massal |
| `/api/metrics` | Metrik model |
| `/health` | Pemeriksaan status aplikasi |

---

## 🌐 Live Demo

- Live demo: [https://galbay.withnisya.my.id/](https://galbay.withnisya.my.id/)
- Lokal: `http://127.0.0.1:5000`
- Dokumentasi Flask: [flask.palletsprojects.com](https://flask.palletsprojects.com/)

Contoh deployment:

```bash
gunicorn app.app:app --workers 1 --bind 0.0.0.0:$PORT
```

---

## 📁 Struktur Proyek

```text
UAP/
├── app/
│   ├── static/
│   │   ├── css/              # Styling dashboard
│   │   ├── js/               # Interaksi frontend dan grafik
│   │   ├── img/              # Kurva dan hasil analisis
│   │   └── data/             # Data tampilan dan template CSV
│   ├── templates/            # Template HTML Flask
│   ├── app.py                # Route dan API
│   ├── inference.py          # Service inferensi ONNX
│   └── explain.py            # Pembentukan penjelasan prediksi
├── src/
│   └── preprocessing.py      # Feature engineering bersama training/web
├── models/
│   ├── fnn.onnx              # Model deployment utama
│   ├── preprocessor.joblib
│   ├── meta.json
│   ├── metrics.json
│   ├── calibration.json
│   └── calibrator.joblib
├── reports/
│   └── figures/              # Grafik evaluasi dan SHAP
├── sba_loan_risk.ipynb       # Notebook training, EDA, dan analisis
├── pyproject.toml
├── pdm.lock
├── requirements.txt
├── SBAnational.csv           # Dataset lokal, tidak di-commit
└── README.md
```

---

## 🛠️ Teknologi

### Machine Learning

- PyTorch
- PyTorch TabNet
- XGBoost
- scikit-learn
- ONNX Runtime

### Web

- Flask
- Gunicorn
- HTML
- CSS
- JavaScript

### Data dan Visualisasi

- pandas
- NumPy
- Matplotlib
- Seaborn
- SHAP
- Plotly

### Pengelolaan Paket

- PDM
- pip
- Jupyter Notebook

---

## 📚 Referensi

### Dataset

- Li, M., Mickel, A., & Taylor, S. (2018). *Should This Loan be Approved or Denied?: A Large Dataset with Class Assignment Guidelines*. Journal of Statistics Education, 26(1), 55–66.
- [U.S. SBA Loan Dataset — Kaggle](https://www.kaggle.com/datasets/mirbektoktogaraev/should-this-loan-be-approved-or-denied)

### Model

- Arik, S. O., & Pfister, T. (2021). *TabNet: Attentive Interpretable Tabular Learning*. AAAI.
- Chen, T., & Guestrin, C. (2016). *XGBoost: A Scalable Tree Boosting System*. KDD.

### Framework

- [Flask Documentation](https://flask.palletsprojects.com/)
- [PyTorch Documentation](https://pytorch.org/docs/)
- [XGBoost Documentation](https://xgboost.readthedocs.io/)
- [ONNX Runtime Documentation](https://onnxruntime.ai/)
- [SHAP Documentation](https://shap.readthedocs.io/)

---

<div align="center">
  Dibuat untuk Ujian Akhir Praktikum Machine Learning Semester 7
</div>
