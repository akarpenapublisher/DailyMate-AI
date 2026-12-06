# Panduan Setup Google Calendar — DailyMate AI

Dokumen ini menjelaskan cara mengaktifkan sinkronisasi Google Calendar di
DailyMate AI. Tidak ada API key, client secret, atau token yang perlu
ditebak atau ditulis di dalam kode — semua kredensial dibuat oleh pemilik
akun di konsol Google/Firebase.

## Cara kerja sinkronisasi

- Pengguna masuk lewat **Sign in with Google** (Firebase Auth) dengan
  scope `https://www.googleapis.com/auth/calendar.events`
  (dan `https://www.googleapis.com/auth/drive.file` untuk lampiran Drive).
- Token akses Google disimpan **hanya di memori browser** selama sesi
  berjalan — tidak pernah disimpan di `localStorage` atau di server.
- Selama token ada, setiap aksi agenda di aplikasi otomatis diteruskan
  ke Google Calendar:
  - **Buat agenda** → `POST` event ke kalender utama (`calendars/primary`).
  - **Ubah agenda** → `PATCH` event yang sama (berdasarkan
    `googleCalendarEventId`).
  - **Batalkan agenda** → `DELETE` event dari Google Calendar.
  - **Hapus agenda** → `DELETE` event dari Google Calendar.
  - **Tombol "Sinkron Google Calendar"** di halaman Kalender → mengimpor
    event dari Google Calendar yang belum ada di DailyMate, dan mengirim
    semua agenda lokal yang belum punya `googleCalendarEventId`.
- Agenda yang dibuat **tanpa masuk Google** tetap tersimpan — di
  Firestore bila sudah masuk akun, atau di `localStorage` perangkat bila
  belum — dan akan dikirim ke Google Calendar saat pengguna menekan
  tombol Sinkron setelah masuk.
- Endpoint server `/api/v1/calendar/*` (GET/POST/PATCH/DELETE, header
  `X-Google-Access-Token`) tersedia sebagai proxy bila server Express
  berjalan. Di deployment Vercel saat ini aplikasi berjalan sebagai
  situs statis, jadi klien memanggil Google Calendar API langsung dari
  browser (`src/services/googleCalendarService.ts`).

## Yang sudah tersedia

- Firebase sudah diprovisioning untuk aplikasi ini (lihat
  `firebase-applet-config.json`): project `excellent-torus-gxctm`,
  OAuth Client ID sudah ada, dan kode sudah meminta scope Calendar
  saat Sign in with Google.
- Kode, UI (kartu status di halaman Kalender & Pengaturan), dan endpoint
  server sudah dibuat. Yang tersisa hanya langkah konfigurasi konsol
  di bawah ini.

## Langkah setup (dilakukan pemilik akun Google)

### 1. Aktifkan Google Calendar API

1. Buka [Google Cloud Console](https://console.cloud.google.com/)
   dan pilih proyek Firebase **`excellent-torus-gxctm`**.
2. Menu **APIs & Services > Library**, cari **Google Calendar API**,
   lalu klik **Enable**.

### 2. Tambahkan Authorized Domain di Firebase

1. Buka [Firebase Console](https://console.firebase.google.com/),
   proyek **`excellent-torus-gxctm`**.
2. **Authentication > Settings > Authorized domains** → **Add domain**:
   `dailymate-ai.vercel.app`
   (tanpa `https://`, tanpa garis miring di akhir).

### 3. Periksa OAuth Client (sudah dibuat oleh AI Studio)

1. Di Google Cloud Console, proyek yang sama:
   **APIs & Services > Credentials > OAuth 2.0 Client IDs**.
2. Buka OAuth client yang dipakai aplikasi (Client ID-nya sama dengan
   yang ada di `firebase-applet-config.json`).
3. Pastikan isinya:
   - **Authorized JavaScript origins**:
     `https://dailymate-ai.vercel.app`
   - **Authorized redirect URIs**:
     `https://dailymate-ai.vercel.app/__/auth/handler`
4. Jika ada origin/URI yang belum ada, tambahkan lalu **Save**.
   (Tidak perlu membuat Client ID atau Client Secret baru, dan jangan
   menuliskan secret apa pun ke dalam kode atau ke Vercel.)

### 4. Environment variables di Vercel (opsional, untuk fitur AI)

Di Vercel (**dailymate-ai > Settings > Environment Variables**):

| Variabel | Wajib? | Keterangan |
| --- | --- | --- |
| `GEMINI_API_KEY` | Ya, untuk fitur AI | Kunci Gemini dari Google AI Studio |
| `VITE_GOOGLE_MAPS_API_KEY` | Opsional | Kunci Google Maps Platform |
| `APP_URL` | Dianjurkan | `https://dailymate-ai.vercel.app` |

Google Calendar **tidak** memerlukan environment variable tambahan.

## Cara memakai setelah setup

1. Buka https://dailymate-ai.vercel.app
2. Klik **Masuk dengan Google** dan izinkan akses Calendar saat diminta.
3. Kartu **Google Calendar** di halaman Kalender dan Pengaturan akan
   menampilkan **Terhubung**.
4. Buat agenda baru — agenda langsung muncul di Google Calendar.
5. Untuk mengimpor event lama dari Google Calendar, tekan
   **Sinkron Google Calendar** di halaman Kalender.

## Pemecahan masalah

- **Popup login Google diblokir / error `auth/unauthorized-domain`** →
  ulangi langkah 2 (Authorized domain) dan pastikan domain ditulis
  persis `dailymate-ai.vercel.app`.
- **Error `redirect_uri_mismatch`** → ulangi langkah 3, pastikan
  redirect URI persis
  `https://dailymate-ai.vercel.app/__/auth/handler`.
- **Agenda tidak terkirim (notifikasi merah "gagal dikirim ke Google
  Calendar")** → agenda tetap tersimpan di DailyMate. Coba tekan
  **Sinkron Google Calendar**; bila masih gagal, keluar lalu masuk
  lagi dengan Google untuk memperbarui token.
- **Event Google Calendar tidak muncul di DailyMate** → tekan
  **Sinkron Google Calendar** di halaman Kalender (impor membaca
  event 7 hari ke belakang sampai ke depan).
