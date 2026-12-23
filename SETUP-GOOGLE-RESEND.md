# Pemasangan Google Sheets per lembaga dan email Resend

## A. Database
Supabase > SQL Editor: jalankan `supabase/google-sheets.sql`.

## B. Google Cloud
1. Buat proyek, aktifkan **Google Sheets API**.
2. OAuth consent screen: tipe External; nama SmartTahfidz; homepage `https://smart-tahfidz.web.id`; privasi `https://smart-tahfidz.web.id/privasi.html`; domain `smart-tahfidz.web.id` (verifikasi di Search Console).
3. Scope: hanya `https://www.googleapis.com/auth/drive.file`.
4. Credentials > OAuth client ID > Web application. Authorized redirect URI: `https://smart-tahfidz.web.id/api/sheets/callback`
5. Publish ke **In production**.

## C. Cloudflare
1. Tulis Client ID di `wrangler.toml` (`GOOGLE_CLIENT_ID`).
2. `npx wrangler secret put GOOGLE_CLIENT_SECRET`
3. `npx wrangler secret put GOOGLE_TOKEN_KEY` (teks acak panjang, mis. hasil `openssl rand -base64 32`. Jangan diganti; kalau diganti semua lembaga harus menghubungkan ulang.)
4. Isi email kontak di `client/public/privasi.html`, lalu `npm run deploy:cloudflare`.

## D. Matikan sinkron lama
Di proyek Apps Script lama: menu Triggers, hapus trigger `syncNewSetoran`. Script lama tidak memisahkan data antar lembaga.

## E. Resend untuk email Supabase
1. Resend > Domains > Add `smart-tahfidz.web.id`, pasang record DNS yang ditampilkan di Cloudflare DNS, tunggu **Verified**.
2. Resend > API Keys: buat key dengan izin *Sending access*.
3. Supabase > Authentication > SMTP Settings, aktifkan Custom SMTP:
   - Sender email: `no-reply@smart-tahfidz.web.id`
   - Sender name: `SmartTahfidz`
   - Host: `smtp.resend.com`, Port: `465`
   - Username: `resend`
   - Password: API key Resend
4. Authentication > URL Configuration: Site URL `https://smart-tahfidz.web.id`, Redirect URLs `https://smart-tahfidz.web.id/**`
5. Authentication > Email Templates > Invite user: subjek `Aktivasi akun SmartTahfidz`, isi dari `supabase/templates/invite.html`.
6. Matikan *click tracking* di domain Resend agar tautan undangan tidak diubah.

## F. Uji
1. Setujui satu pendaftaran uji, pastikan email masuk dan password bisa dibuat.
2. Menu Lembaga > Hubungkan Google > Izinkan > kembali > **Sinkron sekarang**.
3. Ulangi dengan lembaga kedua; pastikan datanya tidak tercampur.

## Catatan
- Sinkron hanya berjalan di Cloudflare Worker (bukan server Express lokal/Vercel).
- Tiap 5 menit diproses 5 lembaga; dengan 30 lembaga, tiap lembaga diperiksa sekitar 30 menit sekali.
- Tab `Ringkasan` dan `Kelompok ...` ditulis ulang saat data berubah. Catatan manual taruh di tab lain.
- Tombol Hubungkan dipakai lewat browser, bukan dari aplikasi Android.
