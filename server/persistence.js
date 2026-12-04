const SETORAN_PAGE_SIZE = 1000;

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
    throw new Error(`Supabase mengembalikan HTTP ${response.status}${detail}`);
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
    r: row.r,
    c: row.c,
    nama: row.santri_nama,
    appsScriptSynced: Boolean(row.apps_script_synced_at),
  };
}

export async function listPersistedSetoran() {
  const rows = [];
  for (let offset = 0; ; offset += SETORAN_PAGE_SIZE) {
    const params = new URLSearchParams({
      select: 'id,santri_id,santri_nama,t,j,juz,h,r,c,apps_script_synced_at',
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
