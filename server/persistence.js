const SETORAN_PAGE_SIZE = 1000;
const SANTRI_PAGE_SIZE = 1000;
const UJIAN_PAGE_SIZE = 1000;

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

export async function listPersistedSantri(institutionId) {
  const rows = [];
  for (let offset = 0; ; offset += SANTRI_PAGE_SIZE) {
    const params = new URLSearchParams({
      select: 'id,nama,kelompok,jenis_kelamin,pembimbing_ref',
      order: 'nama.asc',
      limit: String(SANTRI_PAGE_SIZE),
      offset: String(offset),
    });
    if (institutionId) params.set('institution_id', `eq.${institutionId}`);
    const { data } = await supabaseRequest(`santri?${params}`);
    const page = data || [];
    rows.push(...page);
    if (page.length < SANTRI_PAGE_SIZE) break;
  }
  return rows.map(mapSantriToApp);
}

export async function createPersistedSantri(student, institutionId) {
  const { data } = await supabaseRequest('santri', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      nama: student.n,
      kelompok: student.group || '',
      jenis_kelamin: student.gender,
      pembimbing_ref: student.u,
      institution_id: institutionId,
    }),
  });
  if (!data?.[0]) throw new Error('Supabase tidak mengembalikan santri yang dibuat.');
  return mapSantriToApp(data[0]);
}

export async function createPersistedSantriBatch(students, institutionId) {
  if (!students.length) return [];
  const { data } = await supabaseRequest('santri', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(students.map((student) => ({
      nama: student.n,
      kelompok: student.group || '',
      jenis_kelamin: student.gender,
      pembimbing_ref: student.u,
      institution_id: institutionId,
    }))),
  });
  return (data || []).map(mapSantriToApp);
}

export async function updatePersistedSantri(id, teacherId, institutionId) {
  const params = new URLSearchParams({ id: `eq.${id}`, select: 'id,nama,kelompok,jenis_kelamin,pembimbing_ref' });
  if (institutionId) params.set('institution_id', `eq.${institutionId}`);
  const { data } = await supabaseRequest(`santri?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ pembimbing_ref: teacherId }),
  });
  return data?.[0] ? mapSantriToApp(data[0]) : null;
}

export async function clearPersistedSantriTeacher(teacherId, institutionId) {
  const params = new URLSearchParams({ pembimbing_ref: `eq.${teacherId}` });
  if (institutionId) params.set('institution_id', `eq.${institutionId}`);
  await supabaseRequest(`santri?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ pembimbing_ref: null }),
  });
}

export async function deletePersistedSantri(id, institutionId) {
  const params = new URLSearchParams({ id: `eq.${id}`, select: 'id' });
  if (institutionId) params.set('institution_id', `eq.${institutionId}`);
  const { data } = await supabaseRequest(`santri?${params}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  return Boolean(data?.length);
}

export async function listPersistedSetoran(institutionId) {
  const rows = [];
  for (let offset = 0; ; offset += SETORAN_PAGE_SIZE) {
    const params = new URLSearchParams({
      select: 'id,santri_id,santri_nama,t,j,juz,h,h_akhir,r,c,apps_script_synced_at',
      order: 't.desc',
      limit: String(SETORAN_PAGE_SIZE),
      offset: String(offset),
    });
    if (institutionId) params.set('institution_id', `eq.${institutionId}`);
    const result = await supabaseRequest(`setoran?${params}`);
    const page = result.data || [];
    rows.push(...page);
    if (page.length < SETORAN_PAGE_SIZE) break;
  }
  return rows.map(mapSetoranToApp);
}

export async function listPersistedUjian(institutionId) {
  const rows = [];
  for (let offset = 0; ; offset += UJIAN_PAGE_SIZE) {
    const params = new URLSearchParams({
      select: 'id,santri_id,t,jn,juz,kl,tj,st,criteria_scores',
      order: 't.desc',
      limit: String(UJIAN_PAGE_SIZE),
      offset: String(offset),
    });
    if (institutionId) params.set('institution_id', `eq.${institutionId}`);
    const { data } = await supabaseRequest(`ujian?${params}`);
    const page = data || [];
    rows.push(...page);
    if (page.length < UJIAN_PAGE_SIZE) break;
  }
  return rows.map((row) => ({
    id: row.id,
    s: row.santri_id,
    t: row.t,
    jn: row.jn,
    juz: row.juz,
    kl: row.kl,
    tj: row.tj,
    st: row.st,
    criteria_scores: row.criteria_scores || {},
  }));
}

export async function persistUjian(row, institutionId) {
  const { data } = await supabaseRequest('ujian', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      santri_id: row.s,
      t: row.t,
      jn: row.jn,
      juz: row.juz,
      kl: row.kl,
      tj: row.tj,
      st: row.st,
      institution_id: institutionId,
      criteria_scores: row.criteria_scores || {},
    }),
  });
  if (!data?.[0]) throw new Error('Supabase tidak mengembalikan ujian yang dibuat.');
  return {
    id: data[0].id,
    s: data[0].santri_id,
    t: data[0].t,
    jn: data[0].jn,
    juz: data[0].juz,
    kl: data[0].kl,
    tj: data[0].tj,
    st: data[0].st,
    criteria_scores: data[0].criteria_scores || {},
  };
}

export async function persistSetoran(row, student, institutionId) {
  await supabaseRequest('santri?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      id: student.id,
      nama: student.n,
      kelompok: student.group ?? student.k ?? '',
      jenis_kelamin: student.gender || null,
      pembimbing_ref: student.u || null,
      institution_id: institutionId,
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
    institution_id: institutionId,
  };
  await supabaseRequest('setoran?on_conflict=id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(record),
  });

  return { ...row, appsScriptSynced: false };
}

export async function updatePersistedSetoran(id, row, student, institutionId) {
  const params = new URLSearchParams({ id: `eq.${id}`, select: '*' });
  if (institutionId) params.set('institution_id', `eq.${institutionId}`);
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
      institution_id: institutionId,
      apps_script_synced_at: null,
      created_at: new Date().toISOString(),
    }),
  });
  return data?.[0] ? mapSetoranToApp(data[0]) : null;
}

export async function deletePersistedSetoran(id, institutionId) {
  const params = new URLSearchParams({ id: `eq.${id}`, select: 'id' });
  if (institutionId) params.set('institution_id', `eq.${institutionId}`);
  const { data } = await supabaseRequest(`setoran?${params}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=representation' },
  });
  return Boolean(data?.length);
}
