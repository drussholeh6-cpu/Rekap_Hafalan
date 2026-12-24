// Sinkronisasi Google Sheets per lembaga (OAuth, izin drive.file saja).
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const PER_RUN = 5; // menjaga batas subrequest Worker
const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
const redirectUri = (env) => new URL('/api/sheets/callback', env.PUBLIC_APP_URL).toString();
const configured = (env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_TOKEN_KEY && env.PUBLIC_APP_URL);
const allowed = (profile) => ['admin', 'developer'].includes(profile?.role);
const rowOf = (institutionId) => `google_connections?institution_id=eq.${encodeURIComponent(institutionId)}`;

async function aesKey(env) {
  const hash = await crypto.subtle.digest('SHA-256', enc.encode(`token:${env.GOOGLE_TOKEN_KEY}`));
  return crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), enc.encode(text));
  return `${b64(iv)}.${b64(data)}`;
}
async function open(env, sealed) {
  const [iv, data] = sealed.split('.').map(unb64);
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aesKey(env), data));
}
const hmacKey = (env) => crypto.subtle.importKey('raw', enc.encode(`state:${env.GOOGLE_TOKEN_KEY}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
async function signState(env, data) {
  const body = b64(enc.encode(JSON.stringify(data)));
  return `${body}.${b64(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(body)))}`;
}
async function readState(env, state) {
  const [body, signature] = String(state || '').split('.');
  if (!body || !signature || !await crypto.subtle.verify('HMAC', await hmacKey(env), unb64(signature), enc.encode(body))) return null;
  const data = JSON.parse(dec.decode(unb64(body)));
  return data.exp > Date.now() ? data : null;
}

async function google(url, token, method = 'GET', body) {
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error?.message || `Google HTTP ${response.status}`), { googleStatus: response.status });
  return data;
}
async function tokenRequest(env, params) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error_description || data.error || 'Token Google ditolak.'), { code: data.error });
  return data;
}

// Rute yang butuh login.
export async function sheetsRoute(method, path, auth, env, rest) {
  if (!allowed(auth)) return json({ error: 'Hanya Admin lembaga yang dapat mengatur Google Sheets.' }, 403);
  const id = auth.institution_id;
  const [connection] = await rest(env, `${rowOf(id)}&select=*`) || [];

  if (method === 'GET' && path === '/api/sheets') {
    return json({
      configured: configured(env),
      connected: Boolean(connection),
      url: connection ? `https://docs.google.com/spreadsheets/d/${connection.spreadsheet_id}` : null,
      lastSync: connection?.last_sync_at || null,
      error: connection?.last_error || null,
    });
  }
  if (!configured(env)) return json({ error: 'Google Sheets belum disiapkan oleh pengelola.' }, 503);

  if (method === 'POST' && path === '/api/sheets/connect') {
    const nonce = b64(crypto.getRandomValues(new Uint8Array(16)));
    const state = await signState(env, { i: id, u: auth.id, n: nonce, exp: Date.now() + 600000 });
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirectUri(env), response_type: 'code',
      scope: SCOPE, access_type: 'offline', prompt: 'consent', state,
    });
    return json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` }, 200, {
      'Set-Cookie': `g_nonce=${nonce}; Path=/api/sheets/callback; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
    });
  }
  if (!connection) return json({ error: 'Google Sheets belum terhubung.' }, 404);
  if (method === 'POST' && path === '/api/sheets/sync') {
    const error = await syncOne(env, rest, connection);
    return error ? json({ error }, 502) : json({ ok: true });
  }
  if (method === 'DELETE' && path === '/api/sheets') {
    const token = await open(env, connection.refresh_token).catch(() => '');
    if (token) await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token }) }).catch(() => {});
    await rest(env, rowOf(id), { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    return json({ ok: true });
  }
  return json({ error: 'Endpoint API tidak ditemukan.' }, 404);
}

const page = (message, status = 200) => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Google Sheets</title><body style="font-family:system-ui;text-align:center;padding:48px 20px"><h2>${message}</h2><p><a href="/">Kembali ke SmartTahfidz</a></p>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': 'g_nonce=; Path=/api/sheets/callback; Max-Age=0; Secure' } },
);

