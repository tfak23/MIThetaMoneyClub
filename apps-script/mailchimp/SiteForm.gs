// ===========================
// Site forms — receives submissions from brothers.html and memorial.html
// ===========================
//
// Lives in the same Apps Script project as the Mailchimp files (the one bound
// to the All Roll Numbers Database), so it uses the API key already saved there.
//
// Setup (once):
//   1. Run setupSiteForm() and accept the permissions. It adds the "Site Submissions" tab.
//   2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
//   3. Put the web app URL in SITE_API in js/brothers.js.
//   4. Triggers > Add trigger: onSiteApproval, from spreadsheet, on edit.
//
// Ticking "Approved" is what changes the public page:
//   - an "Update" row puts the brother on the map with his city and blurb
//   - a "Missing" row takes him off the Missing Brothers list
// It also adds a missing brother to the Mailchimp list (see onSiteApproval).
//   - a "Passed" row adds him to the Deceased tab, which is what memorial.html reads

const SITE_FORM = {
  TAB: 'Site Submissions',
  HEADERS: ['Submitted', 'Type', 'Approved', 'Roll Number', 'Name', 'Class Year', 'Email', 'City', 'State',
    'Lat', 'Lng', 'Update', 'Submitted By', 'Mailchimp', 'Date Passed'],
  RESULT_COL: 14, // the Mailchimp column, where the script reports what it did
  MISSING_TAB: 'To Track Down',
  ALUMNI_TAB: 'Alumni',
  MEMBERS_TAB: 'Membership Status',
  DECEASED_TAB: 'Deceased',
  MAX_PER_DAY: 60
};

