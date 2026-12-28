# Tutorial Deploy Dashboard Timbang ke Azure for Students

Panduan ini menerangkan deployment aplikasi Flask **Timbang — Prediksi Risiko Gagal Bayar Pinjaman SBA** ke **Azure Container Apps** menggunakan subscription Azure for Students. Jalur ini memakai container berbasis Python 3.12 agar tetap sesuai dengan dependency proyek, dan build image dilakukan oleh Azure dari source lokal.

## Penting tentang Kredit dan Biaya

- Azure for Students menyediakan kredit **US$100 selama 12 bulan** untuk mahasiswa yang memenuhi syarat. Microsoft menyatakan pendaftaran Azure for Students tidak memerlukan kartu kredit. Periksa manfaat dan ketentuan terbaru di [Azure for Students](https://azure.microsoft.com/en-us/free/students/).
- Azure Container Apps Consumption memiliki free grant bulanan untuk pemakaian compute dan request tertentu, tetapi **tidak semua resource deployment gratis**. Perintah deploy di bawah dapat membuat Azure Container Registry dan Log Analytics workspace; resource tersebut dapat memakai kredit.
- Kredit terbatas. Pantau biaya dan saldo kredit sebelum dan sesudah deploy. Budget Azure hanya memberi peringatan, bukan menghentikan resource otomatis.
- Jika selesai demo, hapus resource group yang dibuat khusus untuk proyek ini. Jangan biarkan resource tidak terpakai berjalan.

## Daftar Isi

- [1. Arsitektur Deployment](#1-arsitektur-deployment)
- [2. Prasyarat](#2-prasyarat)
- [3. Periksa Subscription Azure for Students](#3-periksa-subscription-azure-for-students)
- [4. Install Azure CLI dan Login](#4-install-azure-cli-dan-login)
- [5. Siapkan Dockerfile](#5-siapkan-dockerfile)
- [6. Siapkan Konfigurasi dan Resource Azure](#6-siapkan-konfigurasi-dan-resource-azure)
- [7. Deploy ke Azure Container Apps](#7-deploy-ke-azure-container-apps)
- [8. Verifikasi Aplikasi](#8-verifikasi-aplikasi)
- [9. Melihat Log dan Memperbarui Aplikasi](#9-melihat-log-dan-memperbarui-aplikasi)
- [10. Pantau Biaya dan Hapus Resource](#10-pantau-biaya-dan-hapus-resource)
- [11. Troubleshooting](#11-troubleshooting)
- [Referensi Resmi](#referensi-resmi)

## 1. Arsitektur Deployment

Alur deployment yang digunakan:

1. Azure CLI mengirim source code proyek dari komputer Anda.
2. Azure membangun Docker image berdasarkan `Dockerfile`.
3. Image disimpan di Azure Container Registry.
4. Azure Container Apps menjalankan image dan memberikan URL HTTPS publik.
5. Container menjalankan Flask menggunakan Gunicorn.

Dataset mentah `SBAnational.csv` tidak diperlukan oleh aplikasi web. Container hanya membutuhkan folder `app/`, `src/`, `models/`, dan file dependency runtime.

## 2. Prasyarat

Siapkan:

- Subscription **Azure for Students** yang aktif.
- Azure CLI di Windows.
- Source proyek yang tersedia secara lokal, misalnya di `D:\Praktikum Semester 7\UAP`.
- Artefak inferensi di folder `models/`, termasuk `fnn.onnx`, `fnn.onnx.data` jika digunakan, `preprocessor.joblib`, `meta.json`, dan `metrics.json`.
- Akses internet untuk login dan upload source ke Azure.

Docker Desktop tidak diperlukan untuk langkah build di panduan ini; Azure membangun source yang dikirim oleh Azure CLI.

## 3. Periksa Subscription Azure for Students

1. Buka [https://portal.azure.com](https://portal.azure.com) dan login dengan akun Microsoft yang sudah diverifikasi sebagai mahasiswa.
2. Pada kotak pencarian di bagian atas portal, ketik **Subscriptions**.
3. Buka halaman **Subscriptions**.
4. Pastikan subscription berstatus **Active** dan tipe/nama subscription adalah Azure for Students.
5. Catat nama subscription. Anda akan memilih subscription yang sama melalui Azure CLI.

Jika subscription belum muncul, selesaikan aktivasi manfaat Azure for Students terlebih dahulu. Pastikan Anda tidak memilih subscription lain yang menggunakan metode pembayaran berbeda.

## 4. Install Azure CLI dan Login

### 4.1 Install Azure CLI di Windows

1. Buka halaman resmi [Install Azure CLI for Windows](https://learn.microsoft.com/cli/azure/install-azure-cli-windows).
2. Unduh installer MSI 64-bit yang disediakan Microsoft.
3. Jalankan file MSI dan ikuti wizard instalasi sampai selesai.
4. Tutup semua jendela PowerShell, lalu buka PowerShell baru.
5. Periksa instalasi:

   ```powershell
   az version
   ```

Jika PowerShell menampilkan versi Azure CLI, instalasi berhasil.

### 4.2 Login dan Pilih Subscription

Di PowerShell, jalankan:

```powershell
az login
```

Browser akan terbuka. Login menggunakan akun mahasiswa yang memiliki subscription Azure for Students. Jika browser tidak terbuka, gunakan device code:

```powershell
az login --use-device-code
```

Lihat daftar subscription:

```powershell
az account list --output table
```

Pilih subscription Azure for Students menggunakan nama atau ID persis seperti yang ditampilkan:

```powershell
az account set --subscription "Azure for Students"
```

Jika nama subscription berbeda, ganti nilainya. Verifikasi subscription aktif:

```powershell
az account show --query "{name:name,id:id,state:state}" --output table
```

Pastikan hasil menunjukkan subscription mahasiswa yang benar dan state `Enabled`.

## 5. Siapkan Dockerfile

### 5.1 Buka Folder Proyek

Di PowerShell:

```powershell
Set-Location "D:\Praktikum Semester 7\UAP"
Get-ChildItem
```

Pastikan folder saat ini berisi `app/`, `src/`, `models/`, dan `requirements.txt`. Jika proyek berada di folder lain, ubah path pada `Set-Location`.

### 5.2 Periksa File `Dockerfile`

File `Dockerfile` sudah disiapkan di root folder proyek. Di VS Code, buka file tersebut dari panel **Explorer** dan pastikan isinya sesuai konfigurasi berikut. Jika file belum terlihat, pastikan folder yang dibuka adalah root proyek UAP.

```dockerfile
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8000

WORKDIR /app

COPY requirements.txt .
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir -r requirements.txt

COPY app ./app
COPY src ./src
COPY models ./models

EXPOSE 8000

CMD ["sh", "-c", "exec gunicorn app.app:app --bind 0.0.0.0:${PORT:-8000} --workers 1 --threads 2 --timeout 120"]
```

Dockerfile ini menggunakan Python 3.12 dan hanya menyalin file runtime yang diperlukan aplikasi. Port internal container adalah `8000`.

### 5.3 Periksa File `.dockerignore`

File `.dockerignore` juga sudah disiapkan di root folder proyek. File ini mencegah dataset, notebook, cache, dan file training yang tidak diperlukan ikut dikirim saat build. Periksa isinya di VS Code:

```text
.git/
.venv/
venv/
myenv/
__pycache__/
*.py[cod]
.pytest_cache/
.ipynb_checkpoints/
*.ipynb
SBAnational.csv
reports/
*.zip
*.pdf
dashboard design/
models/*.pt
models/*.pth
models/tabnet*.zip
```

Jangan tambahkan `models/`, `app/static/`, atau seluruh file `*.csv` ke `.dockerignore`: model dan aset frontend dibutuhkan oleh aplikasi, dan file CSV template berada di dalam `app/static/`.

### 5.4 Pastikan Artefak Model Ada

Kembali ke PowerShell proyek:

```powershell
Get-ChildItem .\models
```

Pastikan file model dan preprocessing yang digunakan web tersedia. Khususnya, jangan hapus `fnn.onnx.data` jika model ONNX membutuhkannya.

## 6. Siapkan Konfigurasi dan Resource Azure

### 6.1 Install/Perbarui Extension Container Apps

Di PowerShell yang sudah login ke Azure:

```powershell
az extension add --name containerapp --upgrade
```

### 6.2 Daftarkan Resource Provider

Jalankan:

```powershell
az provider register --namespace Microsoft.App
az provider register --namespace Microsoft.OperationalInsights
az provider register --namespace Microsoft.ContainerRegistry
```

Pendaftaran provider dapat memerlukan beberapa menit. Periksa status:

```powershell
az provider show --namespace Microsoft.App --query registrationState --output tsv
az provider show --namespace Microsoft.OperationalInsights --query registrationState --output tsv
az provider show --namespace Microsoft.ContainerRegistry --query registrationState --output tsv
```

Jalankan langkah berikutnya setelah provider yang diperlukan berstatus `Registered`.

### 6.3 Tentukan Nama Resource

Jalankan variabel berikut di PowerShell:

```powershell
$RESOURCE_GROUP = "rg-timbang-demo"
$LOCATION = "southeastasia"
$ENVIRONMENT = "env-timbang-demo"
$APP_NAME = "timbang-sba-demo"
```

Nama aplikasi gunakan huruf kecil, angka, dan tanda hubung. Jika Azure menyatakan nama atau region tidak tersedia, pilih nama lain atau region Container Apps lain yang diizinkan untuk subscription.

### 6.4 Buat Resource Group Khusus Proyek

```powershell
az group create --name $RESOURCE_GROUP --location $LOCATION
```

Gunakan resource group terpisah untuk tutorial ini. Dengan begitu, setelah demo Anda dapat menghapus semua resource deployment dengan satu perintah tanpa menghapus resource lain.

## 7. Deploy ke Azure Container Apps

Pastikan PowerShell masih berada di root proyek yang berisi `Dockerfile` dan `.dockerignore`:

```powershell
Get-Location
Test-Path .\Dockerfile
Test-Path .\.dockerignore
```

Kedua perintah `Test-Path` harus menghasilkan `True`.

Mulai build dan deploy:

```powershell
az containerapp up `
  --name $APP_NAME `
  --resource-group $RESOURCE_GROUP `
  --location $LOCATION `
  --environment $ENVIRONMENT `
  --source .
```

Perintah ini dapat membuat Container Apps environment, Log Analytics workspace, container registry, membangun image dari Dockerfile, lalu membuat aplikasi. Build pertama dapat memerlukan beberapa menit.

Source yang dikirim ke Azure dibatasi ukurannya. `.dockerignore` membantu mengecualikan dataset dan file training yang tidak diperlukan.

### 7.1 Aktifkan Ingress Publik

Setelah deployment berhasil, pastikan aplikasi menerima trafik publik dan target port sesuai Dockerfile:

```powershell
az containerapp ingress enable `
  --name $APP_NAME `
  --resource-group $RESOURCE_GROUP `
  --type external `
  --target-port 8000 `
  --transport auto
```

### 7.2 Atur Scale-to-Zero untuk Demo

Untuk demo dengan trafik ringan, minimum replica dapat diset ke nol sehingga aplikasi dapat berhenti saat tidak ada trafik:

```powershell
az containerapp update `
  --name $APP_NAME `
  --resource-group $RESOURCE_GROUP `
  --min-replicas 0 `
  --max-replicas 1
```

Permintaan pertama setelah aplikasi scale ke nol mungkin membutuhkan waktu untuk menyalakan container. Scale-to-zero mengurangi pemakaian compute saat idle, tetapi resource pendukung lain seperti registry dan log tetap dapat memiliki biaya.

## 8. Verifikasi Aplikasi

Ambil URL publik:

```powershell
$FQDN = az containerapp show `
  --name $APP_NAME `
  --resource-group $RESOURCE_GROUP `
  --query properties.configuration.ingress.fqdn `
  --output tsv

$URL = "https://$FQDN"
$URL
```

Buka nilai URL yang tercetak di browser, lalu uji:

```text
https://URL-APLIKASI/
https://URL-APLIKASI/health
https://URL-APLIKASI/model
https://URL-APLIKASI/api/meta
```

Ganti `URL-APLIKASI` dengan hostname hasil perintah sebelumnya. Uji juga satu prediksi dari dashboard. Endpoint `/health` seharusnya melaporkan `ok: true` dan model yang berhasil dimuat.

## 9. Melihat Log dan Memperbarui Aplikasi

### 9.1 Lihat Log

Untuk melihat log saat aplikasi berjalan:

```powershell
az containerapp logs show `
  --name $APP_NAME `
  --resource-group $RESOURCE_GROUP `
  --follow
```

Tekan `Ctrl+C` untuk berhenti mengikuti log.

### 9.2 Deploy Ulang Setelah Mengubah Kode

Setelah memperbarui file proyek, jalankan kembali perintah deployment dari root proyek:

```powershell
az containerapp up `
  --name $APP_NAME `
  --resource-group $RESOURCE_GROUP `
  --location $LOCATION `
  --environment $ENVIRONMENT `
  --source .
```

Azure akan membangun image baru dari source saat ini dan memperbarui Container App.

## 10. Pantau Biaya dan Hapus Resource

### 10.1 Pantau Kredit dan Biaya

Di portal Azure:

1. Buka [https://portal.azure.com](https://portal.azure.com).
2. Cari **Cost Management + Billing** pada kotak pencarian.
3. Pilih subscription **Azure for Students**.
4. Buka **Cost analysis** untuk melihat pemakaian.
5. Buka **Budgets** untuk membuat notifikasi saat pemakaian mencapai ambang yang Anda pilih.

Budget mengirim notifikasi, tetapi tidak menghentikan resource. Periksa juga saldo kredit Azure for Students. Free grant Container Apps tidak otomatis menjadikan seluruh deployment gratis karena container registry, log, dan komponen lain dapat memakai kredit.

### 10.2 Hapus Resource Setelah Demo

Jika tidak lagi menggunakan aplikasi, hapus resource group khusus yang dibuat pada tutorial ini:

```powershell
az group delete --name $RESOURCE_GROUP --yes --no-wait
```

> **Peringatan:** Perintah ini menghapus semua resource di dalam resource group tersebut, termasuk Container App, environment, registry, dan workspace yang dibuat untuk tutorial. Pastikan `$RESOURCE_GROUP` benar-benar resource group proyek ini dan tidak berisi resource lain yang ingin dipertahankan.

Periksa status penghapusan:

```powershell
az group exists --name $RESOURCE_GROUP
```

Hasil `false` berarti resource group sudah tidak ada.

## 11. Troubleshooting

### 11.1 Subscription Tidak Ditemukan atau Salah

Lihat subscription:

```powershell
az account list --output table
```

Pilih kembali subscription Azure for Students dengan nama atau ID yang tepat:

```powershell
az account set --subscription "NAMA-ATAU-ID-SUBSCRIPTION"
az account show --output table
```

### 11.2 `az: command not found` atau `az` Tidak Dikenali

Azure CLI belum terpasang atau PowerShell lama belum membaca PATH baru. Install Azure CLI dari halaman resmi, tutup PowerShell, buka terminal baru, lalu jalankan:

```powershell
az version
```

### 11.3 Provider Belum Terdaftar

Ulangi perintah register di bagian [Daftarkan Resource Provider](#62-daftarkan-resource-provider), tunggu beberapa menit, lalu periksa statusnya kembali.

### 11.4 Build Gagal Menemukan File

Pastikan terminal berada di folder proyek:

```powershell
Get-Location
Get-ChildItem
```

Folder tersebut harus berisi `Dockerfile`, `requirements.txt`, `app/`, `src/`, dan `models/`. Periksa juga pola pada `.dockerignore` agar tidak mengecualikan folder penting.

### 11.5 Container Berhasil Dibuat tetapi URL Tidak Terbuka

Periksa status, ingress, dan port:

```powershell
az containerapp show `
  --name $APP_NAME `
  --resource-group $RESOURCE_GROUP `
  --query "{provisioningState:properties.provisioningState, ingress:properties.configuration.ingress}" `
  --output json
```

Pastikan ingress external aktif dan target port `8000`. Periksa log dengan perintah di bagian [Lihat Log](#91-lihat-log).

### 11.6 Error Memuat Model

Periksa bahwa `models/` tidak dikecualikan dari build dan artefak tersedia di komputer sebelum menjalankan `az containerapp up`:

```powershell
Get-ChildItem .\models
```

Model inferensi membutuhkan file ONNX, preprocessor, dan metadata. Sertakan `fnn.onnx.data` jika ada dan dibutuhkan oleh model.

### 11.7 Error Quota, Region, atau Provider

Quota Azure berbeda berdasarkan subscription dan region. Jika resource tidak dapat dibuat:

1. Buka portal Azure dan pastikan subscription masih aktif.
2. Periksa pesan lengkap Azure CLI.
3. Pastikan provider sudah terdaftar.
4. Coba region Container Apps lain yang tersedia dan diizinkan pada subscription.
5. Jangan membuat resource di subscription berbayar lain hanya untuk menghindari error tersebut.

## Referensi Resmi

- [Azure for Students](https://azure.microsoft.com/en-us/free/students/)
- [Azure Container Apps — Build and deploy from local source](https://learn.microsoft.com/azure/container-apps/quickstart-code-to-cloud)
- [Azure Container Apps — CLI quickstart](https://learn.microsoft.com/azure/container-apps/get-started)
- [Azure Container Apps pricing](https://azure.microsoft.com/en-us/pricing/details/container-apps/)
- [Azure Container Apps billing](https://learn.microsoft.com/azure/container-apps/billing)
- [Install Azure CLI on Windows](https://learn.microsoft.com/cli/azure/install-azure-cli-windows)
- [Create and manage Cost Management budgets](https://learn.microsoft.com/azure/cost-management-billing/costs/tutorial-acm-create-budgets)
