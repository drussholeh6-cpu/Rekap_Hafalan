const SHEET_NAME = 'Rekap Setoran';
const HEADERS = ['id', 'waktu', 'santri_id', 'nama_santri', 'jenis', 'juz', 'halaman', 'nilai', 'catatan', 'disinkronkan_pada'];

function doGet() {
  const properties = PropertiesService.getScriptProperties();
  const ready = Boolean(properties.getProperty('SPREADSHEET_ID') && properties.getProperty('API_TOKEN'));
  return jsonResponse({ ok: ready, service: 'hafalanku-setoran-mirror', configured: ready });
}

function doPost(event) {
  const lock = LockService.getScriptLock();
  try {
    const request = JSON.parse(event.postData.contents || '{}');
    const properties = PropertiesService.getScriptProperties();
    const expectedToken = properties.getProperty('API_TOKEN');
    const spreadsheetId = properties.getProperty('SPREADSHEET_ID');
    if (!expectedToken || request.token !== expectedToken) {
      return jsonResponse({ ok: false, error: 'Token tidak valid.' });
    }
    if (!spreadsheetId) {
      return jsonResponse({ ok: false, error: 'Script Property SPREADSHEET_ID belum diatur.' });
    }
    if (request.action !== 'appendMany' || !Array.isArray(request.setoran) || request.setoran.length < 1 || request.setoran.length > 200) {
      return jsonResponse({ ok: false, error: 'Permintaan setoran tidak valid (maksimal 200 baris per kiriman).' });
    }

    const rows = request.setoran.map(validateSetoran);
    if (rows.some((row) => !row)) {
      return jsonResponse({ ok: false, error: 'Ada data setoran dengan format tidak valid.' });
    }

    lock.waitLock(30000);
    const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);

    const lastRow = sheet.getLastRow();
    const existingIds = lastRow > 1
      ? new Set(sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues().flat())
      : new Set();
    const now = new Date();
    const seenIds = new Set(existingIds);
    const newRows = rows
      .filter((row) => {
        const id = String(row.id);
        if (seenIds.has(id)) return false;
        seenIds.add(id);
        return true;
      })
      .map((row) => [
        String(row.id), new Date(row.t), row.santri_id, row.santri_nama,
        row.j, row.juz, row.h, row.r, row.c, now,
      ]);
    if (newRows.length) {
      sheet.getRange(lastRow + 1, 1, newRows.length, HEADERS.length).setValues(newRows);
    }
    return jsonResponse({ ok: true, received: rows.length, saved: newRows.length });
  } catch (error) {
    console.error(error);
    return jsonResponse({ ok: false, error: 'Gagal menyimpan rekap setoran di Spreadsheet.' });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function validateSetoran(row) {
  if (!row || row.id == null || !row.t || !Number.isInteger(Number(row.santri_id))
    || typeof row.santri_nama !== 'string' || !row.santri_nama.trim()
    || !['Ziyadah', 'Murajaah'].includes(row.j)
    || !Number.isInteger(Number(row.juz)) || Number(row.juz) < 1 || Number(row.juz) > 30
    || !Number.isInteger(Number(row.h)) || Number(row.h) < 1 || Number(row.h) > 20
    || !Number.isInteger(Number(row.r)) || Number(row.r) < 1 || Number(row.r) > 5) {
    return null;
  }
  const date = new Date(row.t);
  if (Number.isNaN(date.getTime())) return null;
  return {
    id: row.id,
    t: date.toISOString(),
    santri_id: Number(row.santri_id),
    santri_nama: row.santri_nama.trim(),
    j: row.j,
    juz: Number(row.juz),
    h: Number(row.h),
    r: Number(row.r),
    c: typeof row.c === 'string' ? row.c : '',
  };
}

function jsonResponse(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
