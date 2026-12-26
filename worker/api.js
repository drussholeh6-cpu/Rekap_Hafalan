import { sheetsRoute, sheetsCallback, syncDue } from './sheets.js';
import { chatRoute, assistantRoute, sendResendEmail } from '../server/chat.js';

const JSON_HEADERS = { 'Content-Type': 'application/json; charset=utf-8' };

export async function handleApi(request, env, url) {
  const method = request.method;
  const path = url.pathname;
  let body = {};

  if (method !== 'GET' && method !== 'HEAD') {
    try {
      const rawBody = await request.text();
      body = rawBody.trim() ? JSON.parse(rawBody) : {};
    } catch {
      return json({ error: 'Format JSON tidak valid.' }, 400);
    }
  }

  try {
    if (method === 'GET' && /^\/api\/public\/institutions\/[^/]+$/.test(path)) {
      return await publicInstitution(path.split('/').pop(), env);
    }
    if (method === 'GET' && /^\/api\/public\/institutions\/[^/]+\/manifest\.webmanifest$/.test(path)) {
      return await publicManifest(path.split('/')[4], env);
    }
    if (method === 'POST' && path === '/api/institutions/register') {
      return await registerInstitution(body, env);
    }
    if (method === 'POST' && path === '/api/auth/login') {
      return await loginRoute(body, env);
    }
    if (method === 'POST' && path === '/api/auth/refresh') {
      return await refreshRoute(body, env);
    }
    if (method === 'POST' && path === '/api/auth/activate') {
      const token = authorization(request);
      return await activateRoute(token, body, env);
    }

    if (method === 'GET' && path === '/api/sheets/callback') {
      return await sheetsCallback(request, env, url, rest);
    }

    const auth = await authenticateRequest(request, env);
    if (auth instanceof Response) return auth;

    if (path === '/api/sheets' || path.startsWith('/api/sheets/')) {
      return await sheetsRoute(method, path, auth, env, rest);
    }
    if (path.startsWith('/api/chat/')) {
      const result = await chatRoute(method, path, body, auth, env, rest);
      return json(result.body, result.status);
    }
    if (method === 'POST' && path === '/api/assistant') {
      const result = await assistantRoute(body, auth, env);
      return json(result.body, result.status);
    }
    if (method === 'GET' && path === '/api/auth/me') {
      return json({ profile: publicProfile(auth) });
    }
    if (method === 'GET' && path === '/api/institutions') {
      return await listInstitutions(auth, env);
    }
    if (method === 'PATCH' && /^\/api\/institutions\/[^/]+$/.test(path)) {
      return await patchInstitution(path.split('/').pop(), body, auth, env);
    }
    if (method === 'GET' && path === '/api/institutions/registrations') {
      return await listRegistrations(auth, env);
    }
    if (method === 'PATCH' && /^\/api\/institutions\/registrations\/[^/]+\/reject$/.test(path)) {
      return await rejectRegistration(path.split('/')[4], body, auth, env);
    }
    if (method === 'PATCH' && /^\/api\/institutions\/registrations\/[^/]+\/approve$/.test(path)) {
      return await approveRegistration(path.split('/')[4], auth, env);
    }
    if (method === 'GET' && path === '/api/users') {
      return await listUsers(auth, env);
    }
    if (method === 'POST' && path === '/api/users') {
      return await createUser(body, auth, env);
    }
    if (method === 'PATCH' && /^\/api\/users\/[^/]+$/.test(path)) {
      return await patchUser(path.split('/').pop(), body, auth, env);
    }
    if (method === 'DELETE' && /^\/api\/users\/[^/]+$/.test(path)) {
      return await deleteUser(path.split('/').pop(), auth, env);
    }
    if (method === 'GET' && path === '/api/santri') {
      return await listSantri(auth, env);
    }
    if (method === 'POST' && path === '/api/santri') {
      return await createSantri(body, auth, env);
    }
    if (method === 'POST' && path === '/api/santri/import') {
      return await importSantri(body, auth, env);
    }
    if (method === 'PATCH' && /^\/api\/santri\/[^/]+$/.test(path)) {
      return await patchSantri(path.split('/').pop(), body, auth, env);
    }
    if (method === 'DELETE' && /^\/api\/santri\/[^/]+$/.test(path)) {
      return await deleteSantri(path.split('/').pop(), auth, env);
    }
    if (method === 'GET' && path === '/api/setoran') {
      return await listSetoran(auth, env);
    }
    if (method === 'POST' && path === '/api/setoran') {
      return await createSetoran(body, auth, env);
    }
    if (method === 'PATCH' && /^\/api\/setoran\/[^/]+$/.test(path)) {
      return await patchSetoran(path.split('/').pop(), body, auth, env);
    }
    if (method === 'DELETE' && /^\/api\/setoran\/[^/]+$/.test(path)) {
      return await deleteSetoran(path.split('/').pop(), auth, env);
    }
    if (method === 'GET' && path === '/api/ujian') {
      return await listUjian(auth, env);
    }
    if (method === 'POST' && path === '/api/ujian') {
      return await createUjian(body, auth, env);
    }

    return json({ error: 'Endpoint API tidak ditemukan.' }, 404);
  } catch (error) {
    console.error('Cloudflare API error:', error);
    const status = Number(error.status) || 502;
    return json({ error: error.message || 'Terjadi kesalahan pada backend.' }, status);
  }
}

