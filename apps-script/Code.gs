/**
 * Google Apps Script backend for the Return to Work Form site.
 *
 * 1. Create a Google Sheet.
 * 2. Extensions > Apps Script, paste this file.
 * 3. Change ADMIN_PASSWORD below.
 * 4. Deploy > New deployment > Web app.
 *    Execute as: Me
 *    Who has access: Anyone
 * 5. Copy the /exec URL into config.js in the GitHub Pages repo.
 *
 * The script creates these sheets automatically:
 *   Submissions  - every submitted form
 *   Roster       - Staff No., Name, Shift, Link ID
 *   Settings     - reserved for future settings
 *
 * Uploaded medical certificates are stored in a Google Drive folder named
 * "Return to Work Medical Certificates". The folder is created automatically.
 */

var SHEET_NAME = 'Submissions';
var ROSTER_SHEET = 'Roster';
var SETTINGS_SHEET = 'Settings';
var ADMIN_PASSWORD = 'CHANGE_THIS_PASSWORD';
var ADMIN_PASSWORD_PLACEHOLDER = 'CHANGE_THIS_PASSWORD';
var ADMIN_PASSWORD_PROPERTY = 'ADMIN_PASSWORD';
var UPLOAD_FOLDER_NAME = 'Return to Work Medical Certificates';
var MAX_UPLOAD_BASE64 = 12 * 1024 * 1024;

var SUBMISSION_HEADERS = [
  'Timestamp', 'Name', 'Staff No.', 'Shift', 'Date', 'Date of Absence',
  'Staff Notified', 'Medical Certificate', 'Clinic/Hospital', 'Explanation',
  'Staff Signature', 'MC File URL', 'MC File Name', 'Supervisor Comments',
  'Supervisor Signature', 'ID', 'Reviewed At', 'Link ID',
  'Date of Absence End', 'Number of Days'
];

var ROSTER_HEADERS = [
  'Staff No.', 'Name', 'Shift', 'Link ID', 'Uploaded At'
];

function doGet(e) {
  var params = e && e.parameter ? e.parameter : {};
  var callback = params.callback || '';
  var action = params.action || '';
  var result;

  if (action === 'list') {
    if (!isAdmin(params.password)) {
      result = { ok: false, error: adminError() };
    } else {
      result = { ok: true, rows: readRows() };
    }
  } else if (action === 'roster') {
    if (!isAdmin(params.password)) {
      result = { ok: false, error: adminError() };
    } else {
      result = { ok: true, rows: readRoster() };
    }
  } else if (action === 'lookup') {
    result = lookupStaff(params.id || '', params.staff || '');
  } else if (action === 'check') {
    result = checkSubmission(params.id || '');
  } else if (action === 'settings') {
    result = { ok: true, app: 'Return to Work Form', uploads: true, dateRange: true, passwordConfigured: adminPasswordConfigured() };
  } else {
    result = { ok: true, message: 'Return to Work Form endpoint is active.' };
  }

  return jsonp(result, callback);
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);

    if (payload.action === 'uploadRoster') {
      if (!isAdmin(payload.password)) return output({ ok: false, error: adminError() });
      return uploadRoster(payload.rows || []);
    }

    if (payload.action === 'addStaff') {
      if (!isAdmin(payload.password)) return output({ ok: false, error: adminError() });
      return addStaff(payload.staff || []);
    }

    var sheet = ensureSheet();

    if (payload.action === 'delete') {
      if (!isAdmin(payload.password)) return output({ ok: false, error: adminError() });
      var lastRow = sheet.getLastRow();
      for (var d = lastRow; d >= 2; d--) {
        if (String(sheet.getRange(d, 16).getValue()) === String(payload.id || '')) {
          sheet.deleteRow(d);
          return output({ ok: true, id: payload.id });
        }
      }
      return output({ ok: false, error: 'Submission not found.' });
    }

    if (payload.action === 'update') {
      if (!isAdmin(payload.password)) return output({ ok: false, error: adminError() });
      var notifiedValue = payload.notified === undefined ? '' : String(payload.notified || '').trim();
      if (payload.notified !== undefined && notifiedValue !== 'Yes' && notifiedValue !== 'No') {
        return output({ ok: false, error: 'Please select whether the staff notified of the absence before the start of shift.' });
      }
      var last = sheet.getLastRow();
      for (var r = 2; r <= last; r++) {
        if (String(sheet.getRange(r, 16).getValue()) === String(payload.id || '')) {
          if (notifiedValue === 'Yes' || notifiedValue === 'No') {
            sheet.getRange(r, 7).setValue(notifiedValue);
          }
          sheet.getRange(r, 14).setValue(payload.comments || '');
          if (payload.supervisorSignature) {
            sheet.getRange(r, 15).setValue(payload.supervisorSignature);
          }
          if (payload.clearSupervisorSignature) {
            sheet.getRange(r, 15).setValue('');
          }
          sheet.getRange(r, 17).setValue(new Date());
          return output({ ok: true, id: payload.id });
        }
      }
      return output({ ok: false, error: 'Submission not found.' });
    }

    if (payload.action === 'submit') {
      return submitForm(payload, sheet);
    }

    return output({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return output({ ok: false, error: String(err) });
  }
}