function setupSiteForm() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('SITE_FORM_SHEET_ID', ss.getId());
  let sheet = ss.getSheetByName(SITE_FORM.TAB);
  if (!sheet) {
    sheet = ss.insertSheet(SITE_FORM.TAB, ss.getSheets().length);
    sheet.getRange(1, 1, 1, SITE_FORM.HEADERS.length).setValues([SITE_FORM.HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  // Touch each service once so the permission prompt covers everything
  Maps.newGeocoder().geocode('Southfield, MI');
  Logger.log('Mailchimp audience: ' + getMcListId() + ', roll field: ' + getMcRollTag());
}

function siteFormSpreadsheet_() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SITE_FORM_SHEET_ID'));
}

function siteJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Approved rows for the public pages. Never returns emails or who submitted them. */
function doGet(e) {
  const ss = siteFormSpreadsheet_();
  if (e && e.parameter && e.parameter.page === 'memorial') return siteJson_({ ok: true, memorial: siteMemorial_(ss) });
  const sheet = ss.getSheetByName(SITE_FORM.TAB);
  const updates = [];
  const found = [];
  sheet.getDataRange().getValues().slice(1).forEach(function (r) {
    if (r[2] !== true) return;
    if (r[3]) found.push(String(r[3]));
    if (r[1] === 'Update') {
      updates.push({ r: String(r[3]), n: String(r[4]), y: siteYear_(r[5]), c: String(r[7]), s: String(r[8]), lat: r[9], lng: r[10], t: String(r[11]) });
    }
  });
  const gone = ss.getSheetByName(SITE_FORM.DECEASED_TAB).getDataRange().getValues().slice(1)
    .map(function (r) { return String(r[2]).trim(); }).filter(String);
  return siteJson_({ ok: true, updates: updates, found: found, gone: gone });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const d = JSON.parse(e.postData.contents);
    if (d.website) return siteJson_({ ok: true }); // hidden field: only bots fill it in

    const type = d.type === 'missing' ? 'Missing' : d.type === 'passed' ? 'Passed' : 'Update';
    const email = siteText_(d.email, 120).toLowerCase();
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(email)) return siteJson_({ ok: false, error: 'That email doesn\'t look right.' });

    const ss = siteFormSpreadsheet_();
    const sheet = ss.getSheetByName(SITE_FORM.TAB);
    const rows = sheet.getDataRange().getValues().slice(1);
    const dayAgo = Date.now() - 24 * 3600 * 1000;
    const recent = rows.filter(function (r) { return r[0] instanceof Date && r[0].getTime() > dayAgo; });
    if (recent.length >= SITE_FORM.MAX_PER_DAY) return siteJson_({ ok: false, error: 'We\'re getting a lot of these today. Please try again tomorrow.' });

    const row = { roll: '', name: '', year: '', city: '', state: '', lat: '', lng: '', text: '', from: '', passed: '' };
    if (type === 'Missing') {
      const m = siteFindMissing_(ss, siteText_(d.roll, 12));
      if (!m) return siteJson_({ ok: false, error: 'Pick a brother from the list.' });
      row.roll = m.roll; row.name = m.first + ' ' + m.last; row.year = m.year; row.first = m.first; row.last = m.last;
      row.from = siteText_(d.from, 80);
      const repeat = rows.some(function (r) { return r[1] === 'Missing' && String(r[3]) === m.roll && String(r[6]).toLowerCase() === email; });
      if (repeat) return siteJson_({ ok: true });
    } else if (type === 'Passed') {
      row.name = siteText_(d.name, 80);
      row.year = siteText_(d.year, 4).replace(/\D/g, '');
      row.text = siteText_(d.text, 400);
      row.from = siteText_(d.from, 80);
      const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.date || '');
      if (day) row.passed = Number(day[2]) + '/' + Number(day[3]) + '/' + day[1];
      if (!row.name) return siteJson_({ ok: false, error: 'Please add his name.' });
      const b = siteFindAlumnus_(ss, row.name, row.year);
      if (b) row.roll = b.roll;
    } else {
      row.name = siteText_(d.name, 80);
      row.year = siteText_(d.year, 4).replace(/\D/g, '');
      row.city = siteText_(d.city, 60);
      row.state = siteText_(d.state, 40);
      row.text = siteText_(d.text, 400);
      if (!row.name || !row.city || !row.state) return siteJson_({ ok: false, error: 'Please add your name, city and state.' });
      const a = siteFindAlumnus_(ss, row.name, row.year);
      if (a) { row.roll = a.roll; row.first = a.first; row.last = a.last; }
      const spot = siteGeocode_(row.city + ', ' + row.state);
      row.lat = spot.lat; row.lng = spot.lng;
    }

    let mc;
    if (type === 'Passed') {
      mc = !row.roll ? 'No roll number match: add him to the Deceased tab by hand'
        : siteIsDeceased_(ss, row.roll) ? 'Already on the Deceased tab' : 'Tick Approved to add him to the Deceased tab';
    } else {
      mc = row.roll && siteFindMissing_(ss, row.roll) ? 'Tick Approved to add him to the list' : siteMailchimpNote_(email, row.roll);
    }
    sheet.appendRow([new Date(), type, false, row.roll, row.name, row.year, email, row.city, row.state,
      row.lat, row.lng, row.text, row.from, mc, row.passed].map(siteSafe_));
    sheet.getRange(sheet.getLastRow(), 3).insertCheckboxes();
    return siteJson_({ ok: true });
  } catch (err) {
    Logger.log('Site form error: ' + err.message);
    return siteJson_({ ok: false, error: 'Something went wrong on our end.' });
  } finally {
    lock.releaseLock();
  }
}

function siteText_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().substring(0, max);
}

/** Stop typed text from being read as a formula. */
function siteSafe_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v;
}

function siteYear_(v) {
  const digits = String(v).replace(/\D/g, '');
  return digits ? '\u2019' + digits.slice(-2) : '';
}

