# Prediksi Risiko Gagal Bayar Pinjaman Usaha Kecil (SBA Loan)

Proyek Ujian Akhir Praktikum Machine Learning — Kelas D (Tema: Economy).

Aplikasi web untuk memperkirakan probabilitas gagal bayar pinjaman usaha kecil berbasis dataset U.S. Small Business Administration (SBA), menggunakan dua model deep learning tabular (**Feedforward Neural Network** dan **TabNet**) serta penjelasan faktor risiko.

> **Catatan:** Aplikasi ini untuk pembelajaran, bukan keputusan kredit sungguhan.

## 1. Deskripsi Proyek

- **Masalah:** menilai risiko gagal bayar (`CHGOFF`) vs lunas (`P I F`) pada pengajuan pinjaman SBA.
- **Dataset:** [Should This Loan be Approved or Denied?](https://www.kaggle.com/datasets/mirbektoktogaraev/should-this-loan-be-approved-or-denied) (M. Toktogaraev, Kaggle) berdasarkan Li, Mickel & Taylor (2018), *Journal of Statistics Education*. 899.164 baris, 27 kolom (1987–2014).
- **Pendekatan:** preprocessing ketat anti data-leakage, training FNN + TabNet, evaluasi (PR-AUC/F1/ROC-AUC/confusion matrix), explainability (SHAP/perturbation), deployment Flask + ONNX.

## 2. Struktur Repository

```text
UAP/
├── app/                    # Flask web app (API + UI)
│   ├── app.py
│   ├── inference.py
│   ├── explain.py
│   ├── templates/
│   └── static/
├── src/
│   └── preprocessing.py    # pipeline preprocessing bersama (train & web)
├── sba_loan_risk.ipynb     # EDA, preprocessing, FNN, TabNet, evaluasi, SHAP, ekspor ONNX
├── models/                 # artefak model (preprocessor.joblib, *.onnx, metrics.json)
├── reports/figures/        # grafik evaluasi
├── data/                   # (opsional) data lokal, tidak di-commit
├── SBAnational.csv         # dataset (tidak disarankan di-commit ke repo publik)
├── pyproject.toml
├── requirements.txt
└── README.md
```

## 3. Instalasi & Menjalankan (Lokal)

Prasyarat: Python 3.10–3.12, PDM.

```bash
# 1. Install dependency (runtime web)
pdm install

# atau pakai pip
pip install -r requirements.txt

# 2. (Opsional, untuk training) install dependency training
pdm install -G train

# 3. Jalankan web app
pdm run flask --app app.app run
# buka http://127.0.0.1:5000
```

Catatan: endpoint prediksi membutuhkan artefak model di folder `models/` (`preprocessor.joblib`, `fnn.onnx`/`tabnet.onnx`, `meta.json`, `metrics.json`). Artefak ini dihasilkan oleh notebook.

## 4. Menjalankan Training / Notebook

1. Pastikan `SBAnational.csv` ada di folder `UAP/` (atau sesuaikan path di sel konfigurasi notebook).
2. Buka `sba_loan_risk.ipynb` (lokal/Colab/Kaggle). Untuk Colab, aktifkan GPU.
3. Jalankan berurutan: EDA → Preprocessing → Training FNN → Training TabNet → Eksperimen E1–E4 & Evaluasi → SHAP & Ekspor ONNX.
4. Output: `models/preprocessor.joblib`, `models/meta.json`, `models/fnn.onnx`, `models/tabnet.onnx` (jika tersedia), `models/metrics.json`, dan grafik di `reports/figures/`.

Fungsi preprocessing berada di `src/preprocessing.py` sehingga transformasi train dan web identik.

## 5. Deskripsi Model

### FNN (Feedforward Neural Network) + Entity Embedding
- Input numerik (dinormalisasi) + embedding untuk fitur kategorikal.
- Arsitektur: Dense 256–128–64, BatchNorm, ReLU, Dropout 0.3, output sigmoid.
- Loss: Binary Cross Entropy (dengan class weight), optimizer AdamW, early stopping berbasis PR-AUC validasi.

### TabNet
- Model deep learning tabular dengan sequential attention (Arik & Pfister, 2021) via `pytorch-tabnet`.
- Konfigurasi awal: `n_d=n_a=16`, `n_steps=3`, `gamma=1.3`.

### Pra-pemrosesan & anti-leakage
- Kolom bocoran (mis. `ChgOffDate`, `ChgOffPrinGr`, `DisbursementDate/Gross`, `BalanceGross`) dibuang.
- Filter `DisbursementDate <= 2010` sebelum drop kolom tanggal.
- Fitur turunan: `Sector`, `IsFranchise`, `SBA_Portion`, `RealEstate (Term>=240)`, `SameState`.
- Split stratified 70/15/15, scaler/encoder fit hanya pada train.

## 6. Hasil & Analisis

Jalankan notebook untuk mengisi metrik nyata. Template hasil:

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC |
|---|---:|---:|---:|---:|---:|---:|
| FNN | - | - | - | - | - | - |
| TabNet | - | - | - | - | - | - |

Artefak evaluasi (setelah training): `models/metrics.json`, confusion matrix / ROC / PR curve di `reports/figures/`, serta ringkasan SHAP.

## 7. Live Demo

- Link deploy (Render): *isi setelah deployment*
- Start command: `gunicorn app.app:app --workers 1 --bind 0.0.0.0:$PORT`

## 8. Referensi

- Li, M., Mickel, A., & Taylor, S. (2018). “Should This Loan be Approved or Denied?”: A Large Dataset with Class Assignment Guidelines. *Journal of Statistics Education*, 26(1), 55–66.
- Arik, S. O., & Pfister, T. (2021). TabNet: Attentive Interpretable Tabular Learning. *AAAI*.
- Dataset: https://www.kaggle.com/datasets/mirbektoktogaraev/should-this-loan-be-approved-or-denied
