import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import { handle } from './core.js';
import { chatRoute, assistantRoute, sendResendEmail } from './chat.js';
import {
  activateInvitedAdmin,
  authenticateAccessToken,
  createUstadzAccount,
  deleteInvitedInstitutionAdmin,
  deleteUstadzAccount,
  isSupabaseAuthError,
  isSupabaseAuthReady,
  listUstadzProfiles,
  login,
  refreshLoginSession,
  setUstadzAccountActive,
  inviteInstitutionAdmin,
} from './auth.js';
import {
  createPersistedSantri,
  createPersistedSantriBatch,
  clearPersistedSantriTeacher,
  deletePersistedSantri,
  deletePersistedSetoran,
  hasSetoranPersistenceSettings,
  isSetoranPersistenceReady,
  listPersistedSantri,
  listPersistedSetoran,
  persistSetoran,
  persistUjian,
  listPersistedUjian,
  updatePersistedSetoran,
  updatePersistedSantri,
  supabaseRequest,
} from './persistence.js';
const app = express();
app.use(cors(), express.json({ limit: '3mb' }));
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

async function findApprovedInstitutionBySlug(slug) {
  const params = new URLSearchParams({
    slug: `eq.${slug}`,
    status: 'eq.approved',
    select: 'id,slug,name,dashboard_name,logo_url',
    limit: '1',
  });
  const { data } = await supabaseRequest(`institutions?${params}`);
  return data?.[0] || null;
}

app.get('/api/public/institutions/:slug', async (req, res) => {
  try {
    const institution = await findApprovedInstitutionBySlug(req.params.slug);
    if (!institution) return res.status(404).json({ error: 'Link lembaga tidak ditemukan atau belum aktif.' });
    return res.json(institution);
  } catch (error) {
    console.error('Gagal mencari lembaga dari link:', error);
    return res.status(502).json({ error: 'Gagal memuat informasi lembaga.' });
  }
});

