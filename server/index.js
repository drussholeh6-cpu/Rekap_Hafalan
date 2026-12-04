import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { ensureSantri, ensureUser, handle, replaceSantri, U } from './core.js';
import {
  authenticateAccessToken,
  createUstadzAccount,
  deleteUstadzAccount,
  isSupabaseAuthError,
  isSupabaseAuthReady,
  listUstadzProfiles,
  login,
  refreshLoginSession,
  setUstadzAccountActive,
} from './auth.js';
import {
  createPersistedSantri,
  createPersistedSantriBatch,
  deletePersistedSantri,
  deletePersistedSetoran,
  hasSetoranPersistenceSettings,
  isSetoranPersistenceReady,
  listPersistedSantri,
  listPersistedSetoran,
  persistSetoran,
  updatePersistedSetoran,
  updatePersistedSantri,
} from './persistence.js';
const app = express();
app.use(cors(), express.json());
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

app.post('/api/auth/login', async (req, res) => {
  try {
    const session = await login(req.body?.identifier, req.body?.password);
    if (session.profile.role === 'ustadz') {
      ensureUser({
        id: session.profile.app_user_id,
        n: session.profile.nama,
        e: session.profile.username,
        on: session.profile.aktif,
        t: new Date().toISOString().slice(0, 10),
      });
    }
    return res.json(session);
  } catch (error) {
    const status = isSupabaseAuthError(error) ? error.status : 502;
    const invalidCredentials = status === 400 || status === 401;
    const message = invalidCredentials && req.body?.identifier && req.body?.password
      ? 'Username/email atau password salah.'
      : error.message;
    return res.status(status).json({ error: message || 'Login gagal.' });
  }
});

app.post('/api/auth/refresh', async (req, res) => {
  try {
    return res.json(await refreshLoginSession(req.body?.refresh_token));
  } catch (error) {
    const status = isSupabaseAuthError(error) ? error.status : 502;
    return res.status(status).json({ error: error.message || 'Sesi tidak dapat diperbarui.' });
  }
});

app.use('/api', async (req, res, next) => {
  const authorization = req.get('authorization') || '';
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) return res.status(401).json({ error: 'Silakan login untuk melanjutkan.' });
  if (!isSupabaseAuthReady()) return res.status(503).json({ error: 'Login belum dikonfigurasi. Isi kredensial Supabase di .env.' });

  try {
    req.auth = await authenticateAccessToken(accessToken);
    if (req.auth.role === 'ustadz') {
      ensureUser({
        id: req.auth.app_user_id,
        n: req.auth.nama,
        e: req.auth.username,
        on: req.auth.aktif,
        t: req.auth.created_at,
      });
    }
    return next();
  } catch (error) {
    const status = isSupabaseAuthError(error) ? error.status : 401;
    return res.status(status).json({ error: error.message || 'Sesi tidak valid. Silakan login kembali.' });
  }
});

app.get('/api/auth/me', (req, res) => {
  const { id, nama, username, role, aktif, app_user_id } = req.auth;
  return res.json({ profile: { id, nama, username, role, aktif, app_user_id } });
});

app.get('/api/users', async (req, res) => {
  const result = handle('GET', '/users', {}, req.auth);
  if (result.status !== 200) return res.status(result.status).json(result.body);
  try {
    const profiles = await listUstadzProfiles();
    profiles.forEach((profile) => {
      if (profile.app_user_id) {
        ensureUser({
          id: profile.app_user_id,
          n: profile.nama,
          e: profile.username,
          on: profile.aktif,
          t: profile.created_at,
        });
      }
    });
    const loginByAppId = new Map(profiles.map((profile) => [profile.app_user_id, profile]));
    const users = handle('GET', '/users', {}, req.auth).body.map((user) => {
      const profile = loginByAppId.get(user.id);
      return { ...user, username: profile?.username || user.n.toLowerCase(), hasLogin: Boolean(profile) };
    });
    return res.json(users);
  } catch (error) {
    console.error("Gagal mengambil daftar akun Mustami'/ah:", error);
    return res.status(502).json({ error: "Gagal mengambil daftar akun Mustami'/ah dari Supabase." });
  }
});

