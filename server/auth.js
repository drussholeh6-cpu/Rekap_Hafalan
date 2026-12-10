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
    select: 'id,nama,username,email,role,aktif,app_user_id,institution_id,created_at',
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
    institution_id: profile.institution_id,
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

export async function listUstadzProfiles(institutionId) {
  const params = new URLSearchParams({
    select: 'id,nama,username,email,role,aktif,app_user_id,institution_id,created_at',
    role: 'eq.ustadz',
    order: 'nama.asc',
  });
  if (institutionId) params.set('institution_id', `eq.${institutionId}`);
  const { data } = await supabaseRequest(`profiles?${params}`);
  return data || [];
}

export async function authenticateAccessToken(accessToken) {
  if (!authConfigReady()) throw new SupabaseAuthError(503, 'Login belum dikonfigurasi. Isi kredensial Supabase di .env.');
  const user = await authRequest('user', { accessToken });
  const profile = await getProfileById(user.id);
  if (!profile || !profile.aktif) throw new SupabaseAuthError(403, 'Akun Anda belum diaktifkan. Silakan konfirmasi kepada pihak pondok.');
  if (!profile.institution_id) throw new SupabaseAuthError(403, 'Akun belum ditautkan ke lembaga. Minta superadmin memperbaiki profil.');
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
  if (!profile.institution_id) throw new SupabaseAuthError(403, 'Akun belum ditautkan ke lembaga. Minta superadmin memperbaiki profil.');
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
  if (!profile.institution_id) throw new SupabaseAuthError(403, 'Akun belum ditautkan ke lembaga. Minta superadmin memperbaiki profil.');
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
    profile: publicProfile(profile),
  };
}

export async function inviteInstitutionAdmin({ email, name, institutionId, redirectTo }) {
  if (!authConfigReady()) throw new SupabaseAuthError(503, 'Login belum dikonfigurasi. Isi kredensial Supabase di .env.');
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new SupabaseAuthError(400, 'Email admin tidak valid.');
  }
  if (!normalizedName || !institutionId || !redirectTo) {
    throw new SupabaseAuthError(400, 'Data undangan admin tidak lengkap.');
  }

  const existingProfileParams = new URLSearchParams({
    select: 'id',
    email: `eq.${normalizedEmail}`,
    limit: '1',
  });
  const { data: existingProfiles } = await supabaseRequest(`profiles?${existingProfileParams}`);
  if (existingProfiles?.length) throw new SupabaseAuthError(409, 'Email tersebut sudah terdaftar sebagai pengguna.');

  const inviteParams = new URLSearchParams({ redirect_to: redirectTo });
  const invitedUser = await authRequest(`invite?${inviteParams}`, {
    method: 'POST',
    admin: true,
    body: {
      email: normalizedEmail,
      data: { nama: normalizedName, institution_id: institutionId },
    },
  });
  const userId = invitedUser.user?.id || invitedUser.id;
  if (!userId) throw new Error('Supabase tidak mengembalikan ID akun undangan.');

  try {
    await supabaseRequest('profiles', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        id: userId,
        nama: normalizedName,
        email: normalizedEmail,
        role: 'admin',
        aktif: true,
        institution_id: institutionId,
        app_user_id: userId,
      }),
    });
  } catch (error) {
    try {
      await authRequest(`admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE', admin: true });
    } catch (cleanupError) {
      console.error('Gagal membersihkan akun undangan yang profilnya gagal dibuat:', cleanupError);
    }
    throw error;
  }

  return { userId };
}

export async function activateInvitedAdmin(accessToken, password) {
  if (!authConfigReady()) throw new SupabaseAuthError(503, 'Login belum dikonfigurasi. Isi kredensial Supabase di .env.');
  if (typeof password !== 'string' || password.length < 8) {
    throw new SupabaseAuthError(400, 'Password minimal 8 karakter.');
  }
  if (typeof accessToken !== 'string' || !accessToken) {
    throw new SupabaseAuthError(401, 'Tautan aktivasi tidak valid atau sudah kedaluwarsa.');
  }

  const user = await authRequest('user', { accessToken });
  const profile = await getProfileById(user.id);
  if (!profile || !profile.aktif || profile.role !== 'admin' || !profile.institution_id) {
    throw new SupabaseAuthError(403, 'Akun ini tidak memiliki undangan admin lembaga yang aktif.');
  }
  const institutionParams = new URLSearchParams({
    select: 'id',
    id: `eq.${profile.institution_id}`,
    status: 'eq.approved',
    limit: '1',
  });
  const { data: institutions } = await supabaseRequest(`institutions?${institutionParams}`);
  if (!institutions?.length) throw new SupabaseAuthError(403, 'Lembaga belum disetujui atau sudah dinonaktifkan.');

  await authRequest(`admin/users/${encodeURIComponent(user.id)}`, {
    method: 'PUT',
    admin: true,
    body: { password },
  });
  return login(profile.email, password);
}

export async function deleteInvitedInstitutionAdmin(userId) {
  if (!userId) return;
  await authRequest(`admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE', admin: true });
}

export async function createUstadzAccount({ nama, username: inputUsername, password, appUserId, institutionId }) {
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
        institution_id: institutionId,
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

export async function setUstadzAccountActive(appUserId, aktif, institutionId) {
  const params = new URLSearchParams({
    select: 'id,nama,username,aktif,app_user_id,created_at',
    app_user_id: `eq.${appUserId}`,
    role: 'eq.ustadz',
  });
  if (institutionId) params.set('institution_id', `eq.${institutionId}`);
  const { data } = await supabaseRequest(`profiles?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ aktif }),
  });
  return data?.[0] || null;
}

export async function deleteUstadzAccount(appUserId, institutionId) {
  const params = new URLSearchParams({
    select: 'id',
    app_user_id: `eq.${appUserId}`,
    role: 'eq.ustadz',
    limit: '1',
  });
  if (institutionId) params.set('institution_id', `eq.${institutionId}`);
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