// Dipanggil Google setelah pengguna menekan Izinkan (tanpa header login).
export async function sheetsCallback(request, env, url, rest) {
  if (!configured(env)) return page('Google Sheets belum disiapkan.', 503);
  const state = await readState(env, url.searchParams.get('state')).catch(() => null);
  const nonce = (request.headers.get('cookie') || '').match(/(?:^|;\s*)g_nonce=([^;]+)/)?.[1];
  if (!state || state.n !== nonce) return page('Sesi sambungan kedaluwarsa. Silakan ulangi.', 400);
  const code = url.searchParams.get('code');
  if (!code) return page('Sambungan dibatalkan.');
  const [profile] = await rest(env, `profiles?select=role,aktif,institution_id&id=eq.${state.u}&limit=1`) || [];
  if (!profile?.aktif || !allowed(profile) || profile.institution_id !== state.i) return page('Akun tidak berhak.', 403);
  try {
    const tokens = await tokenRequest(env, { code, grant_type: 'authorization_code', redirect_uri: redirectUri(env) });
    if (!tokens.refresh_token || !String(tokens.scope).includes(SCOPE)) return page('Izin belum lengkap. Ulangi dan centang izin file Google Drive.', 400);
    const [old] = await rest(env, `${rowOf(state.i)}&select=spreadsheet_id`) || [];
    let spreadsheetId = old?.spreadsheet_id;
    if (spreadsheetId) await google(`${API}/${spreadsheetId}?fields=spreadsheetId`, tokens.access_token).catch(() => { spreadsheetId = null; });
    if (!spreadsheetId) {
      const [institution] = await rest(env, `institutions?select=name&id=eq.${state.i}&limit=1`) || [];
      const created = await google(API, tokens.access_token, 'POST', {
        properties: { title: `SmartTahfidz - ${institution?.name || 'Lembaga'}`, timeZone: 'Asia/Jakarta' },
        sheets: [{ properties: { title: 'Ringkasan' } }],
      });
      spreadsheetId = created.spreadsheetId;
    }
    await rest(env, 'google_connections?on_conflict=institution_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: {
        institution_id: state.i, spreadsheet_id: spreadsheetId, refresh_token: await seal(env, tokens.refresh_token),
        data_hash: null, last_error: null, last_checked_at: null,
      },
    });
    return page('Google Sheets terhubung. Data akan masuk dalam beberapa menit.');
  } catch (error) {
    console.error('Google connect:', error.message);
    return page('Gagal menghubungkan Google Sheets. Silakan coba lagi.', 502);
  }
}

async function allRows(env, rest, query) {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const batch = await rest(env, `${query}&limit=1000&offset=${offset}`) || [];
    rows.push(...batch);
    if (batch.length < 1000) return rows;
  }
}

export function buildTabs(setoran, santri, lembaga = '') {
  const groupOf = new Map(santri.map((s) => [s.id, String(s.kelompok || '').trim() || 'Tanpa kelompok']));
  const groups = new Map();
  for (const row of setoran) {
    const group = groupOf.get(row.santri_id) || 'Tanpa kelompok';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(row);
  }
  const wib = (value, options) => new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', ...options });
  const tanggal = (value) => wib(value, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const jam = (value) => wib(value, { hour: '2-digit', minute: '2-digit' });
  const used = new Set();
  const tabs = [...groups].sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true })).map(([group, rows]) => {
    const base = `Kelompok ${group}`.replace(/[[\]*?/\\:']/g, '-').slice(0, 90);
    let title = base;
    for (let n = 2; used.has(title.toLowerCase()); n++) title = `${base} (${n})`;
    used.add(title.toLowerCase());
    return {
      title, group, count: rows.length, latest: rows[0]?.t, widths: [45, 95, 60, 190, 95, 50, 75, 50, 300],
      values: [['Rekap Setoran Hafalan'], [[lembaga, `Kelompok ${group}`].filter(Boolean).join(' - ')], [],
        ['No', 'Tanggal', 'Jam', 'Nama Santri', 'Jenis', 'Juz', 'Halaman', 'Nilai', 'Catatan'],
        ...rows.map((r, i) => [i + 1, tanggal(r.t), jam(r.t), r.santri_nama, r.j, r.juz, `${r.h}-${r.h_akhir ?? r.h}`, r.r, r.c || ''])],
    };
  });
  const summary = {
    title: 'Ringkasan', widths: [45, 180, 130, 160],
    values: [['Ringkasan Setoran Hafalan'], [lembaga], [],
      ['No', 'Kelompok', 'Jumlah Setoran', 'Setoran Terakhir'],
      ...tabs.map((t, i) => [i + 1, t.group, t.count, tanggal(t.latest)])],
  };
  return [summary, ...tabs];
}

// Tata letak laporan: judul di atas, tabel bergaris, warna kalem.
export function formatRequests(sheetId, { widths, values }, oldRules = 0) {
  const columns = widths.length;
  const area = (startRowIndex, endRowIndex, from = 0, to = columns) => ({ sheetId, startRowIndex, endRowIndex, startColumnIndex: from, endColumnIndex: to });
  const format = (range, userEnteredFormat) => ({ repeatCell: { range, cell: { userEnteredFormat }, fields: `userEnteredFormat(${Object.keys(userEnteredFormat).join(',')})` } });
  const line = { style: 'SOLID', color: { red: 0.65, green: 0.65, blue: 0.65 } };
  const end = values.length;
  const center = columns === 4 ? [[0, 1], [2, 4]] : [[0, 3], [5, 8]];
  return [
    ...Array.from({ length: oldRules }, () => ({ deleteConditionalFormatRule: { sheetId, index: 0 } })),
    { repeatCell: { range: { sheetId }, cell: {}, fields: 'userEnteredFormat' } },
    { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 4 } }, fields: 'gridProperties.frozenRowCount' } },
    format(area(0, 1), { textFormat: { bold: true, fontSize: 13 } }),
    format(area(3, end), { verticalAlignment: 'TOP', wrapStrategy: 'WRAP' }),
    format(area(3, 4), { backgroundColor: { red: 0.85, green: 0.92, blue: 0.85 }, textFormat: { bold: true }, horizontalAlignment: 'CENTER' }),
    ...(end > 4 ? center.map(([from, to]) => format(area(4, end, from, to), { horizontalAlignment: 'CENTER' })) : []),
    { updateBorders: { range: area(3, end), top: line, bottom: line, left: line, right: line, innerHorizontal: line, innerVertical: line } },
    ...widths.map((pixelSize, i) => ({ updateDimensionProperties: { range: { sheetId, dimension: 'COLUMNS', startIndex: i, endIndex: i + 1 }, properties: { pixelSize }, fields: 'pixelSize' } })),
  ];
}