function dateRangeDays(start, end) {
  var startMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(start || '').trim());
  var endMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(end || '').trim());
  if (!startMatch || !endMatch) return 0;
  var startTime = Date.UTC(
    parseInt(startMatch[1], 10),
    parseInt(startMatch[2], 10) - 1,
    parseInt(startMatch[3], 10)
  );
  var endTime = Date.UTC(
    parseInt(endMatch[1], 10),
    parseInt(endMatch[2], 10) - 1,
    parseInt(endMatch[3], 10)
  );
  if (endTime < startTime) return 0;
  return Math.round((endTime - startTime) / 86400000) + 1;
}

function submitForm(payload, sheet) {
  var linkId = String(payload.linkId || '');
  if (!linkId) {
    return output({ ok: false, error: 'Missing personal link ID.' });
  }
  if (!String(payload.name || '').trim() || !String(payload.staffNo || '').trim()) {
    return output({ ok: false, error: 'Name and staff number are required.' });
  }
  if (!String(payload.date || '').trim() || !String(payload.absenceDate || '').trim()) {
    return output({ ok: false, error: 'Date and date of absence are required.' });
  }
  var absenceStart = String(payload.absenceDate || '').trim();
  var absenceEnd = String(payload.absenceEnd || payload.absenceDate || '').trim();
  var packedRange = /^(\d{4}-\d{2}-\d{2})\|(\d{4}-\d{2}-\d{2})\|(\d+)$/.exec(absenceStart);
  if (packedRange) {
    absenceStart = packedRange[1];
    if (!payload.absenceEnd) absenceEnd = packedRange[2];
  }
  var absenceDays = dateRangeDays(absenceStart, absenceEnd);
  if (!absenceDays) {
    return output({ ok: false, error: 'Date 2 (end date) cannot be before date 1 (start date).' });
  }

  var mc;
  try {
    mc = saveMedicalCertificate(payload);
  } catch (err) {
    console.error('Medical certificate upload failed', err);
    mc = { url: '', name: 'UPLOAD FAILED' };
  }
  var id = String(payload.clientId || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 64) || Utilities.getUuid();
  sheet.appendRow([
    new Date(),
    payload.name || '',
    payload.staffNo || '',
    payload.shift || '',
    payload.date || '',
    absenceStart,
    payload.notified || '',
    payload.medical || '',
    payload.clinic || '',
    payload.explanation || '',
    payload.staffSignature || '',
    mc.url,
    mc.name,
    '',
    '',
    id,
    '',
    linkId,
    absenceEnd,
    absenceDays
  ]);
  return output({ ok: true, id: id, mcUrl: mc.url });
}

