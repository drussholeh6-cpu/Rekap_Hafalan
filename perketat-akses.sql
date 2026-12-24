-- Aplikasi hanya mengakses data lewat server (service role), jadi akses langsung dari browser ditutup.
-- Aman dijalankan ulang. Data tidak diubah atau dihapus.
drop policy if exists santri_institution_all on public.santri;
drop policy if exists setoran_institution_all on public.setoran;
drop policy if exists ujian_institution_all on public.ujian;
drop policy if exists deleted_institution_all on public.deleted_setoran;
drop policy if exists activity_institution_all on public.activity_logs;
drop policy if exists institutions_member_update on public.institutions;
drop policy if exists institutions_member_select on public.institutions;
drop policy if exists profiles_institution_select on public.profiles;
drop policy if exists registrations_public_insert on public.institution_registrations;

-- Periksa hasilnya: seharusnya tidak ada lagi policy di atas.
select tablename, policyname from pg_policies where schemaname = 'public' order by 1, 2;