export const scheduledSync = (env) => syncDue(env, rest);

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS,
  });
}

function authorization(request) {
  return (request.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i)?.[1] || '';
}

function assertConfig(env, requireAnon = true) {
  const keys = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', ...(requireAnon ? ['SUPABASE_ANON_KEY'] : [])];
  if (keys.some((key) => !env[key])) {
    const error = new Error('Konfigurasi Supabase Cloudflare belum lengkap.');
    error.status = 503;
    throw error;
  }
}

async function rest(env, resource, options = {}) {
  assertConfig(env, false);
  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await fetch(`${baseUrl}/rest/v1/${resource}`, {
    method: options.method || 'GET',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Supabase mengirim respons yang tidak dapat dibaca.');
    }
  }
  if (!response.ok) {
    const error = new Error(data?.message || `Supabase HTTP ${response.status}`);
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}

async function authRequest(env, resource, options = {}) {
  assertConfig(env);
  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
  const key = options.admin ? env.SUPABASE_SERVICE_ROLE_KEY : env.SUPABASE_ANON_KEY;
  const headers = {
    apikey: key,
    Authorization: `Bearer ${options.accessToken || key}`,
    'Content-Type': 'application/json',
  };
  const response = await fetch(`${baseUrl}/auth/v1/${resource}`, {
    method: options.method || 'GET',
    headers,
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      const error = new Error('Supabase Auth mengirim respons yang tidak dapat dibaca.');
      error.status = response.status;
      throw error;
    }
  }
  if (!response.ok) {
    const error = new Error(data.msg || data.message || data.error_description || 'Autentikasi gagal.');
    error.status = response.status;
    throw error;
  }
  return data;
}

function profileQuery(filters = {}) {
  const params = new URLSearchParams({
    select: 'id,nama,username,email,role,aktif,app_user_id,institution_id,created_at',
    limit: '1',
    ...filters,
  });
  return `profiles?${params}`;
}

async function getProfileById(env, id) {
  const data = await rest(env, profileQuery({ id: `eq.${id}` }));
  return data?.[0] || null;
}

async function getProfileByUsername(env, username) {
  const data = await rest(env, profileQuery({
    username: `eq.${username.trim().toLowerCase()}`,
    role: 'eq.ustadz',
  }));
  return data?.[0] || null;
}

async function listUstadzProfiles(env, institutionId) {
  const params = new URLSearchParams({
    select: 'id,nama,username,email,role,aktif,app_user_id,institution_id,created_at',
    role: 'eq.ustadz',
    order: 'nama.asc',
  });
  if (institutionId) params.set('institution_id', `eq.${institutionId}`);
  return await rest(env, `profiles?${params}`) || [];
}

function publicProfile(profile) {
  return {
    id: profile.id,
    nama: profile.nama,
    username: profile.username,
    role: profile.role,
    aktif: profile.aktif,
    app_user_id: profile.app_user_id || profile.id,
    institution_id: profile.institution_id,
  };
}

async function authenticateRequest(request, env) {
  const token = authorization(request);
  if (!token) return json({ error: 'Silakan login untuk melanjutkan.' }, 401);
  try {
    const user = await authRequest(env, 'user', { accessToken: token });
    const profile = await getProfileById(env, user.id);
    if (!profile || !profile.aktif) {
      return json({ error: 'Akun Anda belum diaktifkan. Silakan konfirmasi kepada pihak pondok.' }, 403);
    }
    if (!profile.institution_id) {
      return json({ error: 'Akun belum ditautkan ke lembaga.' }, 403);
    }
    return { ...profile, app_user_id: profile.app_user_id || profile.id };
  } catch (error) {
    return json({ error: error.message || 'Sesi tidak valid.' }, error.status || 401);
  }
}

async function loginRoute(body, env) {
  const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
  const password = body?.password;
  if (!identifier || typeof password !== 'string' || !password) {
    return json({ error: 'Masukkan username/email dan password.' }, 400);
  }

  let email = identifier;
  if (!identifier.includes('@')) {
    const profile = await getProfileByUsername(env, identifier);
    if (!profile) return json({ error: 'Username atau password salah.' }, 401);
    if (!profile.aktif) return json({ error: 'Akun Anda belum diaktifkan.' }, 403);
    email = profile.email;
  }

  const session = await authRequest(env, 'token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  });
  const profile = await getProfileById(env, session.user.id);
  if (!profile || !profile.aktif) return json({ error: 'Akun Anda belum diaktifkan.' }, 403);
  if (!profile.institution_id) return json({ error: 'Akun belum ditautkan ke lembaga.' }, 403);
  if (identifier.includes('@') && profile.role === 'ustadz') {
    return json({ error: "Akun Ustadz/ah masuk menggunakan username." }, 403);
  }
  if (!identifier.includes('@') && profile.role !== 'ustadz') {
    return json({ error: 'Developer dan admin masuk menggunakan email.' }, 403);
  }

  if (body.institutionSlug) {
    const institution = await findApprovedInstitution(env, body.institutionSlug);
    if (!institution) return json({ error: 'Link lembaga tidak ditemukan atau belum aktif.' }, 404);
    if (profile.institution_id !== institution.id) {
      return json({ error: 'Akun ini bukan anggota lembaga pada link tersebut.' }, 403);
    }
  }

  return json({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    profile: publicProfile(profile),
  });
}

async function refreshRoute(body, env) {
  if (!body?.refresh_token) return json({ error: 'Sesi login tidak valid.' }, 400);
  const session = await authRequest(env, 'token?grant_type=refresh_token', {
    method: 'POST',
    body: { refresh_token: body.refresh_token },
  });
  const profile = await getProfileById(env, session.user.id);
  if (!profile || !profile.aktif) return json({ error: 'Akun Anda belum diaktifkan.' }, 403);
  return json({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    profile: publicProfile(profile),
  });
}

async function activateRoute(token, body, env) {
  if (!token) return json({ error: 'Tautan aktivasi tidak valid.' }, 401);
  if (typeof body?.password !== 'string' || body.password.length < 8) {
    return json({ error: 'Password minimal 8 karakter.' }, 400);
  }
  const user = await authRequest(env, 'user', { accessToken: token });
  const profile = await getProfileById(env, user.id);
  if (!profile || profile.role !== 'admin' || !profile.institution_id) {
    return json({ error: 'Akun ini tidak memiliki undangan admin lembaga.' }, 403);
  }
  const institutionParams = new URLSearchParams({
    select: 'id',
    id: `eq.${profile.institution_id}`,
    status: 'eq.approved',
    limit: '1',
  });
  const institutions = await rest(env, `institutions?${institutionParams}`);
  if (!institutions?.length) return json({ error: 'Lembaga belum disetujui.' }, 403);
  await authRequest(env, `admin/users/${encodeURIComponent(user.id)}`, {
    method: 'PUT',
    admin: true,
    body: { password: body.password },
  });
  return loginRoute({ identifier: profile.email, password: body.password }, env);
}

async function findApprovedInstitution(env, slug) {
  const params = new URLSearchParams({
    slug: `eq.${slug}`,
    status: 'eq.approved',
    select: 'id,slug,name,dashboard_name,logo_url',
    limit: '1',
  });
  const data = await rest(env, `institutions?${params}`);
  return data?.[0] || null;
}

async function publicInstitution(slug, env) {
  const institution = await findApprovedInstitution(env, decodeURIComponent(slug));
  return institution
    ? json(institution)
    : json({ error: 'Link lembaga tidak ditemukan atau belum aktif.' }, 404);
}

async function publicManifest(slug, env) {
  const institution = await findApprovedInstitution(env, decodeURIComponent(slug));
  if (!institution) return json({ error: 'Link lembaga tidak ditemukan atau belum aktif.' }, 404);
  const name = institution.dashboard_name || institution.name;
  return json({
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
}

async function registerInstitution(body, env) {
  const institutionName = string(body?.institutionName, 3, 100);
  const institutionPhone = string(body?.institutionPhone);
  const dashboardName = typeof body?.dashboardName === 'string' ? body.dashboardName.trim() : '';
  const applicantName = string(body?.applicantName, 2, 100);
  const applicantEmail = typeof body?.applicantEmail === 'string'
    ? body.applicantEmail.trim().toLowerCase()
    : '';
  const applicantPhone = typeof body?.applicantPhone === 'string' ? body.applicantPhone.trim() : '';
  const institutionAddress = typeof body?.institutionAddress === 'string' ? body.institutionAddress.trim() : '';
  if (!institutionName || !/^[+]?[0-9\s()-]{8,25}$/.test(institutionPhone)) {
    return json({ error: 'Nama lembaga atau nomor telepon tidak valid.' }, 400);
  }
  if (dashboardName.length > 60 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicantEmail)
    || !applicantName || (applicantPhone && !/^[+]?[0-9\s()-]{8,25}$/.test(applicantPhone))) {
    return json({ error: 'Data pendaftaran tidak valid.' }, 400);
  }
  const existingParams = new URLSearchParams({
    applicant_email: `eq.${applicantEmail}`,
    status: 'eq.pending',
    limit: '1',
  });
  const pending = await rest(env, `institution_registrations?${existingParams}`);
  if (pending?.length) return json({ error: 'Pendaftaran dengan email ini masih menunggu persetujuan.' }, 409);
  const data = await rest(env, 'institution_registrations', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: {
      institution_name: institutionName,
      institution_phone: institutionPhone,
      institution_address: institutionAddress || null,
      dashboard_name: dashboardName || institutionName,
      applicant_name: applicantName,
      applicant_email: applicantEmail,
      applicant_phone: applicantPhone || null,
      status: 'pending',
    },
  });
  await sendResendEmail(env, {
    to: env.ADMIN_NOTIFICATION_EMAIL,
    subject: 'Pendaftaran lembaga baru',
    text: `Ada pendaftaran lembaga baru: ${institutionName}\nPendaftar: ${applicantName} (${applicantEmail})\n\nBuka website: ${env.APP_URL || 'https://smart-tahfidz.web.id'}`,
  });
  return json({ id: data?.[0]?.id, status: 'pending', message: 'Pendaftaran diterima dan menunggu persetujuan.' }, 201);
}

function string(value, min = 0, max = 500) {
  const result = typeof value === 'string' ? value.trim() : '';
  return result.length >= min && result.length <= max ? result : '';
}

async function listInstitutions(auth, env) {
  if (auth.role === 'developer') {
    return json(await rest(env, 'institutions?select=*&order=name.asc') || []);
  }
  const params = new URLSearchParams({
    select: '*',
    id: `eq.${auth.institution_id}`,
    limit: '1',
  });
  return json(await rest(env, `institutions?${params}`) || []);
}

async function patchInstitution(id, body, auth, env) {
  if (!['admin', 'developer', 'admin_pembantu'].includes(auth.role)) {
    return json({ error: 'Akun Anda tidak dapat mengubah pengaturan lembaga.' }, 403);
  }
  if (auth.role !== 'developer' && id !== auth.institution_id) {
    return json({ error: 'Anda hanya dapat mengubah lembaga sendiri.' }, 403);
  }
  const name = string(body?.name, 3, 100);
  const dashboardName = string(body?.dashboardName, 2, 60);
  if (!name || !dashboardName) return json({ error: 'Nama lembaga atau dashboard tidak valid.' }, 400);
  const teacherLabel = string(body?.teacherLabel, 2, 30);
  if (teacherLabel !== 'Ustadz/ah') {
    return json({ error: 'Nama peran pembimbing tidak valid.' }, 400);
  }
  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  const address = typeof body?.address === 'string' ? body.address.trim() : '';
  const logoUrl = typeof body?.logoUrl === 'string' ? body.logoUrl.trim() : '';
  if (logoUrl && !/^https?:\/\//i.test(logoUrl)) return json({ error: 'Logo harus menggunakan URL http/https.' }, 400);

  let examCriteria;
  if (body?.examCriteria !== undefined) {
    if (!Array.isArray(body.examCriteria) || body.examCriteria.length < 1 || body.examCriteria.length > 20) {
      return json({ error: 'Kriteria penilaian harus berisi 1–20 item.' }, 400);
    }
    const keys = new Set();
    examCriteria = [];
    for (const [index, criterion] of body.examCriteria.entries()) {
      const label = string(criterion?.label, 1, 40);
      const max = Number(criterion?.max);
      const key = typeof criterion?.key === 'string' && criterion.key.trim()
        ? criterion.key.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
        : `kriteria-${index + 1}`;
      if (!label || !Number.isInteger(max) || max < 1 || max > 100 || keys.has(key)) {
        return json({ error: 'Kriteria penilaian tidak valid.' }, 400);
      }
      keys.add(key);
      examCriteria.push({ key, label, max });
    }
  }

  const params = new URLSearchParams({ id: `eq.${id}`, select: '*', limit: '1' });
  const data = await rest(env, `institutions?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: {
      name,
      dashboard_name: dashboardName,
      teacher_label: teacherLabel,
      phone: phone || null,
      address: address || null,
      logo_url: logoUrl || null,
      ...(examCriteria ? { exam_criteria: examCriteria } : {}),
      updated_at: new Date().toISOString(),
    },
  });
  return data?.[0] ? json(data[0]) : json({ error: 'Lembaga tidak ditemukan.' }, 404);
}

async function listRegistrations(auth, env) {
  if (auth.role !== 'developer') return json({ error: 'Khusus superadmin.' }, 403);
  return json(await rest(env, 'institution_registrations?select=*&order=created_at.desc') || []);
}

async function rejectRegistration(id, body, auth, env) {
  if (auth.role !== 'developer') return json({ error: 'Khusus superadmin.' }, 403);
  const reason = string(body?.reason, 3, 500);
  if (!reason) return json({ error: 'Alasan penolakan harus 3–500 karakter.' }, 400);
  const params = new URLSearchParams({ id: `eq.${id}`, status: 'eq.pending', select: '*', limit: '1' });
  const data = await rest(env, `institution_registrations?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: {
      status: 'rejected',
      rejection_reason: reason,
      reviewed_by: auth.id,
      reviewed_at: new Date().toISOString(),
    },
  });
  return data?.[0] ? json(data[0]) : json({ error: 'Pendaftaran tidak ditemukan atau sudah diproses.' }, 404);
}

async function approveRegistration(id, auth, env) {
  if (auth.role !== 'developer') return json({ error: 'Khusus superadmin.' }, 403);
  const params = new URLSearchParams({ id: `eq.${id}`, status: 'eq.pending', select: '*', limit: '1' });
  const registrations = await rest(env, `institution_registrations?${params}`);
  const registration = registrations?.[0];
  if (!registration) return json({ error: 'Pendaftaran tidak ditemukan atau sudah diproses.' }, 404);
  let appUrl;
  try {
    appUrl = new URL(env.PUBLIC_APP_URL || 'https://rekap-hafalan.drussholeh6.workers.dev');
  } catch {
    return json({ error: 'PUBLIC_APP_URL tidak valid.' }, 503);
  }

  const baseSlug = registration.institution_name.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'lembaga';
  let slug = baseSlug;
  for (let suffix = 2; suffix < 100; suffix++) {
    const slugParams = new URLSearchParams({ slug: `eq.${slug}`, select: 'id', limit: '1' });
    const existing = await rest(env, `institutions?${slugParams}`);
    if (!existing?.length) break;
    slug = `${baseSlug}-${suffix}`;
  }

  let institutionId;
  let invitedUserId;
  try {
    const institutions = await rest(env, 'institutions', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        name: registration.institution_name,
        slug,
        dashboard_name: registration.dashboard_name || registration.institution_name,
        phone: registration.institution_phone,
        address: registration.institution_address,
        status: 'approved',
      },
    });
    const institution = institutions?.[0];
    if (!institution) throw new Error('Lembaga baru tidak dikembalikan oleh Supabase.');
    institutionId = institution.id;
    const invite = await inviteAdmin(env, {
      email: registration.applicant_email,
      name: registration.applicant_name,
      institutionId,
      redirectTo: new URL('/', appUrl).toString(),
    });
    invitedUserId = invite.userId;
    await rest(env, `institution_registrations?id=eq.${registration.id}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: {
        status: 'approved',
        institution_id: institutionId,
        reviewed_by: auth.id,
        reviewed_at: new Date().toISOString(),
      },
    });
    return json({ institution, applicant: { email: registration.applicant_email, userId: invitedUserId }, activationEmailSent: true });
  } catch (error) {
    if (institutionId) {
      await rest(env, `institution_registrations?id=eq.${registration.id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: { status: 'pending', institution_id: null, reviewed_by: null, reviewed_at: null },
      }).catch(() => {});
      if (invitedUserId) {
        await authRequest(env, `admin/users/${invitedUserId}`, { method: 'DELETE', admin: true }).catch(() => {});
      }
      await rest(env, `institutions?id=eq.${institutionId}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' },
      }).catch(() => {});
    }
    throw error;
  }
}

async function inviteAdmin(env, { email, name, institutionId, redirectTo }) {
  const normalizedEmail = email.trim().toLowerCase();
  const profiles = await rest(env, `profiles?select=id&email=eq.${encodeURIComponent(normalizedEmail)}&limit=1`);
  if (profiles?.length) {
    const error = new Error('Email tersebut sudah terdaftar sebagai pengguna.');
    error.status = 409;
    throw error;
  }
  const params = new URLSearchParams({ redirect_to: redirectTo });
  const invited = await authRequest(env, `invite?${params}`, {
    method: 'POST',
    admin: true,
    body: { email: normalizedEmail, data: { nama: name, institution_id: institutionId } },
  });
  const userId = invited.user?.id || invited.id;
  if (!userId) throw new Error('Supabase tidak mengembalikan ID akun undangan.');
  try {
    await rest(env, 'profiles', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        id: userId,
        nama: name,
        email: normalizedEmail,
        role: 'admin',
        aktif: true,
        institution_id: institutionId,
        app_user_id: userId,
      },
    });
  } catch (error) {
    await authRequest(env, `admin/users/${userId}`, { method: 'DELETE', admin: true }).catch(() => {});
    throw error;
  }
  return { userId };
}

async function listUsers(auth, env) {
  const profiles = await listUstadzProfiles(env, auth.institution_id);
  const students = await listSantriRows(env, auth.institution_id);
  return json(profiles.map((profile) => {
    const id = profile.app_user_id || profile.id;
    return {
      id,
      n: profile.nama,
      e: profile.username,
      on: profile.aktif,
      t: profile.created_at,
      santri: students.filter((student) => student.pembimbing_ref === id).length,
      username: profile.username,
      hasLogin: true,
    };
  }));
}

async function createUser(body, auth, env) {
  if (!['admin', 'developer'].includes(auth.role)) return json({ error: 'Khusus admin.' }, 403);
  const nama = string(body?.n, 2, 80);
  const username = typeof body?.username === 'string' ? body.username.trim().toLowerCase() : '';
  const password = body?.password;
  if (!nama || !/^[a-z0-9._-]{3,40}$/.test(username)
    || typeof password !== 'string' || password.length < 8) {
    return json({ error: 'Data akun Ustadz/ah tidak valid.' }, 400);
  }
  if (await getProfileByUsername(env, username)) return json({ error: 'Username tersebut sudah digunakan.' }, 409);
  const email = `ustadz.${crypto.randomUUID()}@login.hafalanku.invalid`;
  let createdUser;
  try {
    createdUser = await authRequest(env, 'admin/users', {
      method: 'POST',
      admin: true,
      body: {
        email,
        password,
        email_confirm: true,
        user_metadata: { nama, username },
      },
    });
    const profile = await rest(env, 'profiles', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        id: createdUser.id,
        nama,
        username,
        email,
        role: 'ustadz',
        aktif: true,
        app_user_id: `u-${crypto.randomUUID()}`,
        institution_id: auth.institution_id,
      },
    });
    const row = profile[0];
    return json({
      id: row.app_user_id || row.id,
      n: row.nama,
      e: row.username,
      on: row.aktif,
      t: row.created_at,
      santri: 0,
      username: row.username,
      hasLogin: true,
    }, 201);
  } catch (error) {
    if (createdUser?.id) {
      await authRequest(env, `admin/users/${createdUser.id}`, { method: 'DELETE', admin: true }).catch(() => {});
    }
    throw error;
  }
}

async function patchUser(id, body, auth, env) {
  if (!['admin', 'developer'].includes(auth.role)) return json({ error: 'Khusus admin.' }, 403);
  if (typeof body?.on !== 'boolean') return json({ error: 'Status akses tidak valid.' }, 400);
  const params = new URLSearchParams({
    select: 'id,nama,username,aktif,app_user_id,created_at',
    app_user_id: `eq.${id}`,
    role: 'eq.ustadz',
  });
  params.set('institution_id', `eq.${auth.institution_id}`);
  const data = await rest(env, `profiles?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: { aktif: body.on },
  });
  if (!data?.[0]) return json({ error: 'Akun tidak ditemukan.' }, 404);
  const profile = data[0];
  return json({
    id: profile.app_user_id || profile.id,
    n: profile.nama,
    e: profile.username,
    on: profile.aktif,
    t: profile.created_at,
    username: profile.username,
    hasLogin: true,
  });
}

