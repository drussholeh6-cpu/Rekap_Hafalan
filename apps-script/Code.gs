const SUMMARY_SHEET_NAME = 'Ringkasan';
const LEGACY_SHEET_NAME = 'Rekap Setoran';
const HEADERS = ['Waktu', 'Nama Santri', 'Jenis Setoran', 'Juz', 'Halaman', 'Nilai', 'Catatan', 'ID'];
const SUMMARY_HEADERS = ['Kelompok', 'Jumlah Setoran', 'Setoran Terakhir'];
const BATCH_SIZE = 200;
const MAX_BATCHES_PER_RUN = 10;

function installFiveMinuteSyncTrigger() {
  const properties = PropertiesService.getScriptProperties();
  getConfig(properties);
  if (!properties.getProperty('SYNC_STARTED_AT')) {
    properties.setProperty('SYNC_STARTED_AT', new Date().toISOString());
  }

  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === 'syncNewSetoran')
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));

  syncNewSetoran();
  ScriptApp.newTrigger('syncNewSetoran').timeBased().everyMinutes(5).create();
}

function syncNewSetoran() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const properties = PropertiesService.getScriptProperties();
    const config = getConfig(properties);
    const startedAt = properties.getProperty('SYNC_STARTED_AT');
    if (!startedAt) throw new Error('Jalankan installFiveMinuteSyncTrigger terlebih dahulu.');

    const spreadsheet = SpreadsheetApp.openById(config.spreadsheetId);
    let synced = 0;
    for (let batchNumber = 0; batchNumber < MAX_BATCHES_PER_RUN; batchNumber++) {
      const setoran = fetchPendingSetoran(config, startedAt);
      if (!setoran.length) break;

      const rows = setoran.map(validateSetoran);
      if (rows.some((row) => !row)) throw new Error('Ada data setoran di Supabase dengan format tidak valid.');
      appendGroupedRows(spreadsheet, properties, rows);
      updateSummary(spreadsheet, properties);
      markSetoranSynced(config, rows.map((row) => row.id));
      synced += rows.length;
      if (rows.length < BATCH_SIZE) break;
    }

    console.log(`Sinkronisasi selesai. Setoran diproses: ${synced}.`);
    return synced;
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function getConfig(properties) {
  const config = {
    supabaseUrl: properties.getProperty('SUPABASE_URL'),
    serviceRoleKey: properties.getProperty('SUPABASE_SERVICE_ROLE_KEY'),
    spreadsheetId: properties.getProperty('SPREADSHEET_ID'),
  };
  if (!config.supabaseUrl || !config.serviceRoleKey || !config.spreadsheetId) {
    throw new Error('Isi SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, dan SPREADSHEET_ID di Script Properties.');
  }
  return { ...config, supabaseUrl: config.supabaseUrl.replace(/\/+$/, '') };
}

function fetchPendingSetoran(config, startedAt) {
  const selected = encodeURIComponent('id,santri_id,santri_nama,t,j,juz,h,h_akhir,r,c,santri(kelompok)');
  const since = encodeURIComponent(`gte.${startedAt}`);
  const url = `${config.supabaseUrl}/rest/v1/setoran?select=${selected}&apps_script_synced_at=is.null&created_at=${since}&order=created_at.asc&limit=${BATCH_SIZE}`;
  const response = UrlFetchApp.fetch(url, {
    method: 'get',
    headers: {
      apikey: config.serviceRoleKey,
      Authorization: `Bearer ${config.serviceRoleKey}`,
      Accept: 'application/json',
    },
    muteHttpExceptions: true,
  });
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
    throw new Error(`Gagal mengambil setoran dari Supabase (HTTP ${response.getResponseCode()}).`);
  }
  const rows = JSON.parse(response.getContentText() || '[]');
  if (!Array.isArray(rows)) throw new Error('Supabase mengirim format data setoran yang tidak valid.');
  return rows;
}

