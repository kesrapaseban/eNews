# Panduan Build Real APK Android & IPA iPhone (MetroBerita)

Proyek ini sudah dikonfigurasi penuh menggunakan **Capacitor Native (`android/` & `ios/`)** serta **PWA** sehingga bisa langsung dikompilasi menjadi file `.apk` (Android) dan `.ipa` (iPhone).

## 1. Cara Tercepat (Otomatis via GitHub Actions — Tanpa Perlu Android Studio / Mac)
1. Push repositori proyek ini ke GitHub.
2. Buka tab **Actions** -> pilih workflow **Build Android APK & iPhone IPA**.
3. Klik **Run workflow**, pastikan `api_base_url` mengarah ke URL server HTTPS aplikasi Anda.
4. Setelah selesai (~3–5 menit), unduh langsung hasil build dari bagian **Artifacts**:
   - **`MetroBerita-Android-APK`** (`app-debug.apk` siap langsung instal di Android, & `app-release-unsigned.apk`).
   - **`MetroBerita-iPhone-IPA`** (`MetroBerita-iPhone-unsigned.ipa` siap instal via AltStore / Sideloadly atau ditandatangani dengan Apple Developer account).

## 2. Build Android `.apk` Secara Lokal (Windows / macOS / Linux)
Prasyarat: **Node.js 22+**, **JDK 21**, dan **Android Studio / Android SDK**.

```bash
npm install
# Atur URL server backend jika berbeda dari default
export VITE_API_BASE_URL="https://ais-pre-utkyeumy5vyqu2hbkdaxfl-860487714633.asia-southeast1.run.app"

# Build & hasilkan APK Debug siap instal
npm run apk:debug
```
Lokasi file `.apk`:
`android/app/build/outputs/apk/debug/app-debug.apk`

Untuk membuka di Android Studio (menandatangani APK/AAB Play Store):
```bash
npm run mobile:android
```

## 3. Build iPhone `.ipa` Secara Lokal (macOS + Xcode)
Prasyarat: **macOS**, **Xcode 15+**, dan **CocoaPods** (`sudo gem install cocoapods`).

```bash
npm install
export VITE_API_BASE_URL="https://ais-pre-utkyeumy5vyqu2hbkdaxfl-860487714633.asia-southeast1.run.app"
npm run mobile:ios
```
Di dalam **Xcode**:
1. Pilih target **App** -> tab **Signing & Capabilities** -> pilih **Team** (Apple ID / Apple Developer).
2. Pilih menu **Product -> Archive** -> klik **Distribute App** untuk mengekspor file `.ipa` bertanda tangan resmi (Ad-Hoc / TestFlight / App Store).

## 4. Instal Instan Sekarang (Tanpa Build)
Aplikasi web ini juga sudah mendukung **PWA (Progressive Web App)**:
- **Android (Chrome)**: Buka URL aplikasi -> tekan tombol **Instal** di header berita atau pilih **Tambahkan ke layar utama**.
- **iPhone (Safari)**: Buka URL aplikasi di Safari -> tekan tombol **Bagikan (Share)** -> pilih **Tambah ke Layar Utama (Add to Home Screen)**.