app.get('/api/public/institutions/:slug/manifest.webmanifest', async (req, res) => {
  try {
    const institution = await findApprovedInstitutionBySlug(req.params.slug);
    if (!institution) return res.status(404).json({ error: 'Link lembaga tidak ditemukan atau belum aktif.' });
    const name = institution.dashboard_name || institution.name;
    return res.type('application/manifest+json').json({
      id: `/${institution.slug}/`,
      name,
      short_name: name.slice(0, 12),
      description: `Aplikasi rekap hafalan ${institution.name}.`,
      start_url: `/${institution.slug}`,
      scope: '/',
      display: 'standalone',
      orientation: 'any',
      background_color: '#f4efec',
      theme_color: '#059669',
      icons: [
        { src: '/icons/app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    });
  } catch (error) {
    console.error('Gagal membuat manifest aplikasi lembaga:', error);
    return res.status(502).json({ error: 'Gagal memuat manifest aplikasi lembaga.' });
  }
});

app.post('/api/institutions/register', async (req, res) => {
  const body = req.body || {};
  const institutionName = typeof body.institutionName === 'string' ? body.institutionName.trim() : '';
  const institutionPhone = typeof body.institutionPhone === 'string' ? body.institutionPhone.trim() : '';
  const institutionAddress = typeof body.institutionAddress === 'string' ? body.institutionAddress.trim() : '';
  const dashboardName = typeof body.dashboardName === 'string' ? body.dashboardName.trim() : '';
  const applicantName = typeof body.applicantName === 'string' ? body.applicantName.trim() : '';
  const applicantEmail = typeof body.applicantEmail === 'string' ? body.applicantEmail.trim().toLowerCase() : '';
  const applicantPhone = typeof body.applicantPhone === 'string' ? body.applicantPhone.trim() : '';

  if (institutionName.length < 3 || institutionName.length > 100) {
    return res.status(400).json({ error: 'Nama lembaga harus 3–100 karakter.' });
  }
  if (!/^[+]?[0-9\s()-]{8,25}$/.test(institutionPhone)) {
    return res.status(400).json({ error: 'Nomor telepon lembaga tidak valid.' });
  }
  if (dashboardName.length > 60) return res.status(400).json({ error: 'Nama dashboard maksimal 60 karakter.' });
  if (applicantName.length < 2 || applicantName.length > 100) {
    return res.status(400).json({ error: 'Nama pendaftar harus 2–100 karakter.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicantEmail)) {
    return res.status(400).json({ error: 'Email pendaftar tidak valid.' });
  }
  if (applicantPhone && !/^[+]?[0-9\s()-]{8,25}$/.test(applicantPhone)) {
    return res.status(400).json({ error: 'Nomor telepon pendaftar tidak valid.' });
  }

  try {
    const existingParams = new URLSearchParams({
      applicant_email: `eq.${applicantEmail}`,
      status: 'eq.pending',
      limit: '1',
    });
    const { data: pending } = await supabaseRequest(`institution_registrations?${existingParams}`);
    if (pending?.length) return res.status(409).json({ error: 'Pendaftaran dengan email ini masih menunggu persetujuan.' });

    const { data } = await supabaseRequest('institution_registrations', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        institution_name: institutionName,
        institution_phone: institutionPhone,
        institution_address: institutionAddress || null,
        dashboard_name: dashboardName || institutionName,
        applicant_name: applicantName,
        applicant_email: applicantEmail,
        applicant_phone: applicantPhone || null,
        status: 'pending',
      }),
    });
    await sendResendEmail(process.env, {
      to: process.env.ADMIN_NOTIFICATION_EMAIL,
      subject: 'Pendaftaran lembaga baru',
      text: `Ada pendaftaran lembaga baru: ${institutionName}\nPendaftar: ${applicantName} (${applicantEmail})\n\nBuka website: ${process.env.APP_URL || 'https://smart-tahfidz.web.id'}`,
    });
    return res.status(201).json({
      id: data?.[0]?.id,
      status: 'pending',
      message: 'Pendaftaran diterima dan menunggu persetujuan.',
    });
  } catch (error) {
    console.error('Gagal menyimpan pendaftaran lembaga:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Pendaftaran dengan email ini masih menunggu persetujuan.' });
    }
    return res.status(502).json({ error: 'Gagal menyimpan pendaftaran lembaga.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const institutionSlug = typeof req.body?.institutionSlug === 'string'
      ? req.body.institutionSlug.trim()
      : '';
    let linkedInstitution = null;
    if (institutionSlug) {
      linkedInstitution = await findApprovedInstitutionBySlug(institutionSlug);
      if (!linkedInstitution) return res.status(404).json({ error: 'Link lembaga tidak ditemukan atau belum aktif.' });
    }
    const session = await login(req.body?.identifier, req.body?.password);
    if (linkedInstitution && session.profile.institution_id !== linkedInstitution.id) {
      return res.status(403).json({ error: 'Akun ini bukan anggota lembaga pada link tersebut.' });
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

app.post('/api/auth/activate', async (req, res) => {
  try {
    const token = (req.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1];
    return res.json(await activateInvitedAdmin(token, req.body?.password));
  } catch (error) {
    const status = isSupabaseAuthError(error) ? error.status : error.status || 502;
    return res.status(status).json({ error: error.message || 'Aktivasi akun gagal.' });
  }
});

app.use('/api', async (req, res, next) => {
  const authorization = req.get('authorization') || '';
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) return res.status(401).json({ error: 'Silakan login untuk melanjutkan.' });
  if (!isSupabaseAuthReady()) return res.status(503).json({ error: 'Login belum dikonfigurasi. Isi kredensial Supabase di .env.' });

  try {
    req.auth = await authenticateAccessToken(accessToken);
    return next();
  } catch (error) {
    const status = isSupabaseAuthError(error) ? error.status : 401;
    return res.status(status).json({ error: error.message || 'Sesi tidak valid. Silakan login kembali.' });
  }
});

app.get('/api/auth/me', (req, res) => {
  const { id, nama, username, role, aktif, app_user_id, institution_id } = req.auth;
  return res.json({ profile: { id, nama, username, role, aktif, app_user_id, institution_id } });
});

app.get('/api/institutions', async (req, res) => {
  try {
    let institutions;
    if (req.auth.role === 'developer') {
      const { data } = await supabaseRequest('institutions?select=*&order=name.asc');
      institutions = data || [];
    } else {
      const params = new URLSearchParams({
        select: '*',
        id: `eq.${req.auth.institution_id}`,
        limit: '1',
      });
      const { data } = await supabaseRequest(`institutions?${params}`);
      institutions = data || [];
    }
    return res.json(institutions);
  } catch (error) {
    console.error('Gagal mengambil daftar lembaga:', error);
    return res.status(502).json({ error: 'Gagal mengambil daftar lembaga.' });
  }
});

app.patch('/api/institutions/:id', async (req, res) => {
  if (!['admin', 'developer', 'admin_pembantu'].includes(req.auth.role)) {
    return res.status(403).json({ error: 'Akun Anda tidak dapat mengubah pengaturan lembaga.' });
  }
  if (req.auth.role !== 'developer' && req.params.id !== req.auth.institution_id) {
    return res.status(403).json({ error: 'Anda hanya dapat mengubah lembaga sendiri.' });
  }

  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const dashboardName = typeof body.dashboardName === 'string' ? body.dashboardName.trim() : '';
  if (name.length < 3 || name.length > 100) return res.status(400).json({ error: 'Nama lembaga harus 3–100 karakter.' });
  if (dashboardName.length < 2 || dashboardName.length > 60) return res.status(400).json({ error: 'Nama dashboard harus 2–60 karakter.' });
  const teacherLabel = typeof body.teacherLabel === 'string' ? body.teacherLabel.trim() : '';
  if (teacherLabel !== 'Ustadz/ah') {
    return res.status(400).json({ error: 'Nama peran pembimbing tidak valid.' });
  }

  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const logoUrl = typeof body.logoUrl === 'string' ? body.logoUrl.trim() : '';
  if (logoUrl && !/^https?:\/\//i.test(logoUrl)) return res.status(400).json({ error: 'Logo harus menggunakan URL https atau http.' });

  let examCriteria;
  if (body.examCriteria !== undefined) {
    if (!Array.isArray(body.examCriteria) || body.examCriteria.length < 1 || body.examCriteria.length > 20) {
      return res.status(400).json({ error: 'Kriteria penilaian harus berisi 1–20 item.' });
    }
    const keys = new Set();
    examCriteria = [];
    for (const [index, criterion] of body.examCriteria.entries()) {
      const label = typeof criterion?.label === 'string' ? criterion.label.trim() : '';
      const max = Number(criterion?.max);
      const key = typeof criterion?.key === 'string' && criterion.key.trim()
        ? criterion.key.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
        : `kriteria-${index + 1}`;
      if (label.length < 1 || label.length > 40) {
        return res.status(400).json({ error: 'Nama kriteria harus 1–40 karakter.' });
      }
      if (!Number.isInteger(max) || max < 1 || max > 100) {
        return res.status(400).json({ error: 'Nilai maksimum kriteria harus 1–100.' });
      }
      if (keys.has(key)) {
        return res.status(400).json({ error: 'Kode kriteria tidak boleh sama.' });
      }
      keys.add(key);
      examCriteria.push({ key, label, max });
    }
  }

  try {
    const params = new URLSearchParams({ id: `eq.${req.params.id}`, select: '*', limit: '1' });
    const { data } = await supabaseRequest(`institutions?${params}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        name,
        dashboard_name: dashboardName,
        teacher_label: teacherLabel,
        phone: phone || null,
        address: address || null,
        logo_url: logoUrl || null,
        ...(examCriteria ? { exam_criteria: examCriteria } : {}),
        updated_at: new Date().toISOString(),
      }),
    });
    if (!data?.[0]) return res.status(404).json({ error: 'Lembaga tidak ditemukan.' });
    return res.json(data[0]);
  } catch (error) {
    console.error('Gagal menyimpan pengaturan lembaga:', error);
    return res.status(502).json({ error: 'Gagal menyimpan pengaturan lembaga.' });
  }
});

app.get('/api/institutions/registrations', async (req, res) => {
  if (req.auth.role !== 'developer') return res.status(403).json({ error: 'Khusus superadmin.' });
  try {
    const { data } = await supabaseRequest('institution_registrations?select=*&order=created_at.desc');
    return res.json(data || []);
  } catch (error) {
    console.error('Gagal mengambil pendaftaran lembaga:', error);
    return res.status(502).json({ error: 'Gagal mengambil pendaftaran lembaga.' });
  }
});

app.patch('/api/institutions/registrations/:id/reject', async (req, res) => {
  if (req.auth.role !== 'developer') return res.status(403).json({ error: 'Khusus superadmin.' });
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 3 || reason.length > 500) {
    return res.status(400).json({ error: 'Alasan penolakan harus 3–500 karakter.' });
  }
  try {
    const params = new URLSearchParams({ id: `eq.${req.params.id}`, status: 'eq.pending', select: '*', limit: '1' });
    const { data } = await supabaseRequest(`institution_registrations?${params}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        status: 'rejected',
        rejection_reason: reason,
        reviewed_by: req.auth.id,
        reviewed_at: new Date().toISOString(),
      }),
    });
    if (!data?.[0]) return res.status(404).json({ error: 'Pendaftaran tidak ditemukan atau sudah diproses.' });
    return res.json(data[0]);
  } catch (error) {
    console.error('Gagal menolak pendaftaran lembaga:', error);
    return res.status(502).json({ error: 'Gagal menolak pendaftaran lembaga.' });
  }
});

app.patch('/api/institutions/registrations/:id/approve', async (req, res) => {
  if (req.auth.role !== 'developer') return res.status(403).json({ error: 'Khusus superadmin.' });
  let createdInstitutionId;
  let invitedUserId;
  try {
    const params = new URLSearchParams({ id: `eq.${req.params.id}`, status: 'eq.pending', select: '*', limit: '1' });
    const { data: registrations } = await supabaseRequest(`institution_registrations?${params}`);
    const registration = registrations?.[0];
    if (!registration) return res.status(404).json({ error: 'Pendaftaran tidak ditemukan atau sudah diproses.' });

    let appUrl;
    try {
      appUrl = new URL(process.env.PUBLIC_APP_URL);
      if (!['http:', 'https:'].includes(appUrl.protocol) || appUrl.username || appUrl.password) throw new Error();
    } catch {
      return res.status(503).json({ error: 'PUBLIC_APP_URL harus diatur ke alamat aplikasi yang valid sebelum undangan dikirim.' });
    }

    const baseSlug = String(registration.institution_name)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'lembaga';
    let slug = baseSlug;
    let slugAvailable = false;
    for (let suffix = 2; suffix < 100; suffix++) {
      const slugParams = new URLSearchParams({ slug: `eq.${slug}`, select: 'id', limit: '1' });
      const { data: existing } = await supabaseRequest(`institutions?${slugParams}`);
      if (!existing?.length) {
        slugAvailable = true;
        break;
      }
      slug = `${baseSlug}-${suffix}`;
    }
    if (!slugAvailable) throw new Error('Nama lembaga terlalu sering digunakan. Ubah nama lembaga lalu coba lagi.');

    const { data: institutions } = await supabaseRequest('institutions', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        name: registration.institution_name,
        slug,
        dashboard_name: registration.dashboard_name || registration.institution_name,
        phone: registration.institution_phone,
        address: registration.institution_address,
        status: 'approved',
      }),
    });
    const institution = institutions?.[0];
    if (!institution) throw new Error('Lembaga baru tidak dikembalikan oleh Supabase.');
    createdInstitutionId = institution.id;

    const invitation = await inviteInstitutionAdmin({
      email: registration.applicant_email,
      name: registration.applicant_name,
      institutionId: institution.id,
      redirectTo: new URL('/', appUrl).toString(),
    });
    invitedUserId = invitation.userId;

    await supabaseRequest(`institution_registrations?id=eq.${registration.id}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        status: 'approved',
        institution_id: institution.id,
        reviewed_by: req.auth.id,
        reviewed_at: new Date().toISOString(),
      }),
    });

    return res.json({
      institution,
      applicant: { email: registration.applicant_email, userId: invitation.userId },
      activationEmailSent: true,
    });
  } catch (error) {
    console.error('Gagal menyetujui pendaftaran lembaga:', error);
    if (createdInstitutionId) {
      try {
        await supabaseRequest(`institution_registrations?id=eq.${req.params.id}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'pending', institution_id: null, reviewed_by: null, reviewed_at: null }),
        });
        if (invitedUserId) await deleteInvitedInstitutionAdmin(invitedUserId);
        await supabaseRequest(`institutions?id=eq.${createdInstitutionId}`, {
          method: 'DELETE',
          headers: { Prefer: 'return=minimal' },
        });
      } catch (cleanupError) {
        console.error('Gagal membersihkan data persetujuan lembaga yang tidak tuntas:', cleanupError);
      }
    }
    const status = error.status || 502;
    return res.status(status).json({ error: error.message || 'Gagal menyetujui pendaftaran lembaga.' });
  }
});