function checkSubmission(id) {
  var key = String(id || '');
  if (!key) return { ok: true, found: false, mc: false };
  var sheet = ensureSheet();
  var last = sheet.getLastRow();
  if (last < 2) return { ok: true, found: false, mc: false };
  var values = sheet.getRange(2, 12, last - 1, 5).getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][4]) === key) {
      return { ok: true, found: true, mc: !!String(values[i][0] || '') };
    }
  }
  return { ok: true, found: false, mc: false };
}

function saveMedicalCertificate(payload) {
  var data = String(payload.medicalCertificateData || '');
  if (!data) return { url: '', name: '' };
  if (data.length > MAX_UPLOAD_BASE64) {
    throw new Error('The medical certificate file is too large.');
  }

  var originalName = String(payload.medicalCertificateName || 'medical-certificate');
  var safeName = originalName.replace(/[\\/:*?"<>|]/g, '').replace(/^\s+|\s+$/g, '');
  if (!safeName) safeName = 'medical-certificate';
  var staff = String(payload.staffNo || '').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_');
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd_HHmmss');
  var finalName = (staff ? staff + '_' : '') + stamp + '_' + safeName;

  var mime = String(payload.medicalCertificateType || 'application/octet-stream');
  var bytes = Utilities.base64Decode(data);
  var blob = Utilities.newBlob(bytes, mime, finalName);
  var folder = getUploadFolder();
  var file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (err) {
    // The file is still saved if sharing is blocked by domain policy.
  }
  return { url: file.getUrl(), name: file.getName() };
}

function getUploadFolder() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('MC_FOLDER_ID');
  if (id) {
    try {
      return DriveApp.getFolderById(id);
    } catch (err) {
      // Fall through and create or find the folder again.
    }
  }
  var folders = DriveApp.getFoldersByName(UPLOAD_FOLDER_NAME);
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(UPLOAD_FOLDER_NAME);
  props.setProperty('MC_FOLDER_ID', folder.getId());
  return folder;
}

function adminPassword() {
  var stored = '';
  try {
    stored = PropertiesService.getScriptProperties().getProperty(ADMIN_PASSWORD_PROPERTY) || '';
  } catch (err) {
    stored = '';
  }
  return stored || ADMIN_PASSWORD;
}

function adminPasswordConfigured() {
  return adminPassword() !== ADMIN_PASSWORD_PLACEHOLDER;
}

function adminError() {
  if (!adminPasswordConfigured()) {
    return 'Admin password is not configured. Set the script property ADMIN_PASSWORD, then deploy a new version.';
  }
  return 'Incorrect password.';
}

function isAdmin(password) {
  if (!adminPasswordConfigured()) return false;
  return String(password || '') === adminPassword();
}

function ensureSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  for (var c = 1; c <= SUBMISSION_HEADERS.length; c++) {
    if (sheet.getRange(1, c).getValue() === '') {
      sheet.getRange(1, c).setValue(SUBMISSION_HEADERS[c - 1]);
    }
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, SUBMISSION_HEADERS.length).setValues([SUBMISSION_HEADERS]);
  }
  return sheet;
}

function ensureRosterSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(ROSTER_SHEET);
  if (!sheet) sheet = ss.insertSheet(ROSTER_SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, ROSTER_HEADERS.length).setValues([ROSTER_HEADERS]);
  } else {
    for (var c = 1; c <= ROSTER_HEADERS.length; c++) {
      if (sheet.getRange(1, c).getValue() === '') {
        sheet.getRange(1, c).setValue(ROSTER_HEADERS[c - 1]);
      }
    }
  }
  return sheet;
}

function ensureSettingsSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SETTINGS_SHEET);
  if (!sheet) sheet = ss.insertSheet(SETTINGS_SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, 2).setValues([['Key', 'Value']]);
  }
  return sheet;
}

