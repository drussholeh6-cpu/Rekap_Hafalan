# HafalanKu: Rekap Setoran & Ujian Hafalan (React + Node.js)
    npm run install:all
    npm run dev                   # web :5173, API :4000
    npm run build                 # build frontend

Peran: Super Admin (developer), Admin, dan Mustami'/ah. Setiap peran masuk dengan akun masing-masing.
Admin membuat akun Mustami'/ah dan mengatur aksesnya di menu "Pengguna & Akses". Data santri dapat diimpor dari CSV atau Excel (.xlsx) menggunakan template di menu "Santri & Import".
Data contoh santri, pengguna, dan ujian masih dikelola di memori oleh `server/core.js`. Rekap setoran disimpan di Supabase; Apps Script mengambil setoran baru secara berkala dan menyusunnya di Google Sheets.

## Mengaktifkan chat Gemini
1. Salin `.env.example` menjadi `.env` di folder utama proyek.
2. Buat API key di Google AI Studio, lalu tempel sebagai nilai `GEMINI_API_KEY` di `.env`.
3. Jalankan `npm run dev` untuk lokal atau `npm start` untuk produksi. Backend membaca `.env`; jangan tempel API key ke kode frontend.

Chat memakai Gemini API melalui backend Express dan tidak disimpan.

## Menyimpan rekap setoran di Supabase dan Google Sheets
1. Di Supabase, buka SQL Editor dan jalankan `supabase/schema.sql`.
2. Matikan pendaftaran publik di pengaturan Supabase Auth. Di **Authentication > Users**, developer membuat akun email/password untuk dirinya dan setiap Admin, lalu pastikan email sudah dikonfirmasi. Setelah masing-masing user dibuat, daftarkan perannya di SQL Editor dengan mengganti email dan nama:

   ```sql
   insert into public.profiles (id, nama, email, role, aktif)
   select id, 'Nama Developer', email, 'developer', true
   from auth.users where email = 'developer@example.com'
   on conflict (id) do update
     set nama = excluded.nama, email = excluded.email, role = excluded.role, aktif = true;
   ```

   Untuk akun Admin, jalankan query yang sama dengan nama admin dan ganti `'developer'` menjadi `'admin'`. Hanya akun yang diberi profil ini yang dapat masuk.
3. Buat Google Spreadsheet kosong dan proyek Apps Script, lalu tempel `apps-script/Code.gs`. Di **Project Settings > Script Properties**, isi:
   - `SPREADSHEET_ID`: ID spreadsheet.
   - `SUPABASE_URL`: URL project Supabase.
   - `SUPABASE_SERVICE_ROLE_KEY`: service-role key Supabase. Simpan hanya di Script Properties, dan batasi akses editor Apps Script kepada orang tepercaya.
4. Dari editor Apps Script, pilih fungsi `installFiveMinuteSyncTrigger` lalu klik **Run** dan berikan izin yang diminta. Fungsi ini mulai sinkronisasi dari waktu pemasangan dan membuat trigger tiap 5 menit. Tidak perlu deploy sebagai Web App.
5. Backend aplikasi hanya menulis setoran ke Supabase. Apps Script menarik setoran baru dari Supabase, membuat tab terpisah berdasarkan **Kelompok**, menambahkannya ke sheet tersebut, lalu menandai `apps_script_synced_at`. Sheet `Ringkasan` merangkum jumlah dan waktu setoran terbaru tiap kelompok. Sinkronisasi idempoten; setoran lama sebelum trigger dipasang tidak ikut diimpor. Pastikan migrasi terbaru `supabase/schema.sql` sudah dijalankan agar kolom `kelompok` tersedia.
6. Untuk server lokal/Vercel, backend memerlukan `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY`. `APPS_SCRIPT_URL` dan `APPS_SCRIPT_TOKEN` tidak lagi dipakai.

## Login
- Developer dan Admin masuk memakai email/password Supabase. Developer membuat akun Admin di Supabase dan mendaftarkan profil role `admin` dengan query di atas.
- Admin membuat akun Mustami'/ah di **Pengguna & Akses**: username adalah nama yang dimasukkan, dan Admin menentukan password awal (minimal 8 karakter).
- Template import berisi kolom **Nama Santri**, **Kelompok**, **Jenis Kelamin** (Laki-laki/Perempuan), dan **Nama Mustami'/ah**. Jalankan ulang `supabase/schema.sql` untuk mengganti kolom `kelas` lama menjadi `kelompok`; data kelompok lama tetap dipertahankan, sedangkan jenis kelamin yang belum tercatat tetap kosong.
- Backend memeriksa token Supabase dan role profil di setiap endpoint. Chat tidak disimpan.

File `.env` diabaikan Git; `.env.example` hanya berisi placeholder.

## Deploy ke Vercel
- Import repository ini sebagai satu Vercel project. `vercel.json` mendefinisikan service `client` (Vite) dan `server` (Express).
- `/api/*` diarahkan ke service `server`; semua path lainnya diarahkan ke `client`. Frontend memanggil API lewat path relatif `/api`, jadi keduanya memakai domain yang sama.
- Tambahkan variabel backend dari `.env.example` pada Project Settings > Environment Variables di Vercel. Jangan menaruh Gemini key atau Supabase service-role key di variabel `VITE_*` atau frontend.
- Tidak ada binding antar-service: browser memanggil public route `/api/*`, sedangkan server hanya mengakses layanan eksternal seperti Supabase, Gemini, dan Apps Script.
- Untuk mencoba routing multi-service secara lokal, gunakan `vercel dev`.