app.post('/api/users', async (req, res) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  const nama = typeof req.body?.n === 'string' ? req.body.n.trim() : '';
  if (nama.length < 2 || nama.length > 80) return res.status(400).json({ error: "Nama Mustami'/ah harus 2–80 karakter." });
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    return res.status(400).json({ error: 'Username harus 3–40 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.' });
  }
  const password = req.body?.password;
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: "Password Mustami'/ah minimal 8 karakter." });
  }

  const existing = U.find((user) => user.n.trim().toLowerCase() === nama.toLowerCase());
  const appUserId = existing?.id || `u-${randomUUID()}`;
  if (!existing) {
    ensureUser({
      id: appUserId,
      n: nama,
      e: `${appUserId}@users.hafalanku.invalid`,
      on: true,
      t: new Date().toISOString().slice(0, 10),
    });
  }

  try {
    const profile = await createUstadzAccount({ nama, username, password, appUserId });
    const user = ensureUser({
      id: appUserId,
      n: profile.nama,
      e: profile.username,
      on: profile.aktif,
      t: profile.created_at,
    });
    return res.status(201).json({ ...user, username: profile.username, hasLogin: true, santri: 0 });
  } catch (error) {
    if (!existing) handle('DELETE', `/users/${appUserId}`, {}, req.auth);
    const status = isSupabaseAuthError(error) ? error.status : 502;
    return res.status(status).json({ error: error.message || "Gagal membuat akun Mustami'/ah." });
  }
});

app.patch('/api/users/:id', async (req, res) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  if (typeof req.body?.on !== 'boolean') return res.status(400).json({ error: 'Status akses tidak valid.' });
  try {
    await setUstadzAccountActive(req.params.id, req.body.on);
    const result = handle('PATCH', `/users/${req.params.id}`, { on: req.body.on }, req.auth);
    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error("Gagal mengubah akses akun Mustami'/ah:", error);
    return res.status(502).json({ error: 'Gagal mengubah akses akun di Supabase.' });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  try {
    await deleteUstadzAccount(req.params.id);
    const result = handle('DELETE', `/users/${req.params.id}`, {}, req.auth);
    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error("Gagal menghapus akun Mustami'/ah:", error);
    return res.status(502).json({ error: "Gagal menghapus akun Mustami'/ah dari Supabase." });
  }
});

app.get('/api/santri', async (req, res, next) => {
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  try {
    replaceSantri(await listPersistedSantri());
    const result = handle('GET', '/santri', {}, req.auth);
    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error('Gagal mengambil daftar santri:', error);
    return res.status(502).json({ error: 'Gagal mengambil daftar santri dari Supabase.' });
  }
});

app.post('/api/santri', async (req, res, next) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  const name = typeof req.body?.n === 'string' ? req.body.n.trim() : '';
  if (name.length < 2 || name.length > 80) return res.status(400).json({ error: 'Nama santri harus 2–80 karakter.' });
  if (!['Laki-laki', 'Perempuan'].includes(req.body?.gender)) return res.status(400).json({ error: 'Pilih jenis kelamin santri.' });
  const teacher = U.find((user) => user.id === req.body?.u);
  if (!teacher) return res.status(400).json({ error: "Pilih Mustami'/ah yang terdaftar." });
  try {
    const student = await createPersistedSantri({
      n: name,
      group: typeof req.body?.group === 'string' ? req.body.group.trim() : '',
      gender: req.body.gender,
      u: teacher.id,
    });
    ensureSantri(student);
    return res.status(201).json(student);
  } catch (error) {
    console.error('Gagal menambahkan santri:', error);
    return res.status(502).json({ error: 'Gagal menyimpan santri ke Supabase.' });
  }
});