app.get('/api/users', async (req, res) => {
  try {
    const profiles = await listUstadzProfiles(req.auth.institution_id);
    const students = await listPersistedSantri(req.auth.institution_id);
    const users = profiles.map((profile) => {
      const id = profile.app_user_id || profile.id;
      return {
        id,
        n: profile.nama,
        e: profile.username,
        on: profile.aktif,
        t: profile.created_at,
        santri: students.filter((student) => student.u === id).length,
        username: profile.username,
        hasLogin: true,
      };
    });
    return res.json(users);
  } catch (error) {
    console.error("Gagal mengambil daftar akun Ustadz/ah:", error);
    return res.status(502).json({ error: "Gagal mengambil daftar akun Ustadz/ah dari Supabase." });
  }
});

app.post('/api/users', async (req, res) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  const nama = typeof req.body?.n === 'string' ? req.body.n.trim() : '';
  if (nama.length < 2 || nama.length > 80) return res.status(400).json({ error: "Nama Ustadz/ah harus 2–80 karakter." });
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    return res.status(400).json({ error: 'Username harus 3–40 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.' });
  }
  const password = req.body?.password;
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: "Password Ustadz/ah minimal 8 karakter." });
  }

  try {
    const profile = await createUstadzAccount({
      nama,
      username,
      password,
      appUserId: `u-${randomUUID()}`,
      institutionId: req.auth.institution_id,
    });
    return res.status(201).json({
      id: profile.app_user_id || profile.id,
      n: profile.nama,
      e: profile.username,
      on: profile.aktif,
      t: profile.created_at,
      santri: 0,
      username: profile.username,
      hasLogin: true,
    });
  } catch (error) {
    const status = isSupabaseAuthError(error) ? error.status : 502;
    return res.status(status).json({ error: error.message || "Gagal membuat akun Ustadz/ah." });
  }
});