async function deleteUser(id, auth, env) {
  if (!['admin', 'developer'].includes(auth.role)) return json({ error: 'Khusus admin.' }, 403);
  const profiles = await listUstadzProfiles(env, auth.institution_id);
  const profile = profiles.find((item) => (item.app_user_id || item.id) === id);
  if (!profile) return json({ error: 'Akun tidak ditemukan.' }, 404);
  await rest(env, `santri?pembimbing_ref=eq.${encodeURIComponent(id)}&institution_id=eq.${auth.institution_id}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: { pembimbing_ref: null },
  });
  await authRequest(env, `admin/users/${profile.id}`, { method: 'DELETE', admin: true });
  return json({ ok: true });
}

async function listSantriRows(env, institutionId) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const params = new URLSearchParams({
      select: 'id,nama,kelompok,jenis_kelamin,pembimbing_ref',
      order: 'nama.asc',
      limit: '1000',
      offset: String(offset),
    });
    if (institutionId) params.set('institution_id', `eq.${institutionId}`);
    const page = await rest(env, `santri?${params}`) || [];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

function mapSantri(row) {
  return {
    id: Number(row.id),
    n: row.nama,
    group: row.kelompok || '',
    gender: row.jenis_kelamin,
    u: row.pembimbing_ref,
  };
}

async function listSantri(auth, env) {
  const rows = await listSantriRows(env, auth.institution_id);
  const visible = auth.role === 'ustadz'
    ? rows.filter((row) => row.pembimbing_ref === auth.app_user_id)
    : rows;
  return json(visible.map(mapSantri));
}

async function createSantri(body, auth, env) {
  if (!['admin', 'developer'].includes(auth.role)) return json({ error: 'Khusus admin.' }, 403);
  const name = string(body?.n, 2, 80);
  if (!name || !['Laki-laki', 'Perempuan'].includes(body?.gender)) {
    return json({ error: 'Nama atau jenis kelamin santri tidak valid.' }, 400);
  }
  const teachers = await listUstadzProfiles(env, auth.institution_id);
  const teacher = teachers.find((item) => (item.app_user_id || item.id) === body?.u);
  if (!teacher) return json({ error: "Pilih Ustadz/ah yang terdaftar." }, 400);
  const data = await rest(env, 'santri', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: {
      nama: name,
      kelompok: typeof body?.group === 'string' ? body.group.trim() : '',
      jenis_kelamin: body.gender,
      pembimbing_ref: teacher.app_user_id || teacher.id,
      institution_id: auth.institution_id,
    },
  });
  return json(mapSantri(data[0]), 201);
}

async function importSantri(body, auth, env) {
  if (!['admin', 'developer'].includes(auth.role)) return json({ error: 'Khusus admin.' }, 403);
  if (!Array.isArray(body?.rows) || !body.rows.length) return json({ error: 'Pilih data santri yang valid.' }, 400);
  const teachers = await listUstadzProfiles(env, auth.institution_id);
  const rows = [];
  for (const row of body.rows) {
    const name = string(row?.n, 2, 80);
    const teacherName = typeof row?.mustami === 'string' ? row.mustami.trim().toLowerCase() : '';
    const teacher = teachers.find((item) =>
      (item.app_user_id || item.id) === row?.u
      || item.username?.toLowerCase() === teacherName
      || item.nama.toLowerCase() === teacherName);
    if (!name || !['Laki-laki', 'Perempuan'].includes(row?.gender) || !teacher) {
      return json({ error: 'Data import tidak valid.' }, 400);
    }
    rows.push({
      nama: name,
      kelompok: typeof row.group === 'string' ? row.group.trim() : '',
      jenis_kelamin: row.gender,
      pembimbing_ref: teacher.app_user_id || teacher.id,
      institution_id: auth.institution_id,
    });
  }
  const data = await rest(env, 'santri', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: rows,
  });
  return json({ inserted: data?.length || 0 });
}

async function patchSantri(id, body, auth, env) {
  if (!['admin', 'developer'].includes(auth.role)) return json({ error: 'Khusus admin.' }, 403);
  const santriId = Number(id);
  if (!Number.isSafeInteger(santriId) || santriId < 1) return json({ error: 'ID santri tidak valid.' }, 400);
  const teacherId = body?.u || null;
  if (teacherId) {
    const teachers = await listUstadzProfiles(env, auth.institution_id);
    if (!teachers.some((item) => (item.app_user_id || item.id) === teacherId)) {
      return json({ error: "Ustadz/ah tidak terdaftar." }, 400);
    }
  }
  const params = new URLSearchParams({
    id: `eq.${santriId}`,
    institution_id: `eq.${auth.institution_id}`,
    select: 'id,nama,kelompok,jenis_kelamin,pembimbing_ref',
  });
  const data = await rest(env, `santri?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: { pembimbing_ref: teacherId },
  });
  return data?.[0] ? json(mapSantri(data[0])) : json({ error: 'Santri tidak ditemukan.' }, 404);
}

