# Timbang — Prediksi Risiko Gagal Bayar Pinjaman SBA

Proyek Ujian Akhir Praktikum Machine Learning (Kelas D, tema Ekonomi). Aplikasi web untuk memperkirakan probabilitas gagal bayar pinjaman usaha kecil SBA, dilengkapi penjelasan faktor risiko, perbandingan lima model, simulasi, dan prediksi massal lewat CSV.

> **Catatan:** Ini alat bantu analisis berdasarkan data historis pinjaman yang sudah disetujui, **bukan** keputusan kredit final maupun nasihat keuangan.

## 1. Deskripsi Proyek

- **Masalah:** memprediksi `CHGOFF` (gagal bayar) vs `P I F` (lunas) pada pinjaman U.S. Small Business Administration (SBA).
- **Mengapa PR-AUC:** sekitar 82% pinjaman lunas, sehingga menebak "lunas" terus sudah memberi akurasi 82%. Evaluasi memakai PR-AUC, F1, ROC-AUC, dan confusion matrix; bobot kelas + tuning ambang pada data validasi.
- **Dataset:** [Should This Loan be Approved or Denied?](https://www.kaggle.com/datasets/mirbektoktogaraev/should-this-loan-be-approved-or-denied) (M. Toktogaraev, Kaggle), berdasarkan Li, Mickel & Taylor (2018), *Journal of Statistics Education*. 899.164 baris, 27 kolom (1987–2014). Setelah pembersihan dan batas `DisbursementDate <= 2010`: **875.058 baris, 18 kolom, 17,8% gagal bayar**.
- **Anti data leakage:** kolom hasil pasca-gagal (`ChgOffDate`, `ChgOffPrinGr`) serta kolom yang baru diketahui setelah pencairan (`DisbursementDate/Gross`, `BalanceGross`) dibuang. Split stratified 70/15/15; scaler dan vocabulary kategorikal di-fit hanya pada data latih.

## 2. Instalasi & Menjalankan

Prasyarat: Python 3.10–3.12 dan [PDM](https://pdm-project.org/).

```bash
pdm install
pdm run flask --app app.app run     # http://127.0.0.1:5000
# atau mode produksi
pdm run start                       # gunicorn app.app:app --bind 0.0.0.0:8000
```

**Mengunduh dataset:** unduh `SBAnational.csv` dari tautan Kaggle di atas (perlu akun Kaggle & menerima aturan dataset), lalu letakkan di root folder `UAP/` sejajar dengan `sba_loan_risk.ipynb`. File CSV tidak di-commit ke GitHub (`SBAnational.csv` ada di `.gitignore`).

Artefak yang dibutuhkan web sudah disertakan di `models/`: `fnn.onnx`, `preprocessor.joblib`, `meta.json`, `metrics.json`, `calibration.json`, `calibrator.joblib`. Untuk melatih ulang dari awal, jalankan seluruh sel `sba_loan_risk.ipynb` (Restart & Run All) dengan `SBAnational.csv` tersedia.

```text
UAP/
├── app/                    # Flask web app (API + UI + grafik statis laporan)
├── src/preprocessing.py    # satu fungsi build_features() untuk training & web
├── sba_loan_risk.ipynb     # EDA, preprocessing, 5 model, SHAP, kalibrasi, ekspor ONNX
├── models/                 # artefak model & metrik
├── app/static/img/         # kurva ROC/PR perbandingan model (untuk halaman Model)
├── reports/figures/        # grafik evaluasi lengkap (di-ignore git)
├── SBAnational.csv         # dataset mentah (di-ignore git)
├── pyproject.toml, pdm.lock, requirements.txt
└── README.md
```

## 3. Model & Analisis Performa

| Model | Arsitektur / Konfigurasi | Catatan |
|---|---|---|
| **FNN + Entity Embedding** | Dense 256–128–64, BatchNorm, ReLU, Dropout 0.3, AdamW, class weight `n_neg/n_pos`, early stopping PR-AUC (60 epoch) | Diekspor ke `fnn.onnx` dengan sigmoid; probabilitas dikalibrasi Isotonic (`thr_cal = 0,39`, Brier turun `0,0783 → 0,0569`) |
| **TabNet** | `cat_idxs`/`cat_dims`/`cat_emb_dim` terdaftar, `n_d=n_a=16`, `n_steps=3`, `weights=1`, early stopping PR-AUC | Deep learning tabular dengan sequential attention |
| **XGBoost** | `n_estimators=2000`, `max_depth=8`, `scale_pos_weight`, `eval_metric='aucpr'`, early stopping | Pembanding berbasis pohon; PR-AUC validasi tertinggi |
| **Random Forest** | 100 pohon, `max_depth=14`, `min_samples_leaf=50`, `balanced_subsample` | Pembanding berbasis pohon |
| **FNN E4 (ablasi)** | FNN tanpa `Term` dan `RealEstate` | Menguji ketergantungan pada `Term` |

**Temuan utama:**
- `Term` sangat berpengaruh: tingkat gagal bayar `Term % 12 == 0` hanya **2,5%** vs **58,6%** untuk bukan kelipatan 12. Mencabut `Term` dan `RealEstate` menurunkan PR-AUC uji FNN dari **0,852 menjadi 0,494** (E4). Pola ini mengindikasikan `Term` berkaitan erat dengan penentuan `MIS_Status`, sehingga interpretasi hasil harus berhati-hati dan tidak dianggap sebab-akibat.
- FNN, TabNet, XGBoost, dan Random Forest berkinerja mirip (PR-AUC uji 0,844–0,854). Model pohon tidak mengungguli deep learning secara signifikan pada data tabular ini.
- **Konsistensi deployment:** XGBoost menang pada PR-AUC validasi (0,898), tetapi aplikasi men-deploy **FNN-ONNX** karena paketnya jauh lebih ringan (tanpa `torch`/`xgboost` di server), inference cepat via ONNX Runtime, satu pipeline `build_features()` dengan web, serta kalibrasi dan penjelasan per prediksi sudah tersedia. Selisih PR-AUC uji FNN terhadap XGBoost hanya 0,007.

## 4. Hasil Perbandingan

Data uji (15% dari 875.058 baris, stratified), ambang dipilih dari F1 pada data validasi:

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | PR-AUC | Ambang | PR-AUC validasi |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| FNN + Embedding | 0,9238 | 0,8018 | 0,7598 | 0,7802 | 0,9532 | **0,8519** | 0,75 | 0,8532 |
| TabNet | 0,9203 | 0,7805 | 0,7688 | 0,7746 | 0,9533 | 0,8440 | 0,71 | 0,8450 |
| XGBoost ★ | 0,9265 | 0,7958 | 0,7897 | **0,7928** | **0,9615** | 0,8445 | 0,64 | **0,8978** |
| Random Forest | 0,9248 | 0,7929 | 0,7817 | 0,7873 | 0,9580 | 0,8541 | 0,69 | 0,8547 |
| FNN E4 (tanpa `Term`,`RealEstate`) | 0,7904 | 0,4339 | 0,5811 | 0,4968 | 0,7999 | 0,4938 | 0,59 | — |

★ = terbaik menurut PR-AUC validasi. Baselines: menebak "lunas" terus = akurasi 0,822.

**Kurva perbandingan (kelima model):**

![Kurva Precision-Recall](app/static/img/model_comparison_pr.png)

![Kurva ROC](app/static/img/model_comparison_roc.png)

Grafik tambahan (loss/PR-AUC training, confusion matrix tiap model, SHAP FNN/XGBoost/Random Forest) ada di `reports/figures/` dan dihasilkan ulang oleh notebook. Tabel metrik dan confusion matrix interaktif tersedia di halaman `/model`.

## 5. Live Demo

- Live demo: *akan diisi setelah deployment* (Render / platform serupa; start command `gunicorn app.app:app --workers 1 --bind 0.0.0.0:$PORT`).
- Untuk mencoba secara lokal: `pdm run flask --app app.app run` lalu buka `http://127.0.0.1:5000`.

## 6. Referensi

- Li, M., Mickel, A., & Taylor, S. (2018). "Should This Loan be Approved or Denied?": A Large Dataset with Class Assignment Guidelines. *Journal of Statistics Education*, 26(1), 55–66.
- Arik, S. O., & Pfister, T. (2021). TabNet: Attentive Interpretable Tabular Learning. *AAAI*.
- Dataset: https://www.kaggle.com/datasets/mirbektoktogaraev/should-this-loan-be-approved-or-denied
