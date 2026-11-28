/**
 * @OnlyCurrentDoc
 *
 * Vitals — Google Sheets Bidirectional Sync Endpoint (Google Apps Script)
 *
 * Setup:
 * 1. Create a fresh Google Sheet (e.g., "Vitals Data").
 * 2. Open Extensions -> Apps Script, delete any placeholder code, and paste this entire file.
 * 3. In Apps Script: Project Settings (gear icon) -> Script Properties -> Add script property:
 *      Property: SYNC_KEY
 *      Value:    <paste the 48-char random key from Vitals Settings -> Generate strong key (min 32 chars)>
 * 4. Click Deploy -> New deployment -> Type: Web app
 *      Execute as: Me
 *      Who has access: Anyone
 * 5. Authorize when prompted, then copy the Web App URL (ends in /exec) into Vitals -> Settings.
 */

const BP_SHEET = 'BloodPressure';
const WEIGHT_SHEET = 'Weight';
const META_SHEET = 'Meta';
const MIN_SYNC_KEY_LENGTH = 32;

const BP_HEADERS = [
  'id',
  'timestamp',
  'systolic',
  'diastolic',
  'pulse',
  'tags',
  'notes',
  'updatedAt',
  'deleted',
];

const WEIGHT_HEADERS = [
  'id',
  'timestamp',
  'weightLbs',
  'bodyFatPct',
  'notes',
  'updatedAt',
  'deleted',
];

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function constantTimeEquals(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (!sa || !sb || sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function getOrCreateSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readBpRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, BP_HEADERS.length).getValues();
  const records = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    if (!row[0]) continue;
    const rawTags = String(row[5] || '').trim();
    records.push({
      id: String(row[0]),
      timestamp: row[1] instanceof Date ? row[1].toISOString() : String(row[1]),
      systolic: Number(row[2]),
      diastolic: Number(row[3]),
      pulse: row[4] === '' || row[4] === null ? null : Number(row[4]),
      tags: rawTags ? rawTags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      notes: String(row[6] || ''),
      updatedAt: row[7] instanceof Date ? row[7].toISOString() : String(row[7] || row[1]),
      deleted: row[8] === true || String(row[8]).toLowerCase() === 'true',
    });
  }
  return records;
}

function sanitizeSheetCell(value) {
  const s = String(value == null ? '' : value);
  return /^[\t\r ]*[=+\-@]|^[\t\r]/.test(s) ? "'" + s : s;
}

function writeBpRows(sheet, records) {
  const sorted = records
    .slice()
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const rows = sorted.map((r) => [
    sanitizeSheetCell(r.id),
    sanitizeSheetCell(r.timestamp),
    Number(r.systolic),
    Number(r.diastolic),
    r.pulse === null || r.pulse === undefined ? '' : Number(r.pulse),
    sanitizeSheetCell(Array.isArray(r.tags) ? r.tags.join(', ') : ''),
    sanitizeSheetCell(r.notes || ''),
    sanitizeSheetCell(r.updatedAt || r.timestamp),
    Boolean(r.deleted),
  ]);

  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, BP_HEADERS.length).clearContent();
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, BP_HEADERS.length).setValues(rows);
  }
}

function readWeightRows(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, WEIGHT_HEADERS.length).getValues();
  const records = [];
  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    if (!row[0]) continue;
    records.push({
      id: String(row[0]),
      timestamp: row[1] instanceof Date ? row[1].toISOString() : String(row[1]),
      weightLbs: Number(row[2]),
      bodyFatPct: row[3] === '' || row[3] === null ? null : Number(row[3]),
      notes: String(row[4] || ''),
      updatedAt: row[5] instanceof Date ? row[5].toISOString() : String(row[5] || row[1]),
      deleted: row[6] === true || String(row[6]).toLowerCase() === 'true',
    });
  }
  return records;
}

function writeWeightRows(sheet, records) {
  const sorted = records
    .slice()
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const rows = sorted.map((r) => [
    sanitizeSheetCell(r.id),
    sanitizeSheetCell(r.timestamp),
    Number(r.weightLbs),
    r.bodyFatPct === null || r.bodyFatPct === undefined ? '' : Number(r.bodyFatPct),
    sanitizeSheetCell(r.notes || ''),
    sanitizeSheetCell(r.updatedAt || r.timestamp),
    Boolean(r.deleted),
  ]);

  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, WEIGHT_HEADERS.length).clearContent();
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, WEIGHT_HEADERS.length).setValues(rows);
  }
}