function uploadRoster(rows) {
  var sheet = ensureRosterSheet();
  var existing = {};
  if (sheet.getLastRow() > 1) {
    var oldValues = sheet.getRange(2, 1, sheet.getLastRow() - 1, ROSTER_HEADERS.length).getValues();
    for (var e = 0; e < oldValues.length; e++) {
      var oldKey = String(oldValues[e][0] || '').trim();
      if (oldKey) {
        existing[oldKey] = {
          id: String(oldValues[e][3] || ''),
          uploadedAt: oldValues[e][4]
        };
      }
    }
    sheet.getRange(2, 1, sheet.getLastRow() - 1, ROSTER_HEADERS.length).clearContent();
  }

  var outputRows = [];
  var seen = {};
  for (var i = 0; i < rows.length; i++) {
    var row = rows[i] || {};
    var staff = String(row.staff || '').trim();
    var name = String(row.name || '').trim();
    var shift = String(row.shift || '').trim();
    if (!staff) continue;
    var key = staff || ('row-' + i);
    if (seen[key]) continue;
    seen[key] = true;
    var previous = staff ? existing[staff] : null;
    outputRows.push([
      staff,
      name,
      shift,
      previous && previous.id ? previous.id : String(row.id || Utilities.getUuid()),
      new Date()
    ]);
  }

  if (outputRows.length > 0) {
    sheet.getRange(2, 1, outputRows.length, ROSTER_HEADERS.length).setValues(outputRows);
  }
  return output({ ok: true, count: outputRows.length });
}

function addStaff(staffNumbers) {
  var sheet = ensureRosterSheet();
  var rows = [];
  if (sheet.getLastRow() > 1) {
    rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, ROSTER_HEADERS.length).getValues();
  }
  var existing = {};
  for (var i = 0; i < rows.length; i++) {
    existing[String(rows[i][0] || '').trim()] = true;
  }

  var added = 0;
  for (var s = 0; s < staffNumbers.length; s++) {
    var staff = String(staffNumbers[s] || '').trim();
    if (!staff || existing[staff]) continue;
    existing[staff] = true;
    rows.push([staff, '', '', Utilities.getUuid(), new Date()]);
    added++;
  }

  if (added > 0) {
    sheet.getRange(2, 1, rows.length, ROSTER_HEADERS.length).setValues(rows);
  }
  return output({ ok: true, added: added, count: rows.length });
}

function readRows() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var range = sheet.getRange(2, 1, sheet.getLastRow() - 1, SUBMISSION_HEADERS.length);
  var dateOnlyColumns = { 5: true, 6: true, 19: true };
  return range.getValues().filter(function (row) {
    return String(row[15] || '').trim() !== '';
  }).map(function (row) {
    return row.map(function (cell, index) {
      if (cell instanceof Date) {
        if (dateOnlyColumns[index + 1]) {
          return Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd');
        }
        return cell.toISOString();
      }
      return cell;
    });
  });
}

function readRoster() {
  var sheet = ensureRosterSheet();
  if (sheet.getLastRow() < 2) return [];
  var range = sheet.getRange(2, 1, sheet.getLastRow() - 1, ROSTER_HEADERS.length);
  return range.getValues().filter(function (row) {
    return String(row[0] || '').trim() !== '';
  }).map(function (row) {
    return row.map(function (cell) {
      return cell instanceof Date ? cell.toISOString() : cell;
    });
  });
}

function lookupStaff(id, staff) {
  var sheet = ensureRosterSheet();
  if (sheet.getLastRow() < 2) {
    return { ok: false, error: 'No roster uploaded yet.' };
  }
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, ROSTER_HEADERS.length).getValues();
  var key = String(id || '');
  var staffKey = String(staff || '').trim();
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var match = false;
    if (key && String(row[3]) === key) match = true;
    if (!match && staffKey && String(row[0]).trim() === staffKey) match = true;
    if (match) {
      return {
        ok: true,
        staffNo: String(row[0]),
        name: String(row[1]),
        shift: String(row[2]),
        id: String(row[3]),
        dateRange: true
      };
    }
  }
  return { ok: false, error: 'This personal link is not valid.' };
}

function output(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function jsonp(obj, callback) {
  var text = JSON.stringify(obj);
  if (callback && /^[A-Za-z0-9_]+$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + text + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(text)
    .setMimeType(ContentService.MimeType.JSON);
}