function siteFindMissing_(ss, roll) {
  const rows = ss.getSheetByName(SITE_FORM.MISSING_TAB).getDataRange().getValues();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (/^214-\d{4}$/.test(roll) && String(r[8]).trim() === roll) {
      return { roll: roll, first: String(r[10]).trim(), last: String(r[12]).trim(), year: String(r[13]).replace(/\D/g, '') };
    }
  }
  return null;
}

/**
 * Match a typed name to the Alumni tab: last name plus first name, or last name plus
 * class year, since many brothers go by a nickname (Tony for Anthony).
 * Returns null unless exactly one brother fits.
 */
function siteFindAlumnus_(ss, name, year) {
  const clean = function (s) { return String(s).toLowerCase().replace(/[^a-z ]/g, '').trim(); };
  const typed = clean(name).split(/\s+/);
  const yy = year.slice(-2);
  const sameLast = ss.getSheetByName(SITE_FORM.ALUMNI_TAB).getDataRange().getValues().filter(function (r) {
    const last = clean(r[14]).split(' ').pop();
    return last && last === typed[typed.length - 1];
  });
  const sameFirst = sameLast.filter(function (r) { return clean(r[12]).split(' ')[0] === typed[0]; });
  const sameYear = sameLast.filter(function (r) { return yy && String(r[11]).replace(/\D/g, '') === yy; });
  const hits = sameFirst.length ? sameFirst : sameYear;
  if (hits.length !== 1) return null;
  return { roll: String(hits[0][8]).trim(), first: String(hits[0][12]).trim(), last: String(hits[0][14]).trim() };
}

function siteGeocode_(place) {
  try {
    const res = Maps.newGeocoder().geocode(place);
    const spot = res.results[0].geometry.location;
    return { lat: spot.lat, lng: spot.lng };
  } catch (err) {
    return { lat: '', lng: '' };
  }
}

/**
 * Runs when the sheet is edited (installable trigger). Ticking Approved on a missing
 * brother's row subscribes him in Mailchimp. The tick is the chapter vouching for him,
 * so there is no confirmation email. The result goes in the Mailchimp column.
 */
function onSiteApproval(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== SITE_FORM.TAB) return;
  if (e.range.getColumn() > 3 || e.range.getLastColumn() < 3) return;
  const ss = sheet.getParent();
  for (let n = Math.max(2, e.range.getRow()); n <= e.range.getLastRow(); n++) {
    const r = sheet.getRange(n, 1, 1, SITE_FORM.HEADERS.length).getValues()[0];
    if (r[2] !== true) continue;
    const roll = String(r[3]).trim();
    if (r[1] === 'Passed') { // the email on this row belongs to whoever told us, so stop here
      sheet.getRange(n, SITE_FORM.RESULT_COL).setValue(siteAddToDeceased_(ss, roll, r[14]));
      continue;
    }
    if (!r[6]) continue;
    const m = siteFindMissing_(ss, roll);
    if (r[1] !== 'Missing' && !m) continue;
    const name = String(r[4]).trim();
    const who = m || { roll: roll, first: name.split(' ')[0], last: name.split(' ').slice(1).join(' ') };
    sheet.getRange(n, SITE_FORM.RESULT_COL).setValue(siteAddToMailchimp_(String(r[6]).trim().toLowerCase(), who));
  }
}

function siteIsDeceased_(ss, roll) {
  return ss.getSheetByName(SITE_FORM.DECEASED_TAB).getDataRange().getValues()
    .some(function (r) { return String(r[2]).trim() === roll; });
}

/** Copy a brother from Membership Status to the Deceased tab. Changes nothing else. */
function siteAddToDeceased_(ss, roll, passed) {
  if (!roll) return 'No roll number match: add him to the Deceased tab by hand';
  if (siteIsDeceased_(ss, roll)) return 'Already on the Deceased tab';
  const m = ss.getSheetByName(SITE_FORM.MEMBERS_TAB).getDataRange().getValues()
    .filter(function (r) { return String(r[8]).trim() === roll; })[0];
  if (!m) return 'Not found on Membership Status: add him to the Deceased tab by hand';
  // 18 digit ID, status, roll, first, middle, last, joined, grad, passed, obituary, then address and phone
  ss.getSheetByName(SITE_FORM.DECEASED_TAB).appendRow([m[0], 'Deceased', roll, m[10], m[11], m[12], m[9], m[13], passed || '', '',
    m[2], m[3], m[4], m[5], m[6], m[7]]);
  return 'Added to the Deceased tab. Still to do by hand: Membership Status, Alumni, Mailchimp';
}

