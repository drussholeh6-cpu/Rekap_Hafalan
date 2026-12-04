const SETORAN_PAGE_SIZE = 1000;
const APPS_SCRIPT_BATCH_SIZE = 200;

const valueIsConfigured = (value) => Boolean(value && !value.startsWith('PASTE_'));

export function hasSetoranPersistenceSettings() {
  return ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'APPS_SCRIPT_URL', 'APPS_SCRIPT_TOKEN']
    .some((key) => valueIsConfigured(process.env[key]));
}

export function isSetoranPersistenceReady() {
  return ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'APPS_SCRIPT_URL', 'APPS_SCRIPT_TOKEN']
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

function mapSetoranToAppsScript(row) {
  return {
    id: row.id,
    t: row.t,
    santri_id: row.santri_id,
    santri_nama: row.santri_nama,
    j: row.j,
    juz: row.juz,
    h: row.h,
    r: row.r,
    c: row.c,
  };
}

async function mirrorSetoranToAppsScript(rows) {
  const response = await fetch(process.env.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: process.env.APPS_SCRIPT_TOKEN,
      action: 'appendMany',
      setoran: rows.map(mapSetoranToAppsScript),
    }),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Apps Script mengirim respons yang tidak dapat dibaca.');
  }
  if (!response.ok || !result.ok) {
    throw new Error(result.error || `Apps Script mengembalikan HTTP ${response.status}`);
  }
}

async function markSetoranSynced(ids) {
  if (!ids.length) return;
  const params = new URLSearchParams({ id: `in.(${ids.join(',')})` });
  await supabaseRequest(`setoran?${params}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ apps_script_synced_at: new Date().toISOString() }),
  });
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

  const pending = rows.filter((row) => !row.apps_script_synced_at);
  for (let offset = 0; offset < pending.length; offset += APPS_SCRIPT_BATCH_SIZE) {
    const batch = pending.slice(offset, offset + APPS_SCRIPT_BATCH_SIZE);
    try {
      await mirrorSetoranToAppsScript(batch);
      await markSetoranSynced(batch.map((row) => row.id));
      const syncedAt = new Date().toISOString();
      batch.forEach((row) => { row.apps_script_synced_at = syncedAt; });
    } catch (error) {
      console.error('Rekap Supabase terbaca tetapi sinkronisasi Google Sheets tertunda:', error);
      break;
    }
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
      kelas: student.k || '',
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

  try {
    await mirrorSetoranToAppsScript([record]);
    await markSetoranSynced([record.id]);
    return { ...row, appsScriptSynced: true };
  } catch (error) {
    console.error('Setoran tersimpan di Supabase tetapi sinkronisasi Apps Script gagal:', error);
    return { ...row, appsScriptSynced: false };
  }
}