function mergeByLww(existing, incoming) {
  const map = {};
  for (let i = 0; i < existing.length; i++) {
    map[existing[i].id] = existing[i];
  }
  let changed = false;
  for (let i = 0; i < incoming.length; i++) {
    const rec = incoming[i];
    if (!rec || !rec.id || !rec.timestamp) continue;
    const prev = map[rec.id];
    const recTime = new Date(rec.updatedAt || rec.timestamp).getTime();
    const prevTime = prev ? new Date(prev.updatedAt || prev.timestamp).getTime() : -1;
    if (!prev || recTime >= prevTime) {
      map[rec.id] = rec;
      changed = true;
    }
  }
  return { merged: Object.keys(map).map((k) => map[k]), changed };
}

function readMeta(sheet) {
  const lastRow = sheet.getLastRow();
  const meta = {};
  if (lastRow <= 1) return meta;
  const rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][0]) meta[String(rows[i][0])] = rows[i][1];
  }
  return meta;
}

function writeMeta(sheet, metaObj) {
  const entries = Object.keys(metaObj).map((k) => [
    sanitizeSheetCell(k),
    sanitizeSheetCell(metaObj[k]),
  ]);
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).clearContent();
  }
  if (entries.length > 0) {
    sheet.getRange(2, 1, entries.length, 2).setValues(entries);
  }
}

function doGet() {
  return jsonResponse({
    ok: true,
    service: 'Vitals Google Sheets Sync',
    message: 'Endpoint is active. Use POST requests from the Vitals PWA.',
  });
}

function doPost(e) {
  let lock = null;
  try {
    const expectedKey = String(
      PropertiesService.getScriptProperties().getProperty('SYNC_KEY') || ''
    ).trim();
    if (!expectedKey) {
      return jsonResponse({
        ok: false,
        error: 'SYNC_KEY is not set in Apps Script Project Settings -> Script Properties.',
      });
    }
    if (expectedKey.length < MIN_SYNC_KEY_LENGTH) {
      return jsonResponse({
        ok: false,
        error:
          'SYNC_KEY must be at least ' +
          MIN_SYNC_KEY_LENGTH +
          ' characters. Generate a strong key in Vitals Settings.',
      });
    }

    const bodyText = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(bodyText);

    if (!constantTimeEquals(String(payload.syncKey || '').trim(), expectedKey)) {
      return jsonResponse({ ok: false, error: 'Invalid Secret Sync Key.' });
    }

    if (payload.action === 'ping') {
      return jsonResponse({ ok: true, serverTime: new Date().toISOString() });
    }

    if (payload.action !== 'sync') {
      return jsonResponse({ ok: false, error: 'Unknown action.' });
    }

    lock = LockService.getScriptLock();
    lock.waitLock(15000);

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const bpSheet = getOrCreateSheet(ss, BP_SHEET, BP_HEADERS);
    const weightSheet = getOrCreateSheet(ss, WEIGHT_SHEET, WEIGHT_HEADERS);
    const metaSheet = getOrCreateSheet(ss, META_SHEET, ['key', 'value']);

    const existingBp = readBpRows(bpSheet);
    const existingWeight = readWeightRows(weightSheet);

    const incomingBp = Array.isArray(payload.bloodPressure) ? payload.bloodPressure : [];
    const incomingWeight = Array.isArray(payload.weight) ? payload.weight : [];

    const bpMerge = mergeByLww(existingBp, incomingBp);
    const weightMerge = mergeByLww(existingWeight, incomingWeight);

    if (bpMerge.changed) writeBpRows(bpSheet, bpMerge.merged);
    if (weightMerge.changed) writeWeightRows(weightSheet, weightMerge.merged);

    // Persist optional metadata (goal weight, tags, name)
    const meta = readMeta(metaSheet);
    let metaChanged = false;
    if (payload.meta) {
      if (payload.meta.goalWeightLbs !== undefined && payload.meta.goalWeightLbs !== null) {
        meta.goalWeightLbs = String(payload.meta.goalWeightLbs);
        metaChanged = true;
      }
      if (Array.isArray(payload.meta.customTags) && payload.meta.customTags.length > 0) {
        meta.customTags = JSON.stringify(payload.meta.customTags);
        metaChanged = true;
      }
      if (typeof payload.meta.patientName === 'string' && payload.meta.patientName) {
        meta.patientName = payload.meta.patientName;
        metaChanged = true;
      }
    }
    if (metaChanged) writeMeta(metaSheet, meta);

    let customTags = [];
    try {
      if (meta.customTags) customTags = JSON.parse(meta.customTags);
    } catch (_err) {
      customTags = [];
    }

    return jsonResponse({
      ok: true,
      serverTime: new Date().toISOString(),
      bloodPressure: bpMerge.merged,
      weight: weightMerge.merged,
      goalWeightLbs: meta.goalWeightLbs ? Number(meta.goalWeightLbs) : null,
      customTags,
      patientName: meta.patientName || '',
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (_e) {}
    }
  }
}