app.post('/api/santri/import', async (req, res, next) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  if (!Array.isArray(req.body?.rows) || !req.body.rows.length) return res.status(400).json({ error: 'Pilih data santri yang valid untuk diimpor.' });
  const students = [];
  for (const row of req.body.rows) {
    const name = typeof row?.n === 'string' ? row.n.trim() : '';
    const gender = row?.gender;
    const teacherName = typeof row?.mustami === 'string' ? row.mustami.trim().toLowerCase() : '';
    const teacher = U.find((user) => user.id === row?.u || user.e?.toLowerCase() === teacherName || user.n.toLowerCase() === teacherName);
    if (name.length < 2 || name.length > 80 || !['Laki-laki', 'Perempuan'].includes(gender) || !teacher) {
      return res.status(400).json({ error: 'Data import tidak valid. Periksa nama, jenis kelamin, dan Mustami’/ah.' });
    }
    students.push({
      n: name,
      group: typeof row.group === 'string' ? row.group.trim() : '',
      gender,
      u: teacher.id,
    });
  }
  try {
    const created = await createPersistedSantriBatch(students);
    replaceSantri(await listPersistedSantri());
    return res.json({ inserted: created.length });
  } catch (error) {
    console.error('Gagal mengimpor santri:', error);
    return res.status(502).json({ error: 'Gagal menyimpan data import santri ke Supabase.' });
  }
});

app.delete('/api/santri/:id', async (req, res, next) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'ID santri tidak valid.' });
  try {
    const deleted = await deletePersistedSantri(id);
    if (!deleted) return res.status(404).json({ error: 'Santri tidak ditemukan.' });
    replaceSantri(await listPersistedSantri());
    return res.json({ ok: true });
  } catch (error) {
    if (error.status === 409 || error.code === '23503') {
      return res.status(409).json({ error: 'Santri memiliki riwayat setoran atau ujian. Riwayat harus tetap aman.' });
    }
    console.error('Gagal menghapus santri:', error);
    return res.status(502).json({ error: 'Gagal menghapus santri dari Supabase.' });
  }
});

app.patch('/api/santri/:id', async (req, res, next) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  const id = Number(req.params.id);
  const teacherId = req.body?.u || null;
  if (!Number.isSafeInteger(id) || id < 1 || (teacherId && !U.some((user) => user.id === teacherId))) {
    return res.status(400).json({ error: "ID santri atau Mustami'/ah tidak valid." });
  }
  try {
    const updated = await updatePersistedSantri(id, teacherId);
    if (!updated) return res.status(404).json({ error: 'Santri tidak ditemukan.' });
    ensureSantri(updated);
    return res.json(updated);
  } catch (error) {
    console.error('Gagal mengubah pembimbing santri:', error);
    return res.status(502).json({ error: "Gagal mengubah Mustami'/ah santri di Supabase." });
  }
});

app.get('/api/setoran', async (req, res, next) => {
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  try {
    replaceSantri(await listPersistedSantri());
    const rows = await listPersistedSetoran();
    if (req.auth.role === 'ustadz') {
      const santriResult = handle('GET', '/santri', {}, req.auth);
      if (santriResult.status !== 200) return res.status(santriResult.status).json(santriResult.body);
      const ownedIds = new Set(santriResult.body.map((student) => student.id));
      return res.json(rows.filter((row) => ownedIds.has(row.s)));
    }
    return res.json(rows);
  } catch (error) {
    console.error('Gagal mengambil rekap setoran:', error);
    return res.status(502).json({ error: 'Gagal mengambil rekap dari Supabase.' });
  }
});

app.post('/api/setoran', async (req, res, next) => {
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }

  let syncedSantri;
  try {
    replaceSantri(await listPersistedSantri());
    syncedSantri = handle('GET', '/santri', {}, req.auth);
  } catch (error) {
    console.error('Gagal memuat santri sebelum menyimpan setoran:', error);
    return res.status(502).json({ error: 'Gagal memuat data santri dari Supabase.' });
  }
  if (syncedSantri.status !== 200) return res.status(syncedSantri.status).json(syncedSantri.body);

  const body = req.body || {};
  const student = syncedSantri.body.find((item) => item.id === Number(body.s));
  if (!student) return res.status(403).json({ error: 'Santri bukan bagian dari bimbingan Anda.' });
  const lastPage = body.h_akhir == null ? Number(body.h) : Number(body.h_akhir);
  if (!['Ziyadah', 'Murajaah'].includes(body.j)
    || !Number.isInteger(Number(body.juz)) || Number(body.juz) < 1 || Number(body.juz) > 30
    || !Number.isInteger(Number(body.h)) || Number(body.h) < 1 || Number(body.h) > 20
    || !Number.isInteger(lastPage) || lastPage < Number(body.h) || lastPage > 20
    || !Number.isInteger(Number(body.r)) || Number(body.r) < 1 || Number(body.r) > 5
    || (body.c != null && typeof body.c !== 'string')) {
    return res.status(400).json({ error: 'Data setoran tidak valid.' });
  }

  const row = {
    id: randomUUID(),
    s: student.id,
    t: new Date().toISOString(),
    j: body.j,
    juz: Number(body.juz),
    h: Number(body.h),
    h_akhir: lastPage,
    r: Number(body.r),
    c: body.c || '',
    nama: student.n,
  };
  try {
    return res.status(201).json(await persistSetoran(row, student));
  } catch (error) {
    console.error('Gagal menyimpan setoran ke Supabase:', error);
    return res.status(502).json({ error: 'Gagal menyimpan setoran ke Supabase. Periksa konfigurasi dan jalankan SQL schema.' });
  }
});