/** The Deceased tab, for the memorial page: name, class year and date passed. */
function siteMemorial_(ss) {
  const grad = {};
  ss.getSheetByName(SITE_FORM.MEMBERS_TAB).getDataRange().getValues().forEach(function (r) {
    grad[String(r[8]).trim()] = Number(r[13]) || 0;
  });
  return ss.getSheetByName(SITE_FORM.DECEASED_TAB).getDataRange().getDisplayValues().slice(1)
    .filter(function (r) { return r[2] && r[5]; })
    .map(function (r) {
      const joined = Number((/\d{4}$/.exec(r[6]) || [0])[0]);
      const known = grad[r[2].trim()];
      const year = r[7] || (known >= joined ? known : '');
      const middle = r[4].trim() ? r[4].trim().charAt(0) + '. ' : '';
      const b = { r: r[2].trim(), n: r[3].trim() + ' ' + middle + r[5].trim(), y: siteYear_(year || ''), d: r[8].trim() };
      if (/founder/i.test(r[1])) b.f = true;
      return b;
    });
}

/** Where this brother stands in Mailchimp, without changing anything. */
function siteMailchimpNote_(email, roll) {
  try {
    const members = mcGetAllMembers();
    const same = members.filter(function (m) { return m.email === email; })[0];
    if (same) return 'On file: ' + same.status;
    const other = roll && members.filter(function (m) { return m.roll === roll; })[0];
    if (other) return 'New email. Mailchimp has ' + other.email + ' (' + other.status + ')';
    return roll ? 'Not in Mailchimp' : 'No roll number match';
  } catch (err) {
    return 'Could not check: ' + err.message.substring(0, 150);
  }
}

/**
 * Subscribe a brother. Leaves alone anyone who unsubscribed, and anyone already on the
 * list under another working address.
 */
function siteAddToMailchimp_(email, who) {
  try {
    const members = mcGetAllMembers();
    const same = members.filter(function (m) { return m.email === email; })[0];
    if (same && same.status === 'subscribed') return 'Already on the list';
    if (same && same.status !== 'pending') return 'Not added: this email is ' + same.status + ' in Mailchimp';
    // "cleaned" means his old address bounced, so a new one is exactly what we want
    const other = members.filter(function (m) { return who.roll && m.roll === who.roll && m.email !== email && m.status !== 'cleaned'; })[0];
    if (other) return 'Not added: listed under ' + other.email + ' (' + other.status + ')';

    const fields = { FNAME: who.first, LNAME: who.last };
    fields[getMcRollTag()] = who.roll;
    const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, email)
      .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
    const res = UrlFetchApp.fetch(getMcBaseUrl() + '/lists/' + getMcListId() + '/members/' + hash + '?skip_merge_validation=true', {
      method: 'put',
      contentType: 'application/json',
      headers: { Authorization: 'Basic ' + Utilities.base64Encode('apikey:' + getMcApiKey()) },
      payload: JSON.stringify({ email_address: email, status_if_new: 'subscribed', status: 'subscribed', merge_fields: fields }),
      muteHttpExceptions: true
    });
    const body = JSON.parse(res.getContentText());
    if (res.getResponseCode() === 200 && body.status === 'subscribed') return 'Added to the list';
    return 'Failed: ' + String(body.detail || body.status).substring(0, 150);
  } catch (err) {
    return 'Failed: ' + err.message.substring(0, 150);
  }
}