app.patch('/api/users/:id', async (req, res) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  if (typeof req.body?.on !== 'boolean') return res.status(400).json({ error: 'Status akses tidak valid.' });
  try {
    const profile = await setUstadzAccountActive(req.params.id, req.body.on, req.auth.institution_id);
    if (!profile) return res.status(404).json({ error: "Akun Ustadz/ah tidak ditemukan di lembaga ini." });
    return res.json({
      id: profile.app_user_id || profile.id,
      n: profile.nama,
      e: profile.username,
      on: profile.aktif,
      t: profile.created_at,
      username: profile.username,
      hasLogin: true,
    });
  } catch (error) {
    console.error("Gagal mengubah akses akun Ustadz/ah:", error);
    return res.status(502).json({ error: 'Gagal mengubah akses akun di Supabase.' });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  if (!['admin', 'developer'].includes(req.auth.role)) return res.status(403).json({ error: 'Khusus admin.' });
  try {
    const profiles = await listUstadzProfiles(req.auth.institution_id);
    if (!profiles.some((profile) => (profile.app_user_id || profile.id) === req.params.id)) {
      return res.status(404).json({ error: "Akun Ustadz/ah tidak ditemukan di lembaga ini." });
    }
    if (hasSetoranPersistenceSettings()) {
      if (!isSetoranPersistenceReady()) {
        return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
      }
      await clearPersistedSantriTeacher(req.params.id, req.auth.institution_id);
    }
    await deleteUstadzAccount(req.params.id, req.auth.institution_id);
    return res.json({ ok: true });
  } catch (error) {
    console.error("Gagal menghapus akun Ustadz/ah:", error);
    return res.status(502).json({ error: "Gagal menghapus akun Ustadz/ah dari Supabase." });
  }
});