async function syncOne(env, rest, connection) {
  const id = connection.institution_id;
  const save = (body) => rest(env, rowOf(id), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: { last_checked_at: new Date().toISOString(), ...body } });
  try {
    const filter = `institution_id=eq.${encodeURIComponent(id)}`;
    const [setoran, santri, [institution]] = await Promise.all([
      allRows(env, rest, `setoran?select=santri_id,santri_nama,t,j,juz,h,h_akhir,r,c&${filter}&order=t.desc,id.asc`),
      allRows(env, rest, `santri?select=id,kelompok&${filter}&order=id.asc`),
      rest(env, `institutions?select=name&id=eq.${encodeURIComponent(id)}&limit=1`),
    ]);
    const tabs = buildTabs(setoran, santri, institution?.name);
    const hash = b64(await crypto.subtle.digest('SHA-256', enc.encode(`v3:${JSON.stringify(tabs)}`)));
    if (hash !== connection.data_hash) {
      const { access_token: token } = await tokenRequest(env, { grant_type: 'refresh_token', refresh_token: await open(env, connection.refresh_token) });
      const base = `${API}/${connection.spreadsheet_id}`;
      const meta = await google(`${base}?fields=sheets.properties(sheetId,title)`, token);
      const existing = meta.sheets.map((s) => s.properties.title);
      const missing = tabs.filter((t) => !existing.includes(t.title));
      if (missing.length) await google(`${base}:batchUpdate`, token, 'POST', { requests: missing.map((t) => ({ addSheet: { properties: { title: t.title } } })) });
      // Hanya tab milik aplikasi yang dikosongkan; tab buatan lembaga dibiarkan.
      const owned = [...new Set([...existing.filter((t) => t === 'Ringkasan' || t.startsWith('Kelompok ')), ...tabs.map((t) => t.title)])];
      const range = (title) => `'${title.replace(/'/g, "''")}'`;
      await google(`${base}/values:batchClear`, token, 'POST', { ranges: owned.map(range) });
      // RAW: isi catatan tidak pernah dijalankan sebagai rumus.
      await google(`${base}/values:batchUpdate`, token, 'POST', { valueInputOption: 'RAW', data: tabs.map((t) => ({ range: `${range(t.title)}!A1`, values: t.values })) });
      const { sheets } = await google(`${base}?fields=sheets(properties(sheetId,title),conditionalFormats)`, token);
      const found = new Map(sheets.map((x) => [x.properties.title, x]));
      await google(`${base}:batchUpdate`, token, 'POST', { requests: tabs.flatMap((t) => formatRequests(found.get(t.title).properties.sheetId, t, found.get(t.title).conditionalFormats?.length)) });
    }
    await save({ data_hash: hash, last_error: null, ...(hash !== connection.data_hash ? { last_sync_at: new Date().toISOString() } : {}) });
    return null;
  } catch (error) {
    console.error('Sinkron Sheets:', id, error.message);
    const message = error.code === 'invalid_grant' ? 'Izin Google berakhir. Hubungkan ulang.'
      : error.googleStatus === 404 ? 'Spreadsheet tidak ditemukan. Hubungkan ulang.'
        : 'Sinkron gagal. Akan dicoba lagi otomatis.';
    await save({ data_hash: null, last_error: message }).catch(() => {});
    return message;
  }
}

// Jadwal: proses lembaga yang paling lama belum diperiksa.
export async function syncDue(env, rest) {
  if (!configured(env)) return;
  const due = await rest(env, `google_connections?select=*&order=last_checked_at.asc.nullsfirst&limit=${PER_RUN}`) || [];
  for (const connection of due) await syncOne(env, rest, connection);
}