function appendGroupedRows(spreadsheet, properties, rows) {
  const groups = new Map();
  rows.forEach((row) => {
    const group = row.group || 'Tanpa Kelompok';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(row);
  });

  groups.forEach((groupRows, group) => {
    const sheetName = getGroupSheetName(spreadsheet, properties, group);
    const sheet = spreadsheet.getSheetByName(sheetName) || spreadsheet.insertSheet(sheetName);
    ensureGroupSheet(sheet, group);

    const lastRow = sheet.getLastRow();
    const existingRows = new Map();
    if (lastRow > 1) {
      sheet.getRange(2, 8, lastRow - 1, 1).getDisplayValues().flat()
        .forEach((id, index) => existingRows.set(id, index + 2));
    }
    const newRows = [];
    groupRows.forEach((row) => {
      const values = [
        new Date(row.t), row.santri_nama, row.j, row.juz, `${row.h}-${row.h_akhir}`, row.r, row.c, String(row.id),
      ];
      const existingRow = existingRows.get(String(row.id));
      if (existingRow) {
        sheet.getRange(existingRow, 1, 1, HEADERS.length).setValues([values]);
        sheet.getRange(existingRow, 1, 1, 1).setNumberFormat('dd mmm yyyy hh:mm');
        sheet.getRange(existingRow, 4, 1, 3).setHorizontalAlignment('center');
        sheet.getRange(existingRow, 7, 1, 1).setWrap(true);
      } else {
        newRows.push(values);
      }
    });

    if (newRows.length) {
      const firstNewRow = lastRow + 1;
      sheet.getRange(firstNewRow, 1, newRows.length, HEADERS.length).setValues(newRows);
      sheet.getRange(firstNewRow, 1, newRows.length, HEADERS.length).setBackgrounds(
        newRows.map((_, index) => Array(HEADERS.length).fill((firstNewRow + index) % 2 === 0 ? '#EAF3F5' : '#FFFFFF')),
      );
      sheet.getRange(firstNewRow, 1, newRows.length, 1).setNumberFormat('dd mmm yyyy hh:mm');
      sheet.getRange(firstNewRow, 4, newRows.length, 3).setHorizontalAlignment('center');
      sheet.getRange(firstNewRow, 7, newRows.length, 1).setWrap(true);
    }

    updateGroupFilter(sheet);
  });
}

