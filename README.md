# HafalanKu: Rekap Setoran & Ujian Hafalan (React + Node.js)
    npm run install:all
    npm run dev                   # web :5173, API :4000
    npm run build                 # build frontend

Peran: Super Admin (developer), Admin, dan Ustadz/ah. Setiap peran masuk dengan akun masing-masing.
Admin membuat akun Ustadz/ah dan mengatur aksesnya di menu "Pengguna & Akses". Data santri maupun akun Ustadz/ah dapat diimpor memakai template Excel (.xlsx); keduanya menampilkan pratinjau sebelum disimpan.
Data santri, setoran, ujian, akun, dan lembaga tersimpan di Supabase; data contoh pada `server/core.js` hanya menjadi fallback/demo. Apps Script mengambil setoran baru dan perubahan setoran secara berkala untuk Google Sheets.

## Menyimpan rekap setoran di Supabase dan Google Sheets
1. Di Supabase, buka SQL Editor dan jalankan `supabase/schema.sql`.
2. Matikan pendaftaran publik di pengaturan Supabase Auth. Di **Authentication > Users**, developer membuat akun email/password untuk dirinya dan setiap Admin, lalu pastikan email sudah dikonfirmasi. Setelah masing-masing user dibuat, daftarkan perannya di SQL Editor dengan mengganti email dan nama:

   ```sql
   insert into public.profiles (id, nama, email, role, aktif, institution_id)
   select u.id, 'Nama Developer', u.email, 'developer', true, i.id
   from auth.users u
   cross join public.institutions i
   where u.email = 'developer@example.com' and i.slug = 'lembaga-utama'
   on conflict (id) do update
     set nama = excluded.nama, email = excluded.email, role = excluded.role,
         aktif = true, institution_id = excluded.institution_id;
   ```

   Untuk akun Admin, jalankan query yang sama dengan nama admin dan ganti `'developer'` menjadi `'admin'`. Hanya akun yang diberi profil ini yang dapat masuk.
3. Buat Google Spreadsheet kosong dan proyek Apps Script, lalu tempel `apps-script/Code.gs`. Di **Project Settings > Script Properties**, isi:
   - `SPREADSHEET_ID`: ID spreadsheet.
   - `SUPABASE_URL`: URL project Supabase.
   - `SUPABASE_SERVICE_ROLE_KEY`: service-role key Supabase. Simpan hanya di Script Properties, dan batasi akses editor Apps Script kepada orang tepercaya.
4. Dari editor Apps Script, pilih fungsi `installFiveMinuteSyncTrigger` lalu klik **Run** dan berikan izin yang diminta. Fungsi ini mulai sinkronisasi dari waktu pemasangan dan membuat trigger tiap 5 menit. Tidak perlu deploy sebagai Web App.
5. Backend aplikasi menulis setoran ke Supabase. Apps Script menarik setoran baru dan perubahan setoran, membuat tab terpisah berdasarkan **Kelompok**, lalu menambah atau memperbarui baris pada sheet tersebut sebelum menandai `apps_script_synced_at`. Sheet `Ringkasan` merangkum jumlah dan waktu setoran terbaru tiap kelompok. Sinkronisasi idempoten; setoran lama sebelum trigger dipasang tidak ikut diimpor. Jalankan `supabase/schema.sql` setelah pembaruan agar kolom kelompok dan halaman akhir tersedia; setoran lama otomatis memakai halaman yang sudah tersimpan sebagai halaman akhir.
6. Untuk server lokal/Vercel, backend memerlukan `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY`. `APPS_SCRIPT_URL` dan `APPS_SCRIPT_TOKEN` tidak lagi dipakai.

## Login
- Developer dan Admin masuk memakai email/password Supabase. Developer membuat akun Admin di Supabase dan mendaftarkan profil role `admin` dengan query di atas.
- Admin membuat akun Ustadz/ah di **Pengguna & Akses** dengan nama lengkap, username unik, dan password (minimal 8 karakter). Username 3–40 karakter tanpa spasi; gunakan huruf, angka, titik, garis bawah, atau tanda hubung. Ustadz/ah login menggunakan username dan password tersebut.
- Akun Ustadz/ah yang belum aktif perlu dikonfirmasi kepada pihak pondok; admin dapat mengaktifkannya di **Pengguna & Akses**.
- Di **Dashboard**, Admin dapat memfilter ringkasan berdasarkan kelompok dan Ustadz/ah.
- **Santri & Import** menyediakan tambah santri manual, pemetaan pembimbing, serta import Excel: unduh template, isi **Nama Santri**, **Kelompok**, **Jenis Kelamin** (Laki-laki/Perempuan), dan **Nama Ustadz/ah**, lalu tinjau pratinjau. Daftar santri dapat difilter berdasarkan kelompok/Ustadz/ah dan dihapus sekaligus; santri yang memiliki riwayat setoran atau ujian tetap dipertahankan.
- **Pengguna & Akses** mendukung pemilihan dan penghapusan beberapa akun Ustadz/ah sekaligus. Santri tetap tersimpan dan dilepas dari pembimbing yang dihapus.
- Di **Lembaga > Pengaturan Lembaga**, nama peran pembimbing adalah `Ustadz/ah`; pilihan ini digunakan di seluruh tampilan lembaga.
- **Input Setoran** menyediakan pencarian santri melalui dropdown, rentang halaman mulai–sampai, riwayat berpaginasi, dan aksi edit/hapus setoran. Untuk Ziyadah, sistem menyarankan halaman lanjutan berdasarkan setoran terakhir; saran dapat diubah, dan setelah halaman 20 pengguna memilih juz berikutnya lalu mulai dari halaman 1.
- **Laporan Setoran** menyediakan pencarian santri berdasarkan nama, kelompok, atau Ustadz/ah, filter minggu/bulan/rentang tanggal, rekap hari hadir dan jumlah setoran, pengurutan santri, serta ekspor Excel berisi ringkasan dan rincian setoran. Hari hadir dihitung satu kali per tanggal jika ada setoran.
- Tombol di pojok halaman beralih antara mode terang/gelap dan mengingat pilihan pada browser.
- Impor akun tersedia di **Pengguna & Akses**: unduh template Excel, isi **Nama Lengkap**, **Username**, dan **Password**, lalu tinjau pratinjau sebelum disimpan. Password minimal 8 karakter. File template berisi password; simpan dan bagikan dengan aman.
- Impor menggunakan file Excel (`.xlsx`). Jalankan ulang `supabase/schema.sql` untuk menerapkan migrasi kolom `kelas` ke `kelompok` dan menambahkan halaman akhir setoran; data kelompok lama tetap dipertahankan, sedangkan jenis kelamin yang belum tercatat tetap kosong.
- Backend memeriksa token Supabase dan role profil di setiap endpoint.