app.patch('/api/setoran/:id', async (req, res, next) => {
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  const id = req.params.id;
  const body = req.body || {};
  const lastPage = body.h_akhir == null ? Number(body.h) : Number(body.h_akhir);
  if (!['Ziyadah', 'Murajaah'].includes(body.j)
    || !Number.isInteger(Number(body.juz)) || Number(body.juz) < 1 || Number(body.juz) > 30
    || !Number.isInteger(Number(body.h)) || Number(body.h) < 1 || Number(body.h) > 20
    || !Number.isInteger(lastPage) || lastPage < Number(body.h) || lastPage > 20
    || !Number.isInteger(Number(body.r)) || Number(body.r) < 1 || Number(body.r) > 5
    || (body.c != null && typeof body.c !== 'string')) {
    return res.status(400).json({ error: 'Data setoran tidak valid.' });
  }
  try {
    replaceSantri(await listPersistedSantri());
    const availableStudents = handle('GET', '/santri', {}, req.auth).body;
    const student = availableStudents.find((item) => item.id === Number(body.s));
    if (!student) return res.status(403).json({ error: 'Santri bukan bagian dari bimbingan Anda.' });
    const existing = (await listPersistedSetoran()).find((row) => row.id === id);
    if (!existing) return res.status(404).json({ error: 'Setoran tidak ditemukan.' });
    if (req.auth.role === 'ustadz' && !availableStudents.some((item) => item.id === existing.s)) {
      return res.status(404).json({ error: 'Setoran tidak ditemukan.' });
    }
    const updated = await updatePersistedSetoran(id, {
      j: body.j,
      juz: Number(body.juz),
      h: Number(body.h),
      h_akhir: lastPage,
      r: Number(body.r),
      c: body.c || '',
    }, student);
    return updated ? res.json(updated) : res.status(404).json({ error: 'Setoran tidak ditemukan.' });
  } catch (error) {
    console.error('Gagal mengubah setoran:', error);
    return res.status(502).json({ error: 'Gagal mengubah setoran di Supabase.' });
  }
});

app.delete('/api/setoran/:id', async (req, res, next) => {
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  try {
    replaceSantri(await listPersistedSantri());
    const ownedIds = new Set(handle('GET', '/santri', {}, req.auth).body.map((student) => student.id));
    const rows = await listPersistedSetoran();
    const existing = rows.find((row) => row.id === req.params.id);
    if (!existing || (req.auth.role === 'ustadz' && !ownedIds.has(existing.s))) {
      return res.status(404).json({ error: 'Setoran tidak ditemukan.' });
    }
    const deleted = await deletePersistedSetoran(req.params.id);
    return deleted ? res.json({ ok: true }) : res.status(404).json({ error: 'Setoran tidak ditemukan.' });
  } catch (error) {
    console.error('Gagal menghapus setoran:', error);
    return res.status(502).json({ error: 'Gagal menghapus setoran dari Supabase.' });
  }
});

app.use('/api', (q, r) => { const o = handle(q.method, q.path, q.body, q.auth); r.status(o.status).json(o.body); });
app.listen(process.env.PORT || 4000, () => console.log('API siap di :4000'));