async function deleteSantri(id, auth, env) {
  if (!['admin', 'developer'].includes(auth.role)) return json({ error: 'Khusus admin.' }, 403);
  const santriId = Number(id);
  if (!Number.isSafeInteger(santriId) || santriId < 1) return json({ error: 'ID santri tidak valid.' }, 400);
  const params = new URLSearchParams({
    id: `eq.${santriId}`,
    institution_id: `eq.${auth.institution_id}`,
    select: 'id',
  });
  const data = await rest(env, `santri?${params}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  return data?.length ? json({ ok: true }) : json({ error: 'Santri tidak ditemukan.' }, 404);
}

async function listSetoranRows(env, institutionId) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const params = new URLSearchParams({
      select: 'id,santri_id,santri_nama,t,j,juz,h,h_akhir,r,c,apps_script_synced_at',
      order: 't.desc',
      limit: '1000',
      offset: String(offset),
    });
    params.set('institution_id', `eq.${institutionId}`);
    const page = await rest(env, `setoran?${params}`) || [];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

function mapSetoran(row) {
  return {
    id: row.id,
    s: row.santri_id,
    t: row.t,
    j: row.j,
    juz: row.juz,
    h: row.h,
    h_akhir: row.h_akhir ?? row.h,
    r: row.r,
    c: row.c,
    nama: row.santri_nama,
    appsScriptSynced: Boolean(row.apps_script_synced_at),
  };
}

async function listSetoran(auth, env) {
  const [students, rows] = await Promise.all([
    listSantriRows(env, auth.institution_id),
    listSetoranRows(env, auth.institution_id),
  ]);
  if (auth.role === 'ustadz') {
    const owned = new Set(students.filter((item) => item.pembimbing_ref === auth.app_user_id).map((item) => item.id));
    return json(rows.filter((row) => owned.has(row.santri_id)).map(mapSetoran));
  }
  return json(rows.map(mapSetoran));
}

function validSetoran(body) {
  const lastPage = body?.h_akhir == null ? Number(body?.h) : Number(body.h_akhir);
  return ['Ziyadah', 'Murajaah'].includes(body?.j)
    && Number.isInteger(Number(body?.juz)) && Number(body.juz) >= 1 && Number(body.juz) <= 30
    && Number.isInteger(Number(body?.h)) && Number(body.h) >= 1 && Number(body.h) <= 20
    && Number.isInteger(lastPage) && lastPage >= Number(body.h) && lastPage <= 20
    && Number.isInteger(Number(body?.r)) && Number(body.r) >= 1 && Number(body.r) <= 5
    && (body?.c == null || typeof body.c === 'string');
}

async function createSetoran(body, auth, env) {
  if (!validSetoran(body)) return json({ error: 'Data setoran tidak valid.' }, 400);
  const students = await listSantriRows(env, auth.institution_id);
  const student = students.find((item) => item.id === Number(body.s)
    && (auth.role !== 'ustadz' || item.pembimbing_ref === auth.app_user_id));
  if (!student) return json({ error: 'Santri bukan bagian dari bimbingan Anda.' }, 403);
  const row = {
    id: crypto.randomUUID(),
    santri_id: student.id,
    santri_nama: student.nama,
    t: new Date().toISOString(),
    j: body.j,
    juz: Number(body.juz),
    h: Number(body.h),
    h_akhir: body.h_akhir == null ? Number(body.h) : Number(body.h_akhir),
    r: Number(body.r),
    c: body.c || '',
    institution_id: auth.institution_id,
  };
  await rest(env, 'setoran', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: row,
  });
  return json(mapSetoran(row), 201);
}

async function patchSetoran(id, body, auth, env) {
  if (!validSetoran(body)) return json({ error: 'Data setoran tidak valid.' }, 400);
  const students = await listSantriRows(env, auth.institution_id);
  const student = students.find((item) => item.id === Number(body.s)
    && (auth.role !== 'ustadz' || item.pembimbing_ref === auth.app_user_id));
  if (!student) return json({ error: 'Santri bukan bagian dari bimbingan Anda.' }, 403);
  const params = new URLSearchParams({
    id: `eq.${id}`,
    institution_id: `eq.${auth.institution_id}`,
    select: '*',
  });
  const data = await rest(env, `setoran?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: {
      santri_id: student.id,
      santri_nama: student.nama,
      j: body.j,
      juz: Number(body.juz),
      h: Number(body.h),
      h_akhir: body.h_akhir == null ? Number(body.h) : Number(body.h_akhir),
      r: Number(body.r),
      c: body.c || '',
      apps_script_synced_at: null,
      created_at: new Date().toISOString(),
    },
  });
  return data?.[0] ? json(mapSetoran(data[0])) : json({ error: 'Setoran tidak ditemukan.' }, 404);
}