File `.env` diabaikan Git.

## Chat internal dan Asisten Fitur
1. Di Supabase SQL Editor, jalankan `supabase/chat.sql`.
2. Buat API key Gemini di Google AI Studio, lalu simpan sebagai secret: `npx wrangler secret put GEMINI_API_KEY` (lokal: isi di `.env`; Vercel: Environment Variables). Jangan menaruhnya di kode atau variabel `VITE_*`.
3. Model default `gemini-3.5-flash-lite`; bisa diganti lewat variabel `GEMINI_MODEL`.
4. Deploy: `npm run deploy:cloudflare`.

## Pendaftaran dan aktivasi lembaga
- Jalankan `supabase/schema.sql` untuk membuat tabel lembaga/pendaftaran, mengisi `institution_id` pada data lama, dan menerapkan kebijakan pemisahan data.
- Isi `PUBLIC_APP_URL` dengan URL aplikasi yang benar-benar digunakan, misalnya `http://localhost:5173` untuk lokal atau URL Vercel untuk produksi. URL ini dipakai sebagai tujuan tautan aktivasi; jangan mengandalkan host dari permintaan pengguna.
- Di Supabase **Authentication > URL Configuration**, tambahkan URL aplikasi tersebut ke daftar redirect yang diizinkan. Di **Authentication > SMTP Settings**, konfigurasikan SMTP produksi agar email undangan/pembuatan password dapat dikirim dan tidak bergantung pada batas email uji Supabase.
- Calon lembaga mengirim formulir **Daftar Lembaga** dari halaman login. Superadmin meninjau permohonan di **Lembaga**, lalu dapat menyetujui (membuat lembaga dan mengirim undangan admin melalui Supabase Auth) atau menolak dengan alasan.
- Admin yang disetujui membuka tautan undangan dari email dan membuat password minimal 8 karakter. Setelah aktivasi berhasil, akun langsung masuk ke dashboard lembaganya. Gunakan template email undangan Supabase yang tetap menyertakan tautan konfirmasi (`{{ .ConfirmationURL }}`).
- Superadmin dapat melihat daftar lembaga dan mengubah nama dashboard serta logo. Admin lembaga hanya dapat mengubah pengaturan lembaganya sendiri.
- Setiap endpoint baca/tulis data lembaga membatasi kueri dengan `institution_id`; data ujian juga disimpan di Supabase, bukan state contoh bersama di memori. Uji batas pemisahan kueri dengan `npm --prefix server test`.

## Deploy ke Vercel
- Import repository ini sebagai satu Vercel project. `vercel.json` mendefinisikan service `client` (Vite) dan `server` (Express).
- `/api/*` diarahkan ke service `server`; semua path lainnya diarahkan ke `client`. Frontend memanggil API lewat path relatif `/api`, jadi keduanya memakai domain yang sama.
- Tambahkan `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, dan `PUBLIC_APP_URL` pada Project Settings > Environment Variables di Vercel. Jangan menaruh Supabase service-role key di variabel `VITE_*` atau frontend.
- Tidak ada binding antar-service: browser memanggil public route `/api/*`, sedangkan server hanya mengakses Supabase dan layanan Apps Script terkait.
- Untuk mencoba routing multi-service secara lokal, gunakan `vercel dev`.

## Deploy mandiri ke Cloudflare
- `wrangler.toml` mengarahkan Worker ke build Vite pada `client/dist` dan menjalankan backend API langsung dari `worker/api.js`.
- Backend Cloudflare berkomunikasi langsung dengan Supabase, sehingga Vercel tidak diperlukan.
- Pasang secret Supabase pada Worker dengan `wrangler secret put SUPABASE_URL`, `wrangler secret put SUPABASE_ANON_KEY`, dan `wrangler secret put SUPABASE_SERVICE_ROLE_KEY`.
- `PUBLIC_APP_URL` pada `wrangler.toml` harus memakai domain Cloudflare yang benar untuk tautan aktivasi lembaga.
- Jalankan `npm run deploy:cloudflare` untuk build frontend dan deploy Worker. Script tersebut menggunakan Wrangler yang telah ditambahkan sebagai dev dependency.

## Unduh APK Android
1. Unggah seluruh isi proyek (termasuk `.github` dan `android`) ke branch `main` di GitHub.
2. Settings > Secrets and variables > Actions > New repository secret: `VITE_API_BASE_URL` = alamat web produksi, mis. `https://domain-anda.vercel.app` (tanpa `/api`).
3. Tab Actions > Build APK > Run workflow.
4. Setelah centang hijau, unduh artifact `HafalanKu-apk`, ekstrak, lalu pasang `app-debug.apk` di HP.
