import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { ensureUser, handle, U } from './core.js';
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
import { hasSetoranPersistenceSettings, isSetoranPersistenceReady, listPersistedSetoran, persistSetoran } from './persistence.js';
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
    console.error('Gagal mengambil daftar akun ustadz:', error);
    return res.status(502).json({ error: 'Gagal mengambil daftar akun ustadz dari Supabase.' });
  }
});

app.post('/api/users', async (req, res) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  const nama = typeof req.body?.n === 'string' ? req.body.n.trim() : '';
  if (nama.length < 2 || nama.length > 80) return res.status(400).json({ error: 'Nama ustadz harus 2–80 karakter.' });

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
    const profile = await createUstadzAccount({ nama, password: req.body?.password, appUserId });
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
    return res.status(status).json({ error: error.message || 'Gagal membuat akun ustadz.' });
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
    console.error('Gagal mengubah akses akun ustadz:', error);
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
    console.error('Gagal menghapus akun ustadz:', error);
    return res.status(502).json({ error: 'Gagal menghapus akun ustadz dari Supabase.' });
  }
});

app.post('/api/chat', async (req, res) => {
  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12) {
    return res.status(400).json({ error: 'Percakapan tidak valid. Kirim maksimal 12 pesan.' });
  }
  const contents = messages.map((message) => {
    if (!message || !['user', 'model'].includes(message.role) || typeof message.text !== 'string') return null;
    const text = message.text.trim();
    return text && text.length <= 4000 ? { role: message.role, parts: [{ text }] } : null;
  });
  if (contents.some((message) => !message) || contents[contents.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'Pesan kosong atau format percakapan tidak valid.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'PASTE_API_KEY_DARI_GOOGLE_AI_STUDIO') {
    return res.status(503).json({ error: 'Gemini belum dikonfigurasi. Tempel API key di GEMINI_API_KEY pada file .env.' });
  }

  const model = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
  let response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: 'Kamu adalah asisten berbahasa Indonesia untuk aplikasi HafalanKu, aplikasi pencatatan hafalan Al-Qur’an. Bantu pengguna memahami cara memakai fitur setoran, ujian hafalan, pengelolaan santri, pengguna, dan import CSV. Jawab dengan sopan, jelas, dan ringkas. Jangan mengaku dapat melihat atau mengubah data aplikasi. Untuk pertanyaan di luar penggunaan aplikasi, bantu seperlunya dan jangan mengarang fakta agama; sarankan bertanya kepada ustadz/ahli yang tepercaya bila membutuhkan fatwa.' }],
        },
        contents,
        generationConfig: { temperature: 0.6, maxOutputTokens: 700 },
      }),
    });
  } catch (error) {
    console.error('Gagal menghubungi Gemini:', error);
    return res.status(502).json({ error: 'Tidak dapat terhubung ke Gemini. Periksa koneksi server lalu coba lagi.' });
  }

  let result;
  try {
    result = await response.json();
  } catch {
    return res.status(502).json({ error: 'Gemini mengirim respons yang tidak dapat dibaca.' });
  }
  if (!response.ok) {
    console.error(`Gemini mengembalikan status ${response.status}.`);
    return res.status(502).json({ error: 'Gemini menolak permintaan. Periksa API key, nama model, dan kuota di Google AI Studio.' });
  }

  const reply = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
  if (!reply) return res.status(502).json({ error: 'Gemini belum memberikan jawaban. Coba ubah pertanyaan.' });
  return res.json({ reply });
});

app.get('/api/setoran', async (req, res, next) => {
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APPS_SCRIPT_URL, dan APPS_SCRIPT_TOKEN di file .env.' });
  }
  try {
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
    return res.status(502).json({ error: 'Gagal mengambil rekap dari Supabase atau menyinkronkan Google Sheets.' });
  }
});

app.post('/api/setoran', async (req, res, next) => {
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APPS_SCRIPT_URL, dan APPS_SCRIPT_TOKEN di file .env.' });
  }

  const santriResult = handle('GET', '/santri', {}, req.auth);
  if (santriResult.status !== 200) return res.status(santriResult.status).json(santriResult.body);

  const body = req.body || {};
  const student = santriResult.body.find((item) => item.id === Number(body.s));
  if (!student) return res.status(403).json({ error: 'Santri bukan bagian dari bimbingan Anda.' });
  if (!['Ziyadah', 'Murajaah'].includes(body.j)
    || !Number.isInteger(Number(body.juz)) || Number(body.juz) < 1 || Number(body.juz) > 30
    || !Number.isInteger(Number(body.h)) || Number(body.h) < 1 || Number(body.h) > 20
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

app.use('/api', (q, r) => { const o = handle(q.method, q.path, q.body, q.auth); r.status(o.status).json(o.body); });
const dist = path.join(__dirname, '../client/dist');
app.use(express.static(dist));
app.get('*', (q, r, n) => r.sendFile(path.join(dist, 'index.html'), (e) => e && n()));
app.listen(process.env.PORT || 4000, () => console.log('API siap di :4000'));
