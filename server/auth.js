import { randomUUID } from 'node:crypto';
import { supabaseRequest } from './persistence.js';

class SupabaseAuthError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function authConfigReady() {
  return ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']
    .every((key) => process.env[key] && !process.env[key].startsWith('PASTE_'));
}

async function authRequest(resource, options = {}) {
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const serviceKey = options.admin ? process.env.SUPABASE_SERVICE_ROLE_KEY : process.env.SUPABASE_ANON_KEY;
  const headers = {
    apikey: serviceKey,
    'Content-Type': 'application/json',
  };
  if (options.accessToken) headers.Authorization = `Bearer ${options.accessToken}`;
  else headers.Authorization = `Bearer ${serviceKey}`;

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
      throw new SupabaseAuthError(response.status, 'Supabase Auth mengirim respons yang tidak dapat dibaca.');
    }
  }
  if (!response.ok) {
    const message = data.msg || data.message || data.error_description || 'Autentikasi gagal.';
    throw new SupabaseAuthError(response.status, message);
  }
  return data;
}

function profileQuery(filters) {
  const params = new URLSearchParams({
    select: 'id,nama,username,email,role,aktif,app_user_id,created_at',
    limit: '1',
    ...filters,
  });
  return `profiles?${params}`;
}

function publicProfile(profile) {
  return {
    id: profile.id,
    nama: profile.nama,
    username: profile.username,
    role: profile.role,
    aktif: profile.aktif,
    app_user_id: profile.app_user_id || profile.id,
  };
}

export async function getProfileById(id) {
  const { data } = await supabaseRequest(profileQuery({ id: `eq.${id}` }));
  return data?.[0] || null;
}

async function getProfileByUsername(username) {
  const normalized = username.trim().toLowerCase();
  const { data } = await supabaseRequest(profileQuery({ username: `eq.${normalized}`, role: 'eq.ustadz' }));
  return data?.[0] || null;
}

export async function listUstadzProfiles() {
  const params = new URLSearchParams({
    select: 'id,nama,username,email,role,aktif,app_user_id,created_at',
    role: 'eq.ustadz',
    order: 'nama.asc',
  });
  const { data } = await supabaseRequest(`profiles?${params}`);
  return data || [];
}

export async function authenticateAccessToken(accessToken) {
  if (!authConfigReady()) throw new SupabaseAuthError(503, 'Login belum dikonfigurasi. Isi kredensial Supabase di .env.');
  const user = await authRequest('user', { accessToken });
  const profile = await getProfileById(user.id);
  if (!profile || !profile.aktif) throw new SupabaseAuthError(403, 'Akun Anda belum diaktifkan. Silakan konfirmasi kepada pihak pondok.');
  return { ...profile, app_user_id: profile.app_user_id || profile.id };
}

export async function login(identifier, password) {
  if (!authConfigReady()) throw new SupabaseAuthError(503, 'Login belum dikonfigurasi. Isi kredensial Supabase di .env.');
  if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim() || !password) {
    throw new SupabaseAuthError(400, 'Masukkan username/email dan password.');
  }

  const loginId = identifier.trim();
  let email = loginId;
  if (!loginId.includes('@')) {
    const profile = await getProfileByUsername(loginId);
    if (!profile) throw new SupabaseAuthError(401, 'Username atau password salah.');
    if (!profile.aktif) throw new SupabaseAuthError(403, 'Akun Anda belum diaktifkan. Silakan konfirmasi kepada pihak pondok.');
    email = profile.email;
  }

  const session = await authRequest('token?grant_type=password', {
    method: 'POST',
    body: { email, password },
  });
  const profile = await getProfileById(session.user.id);
  if (!profile || !profile.aktif) throw new SupabaseAuthError(403, 'Akun Anda belum diaktifkan. Silakan konfirmasi kepada pihak pondok.');
  if (loginId.includes('@') && profile.role === 'ustadz') {
    throw new SupabaseAuthError(403, "Akun Mustami'/ah masuk menggunakan nama sebagai username.");
  }
  if (!loginId.includes('@') && profile.role !== 'ustadz') {
    throw new SupabaseAuthError(403, 'Developer dan admin masuk menggunakan email.');
  }

  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    profile: publicProfile(profile),
  };
}

export async function refreshLoginSession(refreshToken) {
  if (!authConfigReady()) throw new SupabaseAuthError(503, 'Login belum dikonfigurasi. Isi kredensial Supabase di .env.');
  if (typeof refreshToken !== 'string' || !refreshToken) {
    throw new SupabaseAuthError(400, 'Sesi login tidak valid. Silakan masuk kembali.');
  }
  const session = await authRequest('token?grant_type=refresh_token', {
    method: 'POST',
    body: { refresh_token: refreshToken },
  });
  const profile = await getProfileById(session.user.id);
  if (!profile || !profile.aktif) throw new SupabaseAuthError(403, 'Akun Anda belum diaktifkan. Silakan konfirmasi kepada pihak pondok.');
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    profile: publicProfile(profile),
  };
}

export async function createUstadzAccount({ nama, username: inputUsername, password, appUserId }) {
  if (!authConfigReady()) throw new SupabaseAuthError(503, 'Login belum dikonfigurasi. Isi kredensial Supabase di .env.');
  const username = typeof inputUsername === 'string' ? inputUsername.trim().toLowerCase() : '';
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    throw new SupabaseAuthError(400, 'Username harus 3–40 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.');
  }
  const existing = await getProfileByUsername(username);
  if (existing) throw new SupabaseAuthError(409, 'Username tersebut sudah digunakan.');
  if (typeof password !== 'string' || password.length < 8) {
    throw new SupabaseAuthError(400, "Password Mustami'/ah minimal 8 karakter.");
  }

  const email = `ustadz.${randomUUID()}@login.hafalanku.invalid`;
  let createdUser;
  try {
    createdUser = await authRequest('admin/users', {
      method: 'POST',
      admin: true,
      body: {
        email,
        password,
        email_confirm: true,
        user_metadata: { nama: nama.trim(), username },
      },
    });
    const { data } = await supabaseRequest('profiles', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        id: createdUser.id,
        nama: nama.trim(),
        username,
        email,
        role: 'ustadz',
        aktif: true,
        app_user_id: appUserId,
      }),
    });
    return data[0];
  } catch (error) {
    if (createdUser?.id) {
      try {
        await authRequest(`admin/users/${createdUser.id}`, { method: 'DELETE', admin: true });
      } catch (cleanupError) {
        console.error('Gagal membersihkan akun Auth yang profilnya gagal dibuat:', cleanupError);
      }
    }
    throw error;
  }
}

export async function setUstadzAccountActive(appUserId, aktif) {
  const params = new URLSearchParams({ app_user_id: `eq.${appUserId}`, role: 'eq.ustadz' });
  await supabaseRequest(`profiles?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ aktif }),
  });
}

export async function deleteUstadzAccount(appUserId) {
  const params = new URLSearchParams({
    select: 'id',
    app_user_id: `eq.${appUserId}`,
    role: 'eq.ustadz',
    limit: '1',
  });
  const { data } = await supabaseRequest(`profiles?${params}`);
  if (!data?.[0]) return;
  await authRequest(`admin/users/${data[0].id}`, { method: 'DELETE', admin: true });
}

export function isSupabaseAuthReady() {
  return authConfigReady();
}

export function isSupabaseAuthError(error) {
  return error instanceof SupabaseAuthError;
}