async function deleteSetoran(id, auth, env) {
  const rows = await listSetoranRows(env, auth.institution_id);
  const existing = rows.find((row) => row.id === id);
  if (!existing) return json({ error: 'Setoran tidak ditemukan.' }, 404);
  if (auth.role === 'ustadz') {
    const students = await listSantriRows(env, auth.institution_id);
    if (!students.some((item) => item.id === existing.santri_id && item.pembimbing_ref === auth.app_user_id)) {
      return json({ error: 'Setoran tidak ditemukan.' }, 404);
    }
  }
  const params = new URLSearchParams({
    id: `eq.${id}`,
    institution_id: `eq.${auth.institution_id}`,
    select: 'id',
  });
  const data = await rest(env, `setoran?${params}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  return data?.length ? json({ ok: true }) : json({ error: 'Setoran tidak ditemukan.' }, 404);
}

async function listUjianRows(env, institutionId) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const params = new URLSearchParams({
      select: 'id,santri_id,t,jn,juz,kl,tj,st,criteria_scores',
      order: 't.desc',
      limit: '1000',
      offset: String(offset),
    });
    params.set('institution_id', `eq.${institutionId}`);
    const page = await rest(env, `ujian?${params}`) || [];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

async function listUjian(auth, env) {
  const [students, rows] = await Promise.all([
    listSantriRows(env, auth.institution_id),
    listUjianRows(env, auth.institution_id),
  ]);
  const studentsById = new Map(students.map((item) => [item.id, item]));
  return json(rows.flatMap((row) => {
    const student = studentsById.get(row.santri_id);
    if (!student || (auth.role === 'ustadz' && student.pembimbing_ref !== auth.app_user_id)) return [];
    return [{ ...row, s: row.santri_id, nama: student.nama, criteria_scores: row.criteria_scores || {} }];
  }));
}

async function createUjian(body, auth, env) {
  const examTypes = ["Tasmi'", 'Ujian Kenaikan Juz', 'Ujian Akhir'];
  const parsedDate = typeof body?.t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.t)
    ? new Date(`${body.t}T00:00:00Z`)
    : null;
  if (!examTypes.includes(body?.jn)
    || !parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== body.t
    || !Number.isInteger(Number(body?.juz)) || Number(body.juz) < 1 || Number(body.juz) > 30
    || !['Lulus', 'Mengulang'].includes(body?.st)) {
    return json({ error: 'Data ujian tidak valid.' }, 400);
  }
  const institutionParams = new URLSearchParams({
    id: `eq.${auth.institution_id}`,
    select: 'exam_criteria',
    limit: '1',
  });
  const institutions = await rest(env, `institutions?${institutionParams}`);
  const criteria = institutions?.[0]?.exam_criteria || [
    { key: 'kelancaran', label: 'Kelancaran', max: 5 },
    { key: 'tajwid', label: 'Tajwid', max: 5 },
  ];
  const scores = body.criteriaScores && typeof body.criteriaScores === 'object' ? body.criteriaScores : {};
  for (const criterion of criteria) {
    const score = Number(scores[criterion.key]);
    if (!Number.isInteger(score) || score < 0 || score > Number(criterion.max)) {
      return json({ error: `Nilai ${criterion.label} harus 0–${criterion.max}.` }, 400);
    }
  }
  const kl = Number.isInteger(Number(scores.kelancaran)) ? Number(scores.kelancaran) : Number(body.kl);
  const tj = Number.isInteger(Number(scores.tajwid)) ? Number(scores.tajwid) : Number(body.tj);
  if (!Number.isInteger(kl) || kl < 0 || kl > 5 || !Number.isInteger(tj) || tj < 0 || tj > 5) {
    return json({ error: 'Nilai Kelancaran dan Tajwid tidak valid.' }, 400);
  }
  const students = await listSantriRows(env, auth.institution_id);
  const student = students.find((item) => item.id === Number(body.s)
    && (auth.role !== 'ustadz' || item.pembimbing_ref === auth.app_user_id));
  if (!student) return json({ error: 'Santri bukan bagian dari lembaga atau bimbingan Anda.' }, 403);
  const data = await rest(env, 'ujian', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: {
      santri_id: student.id,
      t: body.t,
      jn: body.jn,
      juz: Number(body.juz),
      kl,
      tj,
      st: body.st,
      institution_id: auth.institution_id,
      criteria_scores: scores,
    },
  });
  const row = data[0];
  return json({
    id: row.id,
    s: row.santri_id,
    t: row.t,
    jn: row.jn,
    juz: row.juz,
    kl: row.kl,
    tj: row.tj,
    st: row.st,
    criteria_scores: row.criteria_scores || {},
    nama: student.nama,
  }, 201);
}
