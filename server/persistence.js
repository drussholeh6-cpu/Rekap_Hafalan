const SETORAN_PAGE_SIZE = 1000;
const SANTRI_PAGE_SIZE = 1000;

const valueIsConfigured = (value) => Boolean(value && !value.startsWith('PASTE_'));

export function hasSetoranPersistenceSettings() {
  return ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']
    .some((key) => valueIsConfigured(process.env[key]));
}

export function isSetoranPersistenceReady() {
  return ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']
    .every((key) => valueIsConfigured(process.env[key]));
}

export async function supabaseRequest(resource, options = {}) {
  const baseUrl = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const response = await fetch(`${baseUrl}/rest/v1/${resource}`, {
    ...options,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  const body = await response.text();
  let data = null;
  if (body) {
    try {
      data = JSON.parse(body);
    } catch {
      throw new Error('Supabase mengirim respons yang tidak dapat dibaca.');
    }
  }
  if (!response.ok) {
    const detail = data && typeof data.message === 'string' ? `: ${data.message}` : '';
    const error = new Error(`Supabase mengembalikan HTTP ${response.status}${detail}`);
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return { data, headers: response.headers };
}

function mapSetoranToApp(row) {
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

function mapSantriToApp(row) {
  return {
    id: Number(row.id),
    n: row.nama,
    group: row.kelompok || '',
    gender: row.jenis_kelamin,
    u: row.pembimbing_ref,
  };
}

export async function listPersistedSantri() {
  const rows = [];
  for (let offset = 0; ; offset += SANTRI_PAGE_SIZE) {
    const params = new URLSearchParams({
      select: 'id,nama,kelompok,jenis_kelamin,pembimbing_ref',
      order: 'nama.asc',
      limit: String(SANTRI_PAGE_SIZE),
      offset: String(offset),
    });
    const { data } = await supabaseRequest(`santri?${params}`);
    const page = data || [];
    rows.push(...page);
    if (page.length < SANTRI_PAGE_SIZE) break;
  }
  return rows.map(mapSantriToApp);
}

export async function createPersistedSantri(student) {
  const { data } = await supabaseRequest('santri', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      nama: student.n,
      kelompok: student.group || '',
      jenis_kelamin: student.gender,
      pembimbing_ref: student.u,
    }),
  });
  if (!data?.[0]) throw new Error('Supabase tidak mengembalikan santri yang dibuat.');
  return mapSantriToApp(data[0]);
}

export async function createPersistedSantriBatch(students) {
  if (!students.length) return [];
  const { data } = await supabaseRequest('santri', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(students.map((student) => ({
      nama: student.n,
      kelompok: student.group || '',
      jenis_kelamin: student.gender,
      pembimbing_ref: student.u,
    }))),
  });
  return (data || []).map(mapSantriToApp);
}

export async function updatePersistedSantri(id, teacherId) {
  const params = new URLSearchParams({ id: `eq.${id}`, select: 'id,nama,kelompok,jenis_kelamin,pembimbing_ref' });
  const { data } = await supabaseRequest(`santri?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ pembimbing_ref: teacherId }),
  });
  return data?.[0] ? mapSantriToApp(data[0]) : null;
}

export async function deletePersistedSantri(id) {
  const params = new URLSearchParams({ id: `eq.${id}`, select: 'id' });
  const { data } = await supabaseRequest(`santri?${params}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  return Boolean(data?.length);
}

export async function listPersistedSetoran() {
  const rows = [];
  for (let offset = 0; ; offset += SETORAN_PAGE_SIZE) {
    const params = new URLSearchParams({
      select: 'id,santri_id,santri_nama,t,j,juz,h,h_akhir,r,c,apps_script_synced_at',
      order: 't.desc',
      limit: String(SETORAN_PAGE_SIZE),
      offset: String(offset),
    });
    const result = await supabaseRequest(`setoran?${params}`);
    const page = result.data || [];
    rows.push(...page);
    if (page.length < SETORAN_PAGE_SIZE) break;
  }
  return rows.map(mapSetoranToApp);
}

export async function persistSetoran(row, student) {
  await supabaseRequest('santri?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: student.id,
      nama: student.n,
      kelompok: student.group ?? student.k ?? '',
      jenis_kelamin: student.gender || null,
      pembimbing_ref: student.u || null,
    }),
  });

  const record = {
    id: row.id,
    santri_id: student.id,
    santri_nama: student.n,
    t: row.t,
    j: row.j,
    juz: row.juz,
    h: row.h,
    h_akhir: row.h_akhir ?? row.h,
    r: row.r,
    c: row.c || '',
  };
  await supabaseRequest('setoran?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(record),
  });

  return { ...row, appsScriptSynced: false };
}

export async function updatePersistedSetoran(id, row, student) {
  const params = new URLSearchParams({ id: `eq.${id}`, select: '*' });
  const { data } = await supabaseRequest(`setoran?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      santri_id: student.id,
      santri_nama: student.n,
      j: row.j,
      juz: row.juz,
      h: row.h,
      h_akhir: row.h_akhir,
      r: row.r,
      c: row.c || '',
      apps_script_synced_at: null,
      created_at: new Date().toISOString(),
    }),
  });
  return data?.[0] ? mapSetoranToApp(data[0]) : null;
}

export async function deletePersistedSetoran(id) {
  const params = new URLSearchParams({ id: `eq.${id}`, select: 'id' });
  const { data } = await supabaseRequest(`setoran?${params}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  return Boolean(data?.length);
}