function getGroupSheetName(spreadsheet, properties, group) {
  const groupMap = getGroupSheetMap(properties);
  if (Object.prototype.hasOwnProperty.call(groupMap, group)) return groupMap[group];

  const baseName = String(group).replace(/[\[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Tanpa Kelompok';
  let sheetName = baseName;
  let suffix = 2;
  while (sheetName === SUMMARY_SHEET_NAME || sheetName === LEGACY_SHEET_NAME
    || Object.values(groupMap).includes(sheetName)
    || (spreadsheet.getSheetByName(sheetName) && !hasGroupHeaders(spreadsheet.getSheetByName(sheetName)))) {
    const ending = ` (${suffix++})`;
    sheetName = `${baseName.slice(0, 100 - ending.length)}${ending}`;
  }

  groupMap[group] = sheetName;
  properties.setProperty('GROUP_SHEET_MAP', JSON.stringify(groupMap));
  return sheetName;
}

function getGroupSheetMap(properties) {
  const serialized = properties.getProperty('GROUP_SHEET_MAP');
  if (!serialized) return Object.create(null);
  const parsed = JSON.parse(serialized);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Script Property GROUP_SHEET_MAP tidak valid.');
  }
  const groupMap = Object.create(null);
  Object.keys(parsed).forEach((group) => {
    if (typeof parsed[group] !== 'string') throw new Error('Script Property GROUP_SHEET_MAP tidak valid.');
    groupMap[group] = parsed[group];
  });
  return groupMap;
}

function hasGroupHeaders(sheet) {
  if (!sheet || sheet.getLastRow() === 0) return true;
  const headers = sheet.getRange(1, 1, 1, HEADERS.length).getDisplayValues()[0];
  return HEADERS.every((header, index) => headers[index] === header);
}

function ensureGroupSheet(sheet, group) {
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  if (!hasGroupHeaders(sheet)) throw new Error(`Header sheet "${sheet.getName()}" tidak sesuai untuk kelompok "${group}".`);

  sheet.getRange(1, 1, 1, HEADERS.length)
    .setBackground('#0F766E')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setHorizontalAlignment('center');
  sheet.setFrozenRows(1);
  sheet.setRowHeight(1, 34);
  sheet.setColumnWidth(1, 155);
  sheet.setColumnWidth(2, 230);
  sheet.setColumnWidth(3, 145);
  sheet.setColumnWidth(4, 65);
  sheet.setColumnWidth(5, 85);
  sheet.setColumnWidth(6, 70);
  sheet.setColumnWidth(7, 300);
  sheet.setColumnWidth(8, 100);
  sheet.hideColumns(8);
  sheet.getRange('A:G').setVerticalAlignment('middle');
  sheet.getRange('F:F').setNumberFormat('0');
  sheet.setTabColor(colorForGroup(group));
}

function updateGroupFilter(sheet) {
  const oldFilter = sheet.getFilter();
  if (oldFilter) oldFilter.remove();
  if (sheet.getLastRow() > 1) {
    sheet.getRange(1, 1, sheet.getLastRow(), HEADERS.length).createFilter();
  }
}

function updateSummary(spreadsheet, properties) {
  const summary = spreadsheet.getSheetByName(SUMMARY_SHEET_NAME) || spreadsheet.insertSheet(SUMMARY_SHEET_NAME, 0);
  if (summary.getLastRow() === 0) summary.appendRow(SUMMARY_HEADERS);
  const currentHeaders = summary.getRange(1, 1, 1, SUMMARY_HEADERS.length).getDisplayValues()[0];
  if (!SUMMARY_HEADERS.every((header, index) => currentHeaders[index] === header)) {
    throw new Error(`Header sheet "${SUMMARY_SHEET_NAME}" tidak sesuai.`);
  }

  const groupMap = getGroupSheetMap(properties);
  const data = Object.entries(groupMap).map(([group, sheetName]) => {
    const sheet = spreadsheet.getSheetByName(sheetName);
    if (!sheet) throw new Error(`Sheet kelompok "${group}" tidak ditemukan.`);
    const count = Math.max(0, sheet.getLastRow() - 1);
    let latest = '';
    if (count) {
      const dates = sheet.getRange(2, 1, count, 1).getValues().flat();
      const latestTime = Math.max(...dates.map((value) => new Date(value).getTime()).filter(Number.isFinite));
      if (Number.isFinite(latestTime)) latest = new Date(latestTime);
    }
    return [group, count, latest];
  }).sort((a, b) => a[0].localeCompare(b[0]));

  if (summary.getLastRow() > 1) summary.getRange(2, 1, summary.getLastRow() - 1, SUMMARY_HEADERS.length).clearContent();
  if (data.length) {
    summary.getRange(2, 1, data.length, SUMMARY_HEADERS.length).setValues(data);
    summary.getRange(2, 2, data.length, 1).setHorizontalAlignment('center');
    summary.getRange(2, 3, data.length, 1).setNumberFormat('dd mmm yyyy hh:mm');
    summary.getRange(2, 1, data.length, SUMMARY_HEADERS.length).setBackgrounds(
      data.map((_, index) => Array(SUMMARY_HEADERS.length).fill(index % 2 === 0 ? '#EAF3F5' : '#FFFFFF')),
    );
  }

  summary.getRange(1, 1, 1, SUMMARY_HEADERS.length)
    .setBackground('#1E3A5F')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setHorizontalAlignment('center');
  summary.setFrozenRows(1);
  summary.setRowHeight(1, 34);
  summary.setColumnWidth(1, 240);
  summary.setColumnWidth(2, 150);
  summary.setColumnWidth(3, 190);
  summary.setTabColor('#F4B942');
  updateGroupFilter(summary);
}

function colorForGroup(group) {
  const colors = ['#0F766E', '#2563EB', '#7C3AED', '#C2410C', '#15803D', '#BE123C', '#0369A1'];
  let hash = 0;
  for (let index = 0; index < group.length; index++) {
    hash = (hash * 31 + group.charCodeAt(index)) >>> 0;
  }
  return colors[hash % colors.length];
}

function markSetoranSynced(config, ids) {
  const filter = encodeURIComponent(`in.(${ids.join(',')})`);
  const url = `${config.supabaseUrl}/rest/v1/setoran?id=${filter}&apps_script_synced_at=is.null`;
  const response = UrlFetchApp.fetch(url, {
    method: 'patch',
    contentType: 'application/json',
    headers: {
      apikey: config.serviceRoleKey,
      Authorization: `Bearer ${config.serviceRoleKey}`,
      Prefer: 'return=minimal',
    },
    payload: JSON.stringify({ apps_script_synced_at: new Date().toISOString() }),
    muteHttpExceptions: true,
  });
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
    throw new Error(`Gagal menandai setoran sudah disinkronkan (HTTP ${response.getResponseCode()}).`);
  }
}

function validateSetoran(row) {
  const endPage = row?.h_akhir == null ? Number(row?.h) : Number(row.h_akhir);
  if (!row || row.id == null || !row.t || !Number.isInteger(Number(row.santri_id))
    || typeof row.santri_nama !== 'string' || !row.santri_nama.trim()
    || !['Ziyadah', 'Murajaah'].includes(row.j)
    || !Number.isInteger(Number(row.juz)) || Number(row.juz) < 1 || Number(row.juz) > 30
    || !Number.isInteger(Number(row.h)) || Number(row.h) < 1 || Number(row.h) > 20
    || !Number.isInteger(endPage) || endPage < Number(row.h) || endPage > 20
    || !Number.isInteger(Number(row.r)) || Number(row.r) < 1 || Number(row.r) > 5) {
    return null;
  }
  const date = new Date(row.t);
  if (Number.isNaN(date.getTime())) return null;
  const santri = Array.isArray(row.santri) ? row.santri[0] : row.santri;
  const group = typeof santri?.kelompok === 'string' ? santri.kelompok.trim() : '';
  return {
    id: row.id,
    t: date.toISOString(),
    santri_id: Number(row.santri_id),
    santri_nama: row.santri_nama.trim(),
    j: row.j,
    juz: Number(row.juz),
    h: Number(row.h),
    h_akhir: endPage,
    r: Number(row.r),
    c: typeof row.c === 'string' ? row.c : '',
    group: group || 'Tanpa Kelompok',
  };
}