app.get('/api/santri', async (req, res, next) => {
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  try {
    const students = await listPersistedSantri(req.auth.institution_id);
    return res.json(req.auth.role === 'ustadz'
      ? students.filter((student) => student.u === req.auth.app_user_id)
      : students);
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
  try {
    const teachers = await listUstadzProfiles(req.auth.institution_id);
    const teacher = teachers.find((profile) => (profile.app_user_id || profile.id) === req.body?.u);
    if (!teacher) return res.status(400).json({ error: "Pilih Ustadz/ah yang terdaftar di lembaga ini." });
    const student = await createPersistedSantri({
      n: name,
      group: typeof req.body?.group === 'string' ? req.body.group.trim() : '',
      gender: req.body.gender,
      u: teacher.app_user_id || teacher.id,
    }, req.auth.institution_id);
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
  try {
    const teachers = await listUstadzProfiles(req.auth.institution_id);
    for (const row of req.body.rows) {
      const name = typeof row?.n === 'string' ? row.n.trim() : '';
      const gender = row?.gender;
      const teacherName = typeof row?.mustami === 'string' ? row.mustami.trim().toLowerCase() : '';
      const teacher = teachers.find((profile) =>
        (profile.app_user_id || profile.id) === row?.u
        || profile.username?.toLowerCase() === teacherName
        || profile.nama.toLowerCase() === teacherName);
      if (name.length < 2 || name.length > 80 || !['Laki-laki', 'Perempuan'].includes(gender) || !teacher) {
        return res.status(400).json({ error: 'Data import tidak valid. Periksa nama, jenis kelamin, dan Ustadz/ah lembaga ini.' });
      }
      students.push({
        n: name,
        group: typeof row.group === 'string' ? row.group.trim() : '',
        gender,
        u: teacher.app_user_id || teacher.id,
      });
    }
    const created = await createPersistedSantriBatch(students, req.auth.institution_id);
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
    const deleted = await deletePersistedSantri(id, req.auth.institution_id);
    if (!deleted) return res.status(404).json({ error: 'Santri tidak ditemukan.' });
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
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "ID santri tidak valid." });
  try {
    if (teacherId) {
      const teachers = await listUstadzProfiles(req.auth.institution_id);
      if (!teachers.some((profile) => (profile.app_user_id || profile.id) === teacherId)) {
        return res.status(400).json({ error: "Ustadz/ah tidak terdaftar di lembaga ini." });
      }
    }
    const updated = await updatePersistedSantri(id, teacherId, req.auth.institution_id);
    if (!updated) return res.status(404).json({ error: 'Santri tidak ditemukan.' });
    return res.json(updated);
  } catch (error) {
    console.error('Gagal mengubah pembimbing santri:', error);
    return res.status(502).json({ error: "Gagal mengubah Ustadz/ah santri di Supabase." });
  }
});

app.get('/api/setoran', async (req, res, next) => {
  if (!hasSetoranPersistenceSettings()) return next();
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  try {
    const [students, rows] = await Promise.all([
      listPersistedSantri(req.auth.institution_id),
      listPersistedSetoran(req.auth.institution_id),
    ]);
    if (req.auth.role === 'ustadz') {
      const ownedIds = new Set(students.filter((student) => student.u === req.auth.app_user_id).map((student) => student.id));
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

  let students;
  try {
    students = await listPersistedSantri(req.auth.institution_id);
  } catch (error) {
    console.error('Gagal memuat santri sebelum menyimpan setoran:', error);
    return res.status(502).json({ error: 'Gagal memuat data santri dari Supabase.' });
  }
  const body = req.body || {};
  const student = students.find((item) => item.id === Number(body.s)
    && (req.auth.role !== 'ustadz' || item.u === req.auth.app_user_id));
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
    return res.status(201).json(await persistSetoran(row, student, req.auth.institution_id));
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
    const availableStudents = await listPersistedSantri(req.auth.institution_id);
    const student = availableStudents.find((item) => item.id === Number(body.s));
    if (!student || (req.auth.role === 'ustadz' && student.u !== req.auth.app_user_id)) {
      return res.status(403).json({ error: 'Santri bukan bagian dari bimbingan Anda.' });
    }
    const existing = (await listPersistedSetoran(req.auth.institution_id)).find((row) => row.id === id);
    if (!existing) return res.status(404).json({ error: 'Setoran tidak ditemukan.' });
    if (req.auth.role === 'ustadz' && !availableStudents.some((item) => item.id === existing.s && item.u === req.auth.app_user_id)) {
      return res.status(404).json({ error: 'Setoran tidak ditemukan.' });
    }
    const updated = await updatePersistedSetoran(id, {
      j: body.j,
      juz: Number(body.juz),
      h: Number(body.h),
      h_akhir: lastPage,
      r: Number(body.r),
      c: body.c || '',
    }, student, req.auth.institution_id);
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
    const students = await listPersistedSantri(req.auth.institution_id);
    const ownedIds = new Set(students
      .filter((student) => req.auth.role !== 'ustadz' || student.u === req.auth.app_user_id)
      .map((student) => student.id));
    const rows = await listPersistedSetoran(req.auth.institution_id);
    const existing = rows.find((row) => row.id === req.params.id);
    if (!existing || (req.auth.role === 'ustadz' && !ownedIds.has(existing.s))) {
      return res.status(404).json({ error: 'Setoran tidak ditemukan.' });
    }
    const deleted = await deletePersistedSetoran(req.params.id, req.auth.institution_id);
    return deleted ? res.json({ ok: true }) : res.status(404).json({ error: 'Setoran tidak ditemukan.' });
  } catch (error) {
    console.error('Gagal menghapus setoran:', error);
    return res.status(502).json({ error: 'Gagal menghapus setoran dari Supabase.' });
  }
});

app.get('/api/ujian', async (req, res) => {
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  try {
    const [students, rows] = await Promise.all([
      listPersistedSantri(req.auth.institution_id),
      listPersistedUjian(req.auth.institution_id),
    ]);
    const studentsById = new Map(students.map((student) => [student.id, student]));
    const visibleRows = rows.flatMap((row) => {
      const student = studentsById.get(row.s);
      if (!student || (req.auth.role === 'ustadz' && student.u !== req.auth.app_user_id)) return [];
      return [{ ...row, nama: student.n }];
    });
    return res.json(visibleRows);
  } catch (error) {
    console.error('Gagal mengambil rekap ujian:', error);
    return res.status(502).json({ error: 'Gagal mengambil rekap ujian dari Supabase.' });
  }
});

app.post('/api/ujian', async (req, res) => {
  if (!isSetoranPersistenceReady()) {
    return res.status(503).json({ error: 'Lengkapi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di konfigurasi server.' });
  }
  const body = req.body || {};
  const examTypes = ["Tasmi'", 'Ujian Kenaikan Juz', 'Ujian Akhir'];
  const parsedDate = typeof body.t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.t)
    ? new Date(`${body.t}T00:00:00Z`)
    : null;
  const validDate = parsedDate && !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === body.t;
  if (!examTypes.includes(body.jn)
    || !validDate
    || !Number.isInteger(Number(body.juz)) || Number(body.juz) < 1 || Number(body.juz) > 30
    || !['Lulus', 'Mengulang'].includes(body.st)) {
    return res.status(400).json({ error: 'Data ujian tidak valid.' });
  }
  try {
    const institutionParams = new URLSearchParams({
      id: `eq.${req.auth.institution_id}`,
      select: 'exam_criteria',
      limit: '1',
    });
    const institutionResult = await supabaseRequest(`institutions?${institutionParams}`);
    const examCriteria = institutionResult.data?.[0]?.exam_criteria || [
      { key: 'kelancaran', label: 'Kelancaran', max: 5 },
      { key: 'tajwid', label: 'Tajwid', max: 5 },
    ];
    const scores = body.criteriaScores && typeof body.criteriaScores === 'object'
      ? body.criteriaScores
      : {};
    for (const criterion of examCriteria) {
      const score = Number(scores[criterion.key]);
      if (!Number.isInteger(score) || score < 0 || score > Number(criterion.max)) {
        return res.status(400).json({ error: `Nilai ${criterion.label} harus 0–${criterion.max}.` });
      }
    }
    const kl = Number.isInteger(Number(scores.kelancaran))
      ? Number(scores.kelancaran)
      : Number(body.kl);
    const tj = Number.isInteger(Number(scores.tajwid))
      ? Number(scores.tajwid)
      : Number(body.tj);
    if (!Number.isInteger(kl) || kl < 0 || kl > 5
      || !Number.isInteger(tj) || tj < 0 || tj > 5) {
      return res.status(400).json({ error: 'Nilai Kelancaran dan Tajwid tidak valid.' });
    }
    const students = await listPersistedSantri(req.auth.institution_id);
    const student = students.find((item) => item.id === Number(body.s)
      && (req.auth.role !== 'ustadz' || item.u === req.auth.app_user_id));
    if (!student) return res.status(403).json({ error: 'Santri bukan bagian dari lembaga atau bimbingan Anda.' });
    const row = await persistUjian({
      s: student.id,
      t: body.t,
      jn: body.jn,
      juz: Number(body.juz),
      kl,
      tj,
      st: body.st,
      criteria_scores: scores,
    }, req.auth.institution_id);
    return res.status(201).json({ ...row, nama: student.n });
  } catch (error) {
    console.error('Gagal menyimpan ujian:', error);
    return res.status(502).json({ error: 'Gagal menyimpan ujian ke Supabase.' });
  }
});

const chatRest = async (env, resource, options = {}) => (await supabaseRequest(resource, {
  method: options.method || 'GET',
  headers: options.headers,
  ...(options.body ? { body: JSON.stringify(options.body) } : {}),
})).data;
app.use('/api', async (req, res, next) => {
  const full = `/api${req.path}`;
  try {
    let result;
    if (full.startsWith('/api/chat/')) result = await chatRoute(req.method, full, req.body, req.auth, process.env, chatRest);
    else if (req.method === 'POST' && full === '/api/assistant') result = await assistantRoute(req.body, req.auth, process.env);
    else return next();
    return res.status(result.status).json(result.body);
  } catch (error) {
    return res.status(error.status || 502).json({ error: error.message || 'Terjadi kesalahan pada backend.' });
  }
});
app.use('/api', (q, r) => { const o = handle(q.method, q.path, q.body, q.auth); r.status(o.status).json(o.body); });
app.listen(process.env.PORT || 4000, () => console.log('API siap di :4000'));
