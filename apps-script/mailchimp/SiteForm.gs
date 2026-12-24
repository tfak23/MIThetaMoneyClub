// ===========================
// Site forms — receives submissions from brothers.html
// ===========================
//
// Lives in the same Apps Script project as the Mailchimp files (the one bound
// to the All Roll Numbers Database), so it uses the API key already saved there.
//
// Setup (once):
//   1. Run setupSiteForm() and accept the permissions. It adds the "Site Submissions" tab.
//   2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
//   3. Put the web app URL in SITE_API in js/brothers.js.
//
// Ticking "Approved" is what changes the public page:
//   - an "Update" row puts the brother on the map with his city and blurb
//   - a "Missing" row takes him off the Missing Brothers list

const SITE_FORM = {
  TAB: 'Site Submissions',
  HEADERS: ['Submitted', 'Type', 'Approved', 'Roll Number', 'Name', 'Class Year', 'Email', 'City', 'State',
    'Lat', 'Lng', 'Update', 'Submitted By', 'Mailchimp'],
  MISSING_TAB: 'To Track Down',
  ALUMNI_TAB: 'Alumni',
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
  MailApp.getRemainingDailyQuota();
  Logger.log('Mailchimp audience: ' + getMcListId() + ', roll field: ' + getMcRollTag());
}

function siteFormSpreadsheet_() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SITE_FORM_SHEET_ID'));
}

function siteJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Approved rows for the public page. Never returns emails or who submitted them. */
function doGet() {
  const sheet = siteFormSpreadsheet_().getSheetByName(SITE_FORM.TAB);
  const updates = [];
  const found = [];
  sheet.getDataRange().getValues().slice(1).forEach(function (r) {
    if (r[2] !== true) return;
    if (r[3]) found.push(String(r[3]));
    if (r[1] === 'Update') {
      updates.push({ r: String(r[3]), n: String(r[4]), y: siteYear_(r[5]), c: String(r[7]), s: String(r[8]), lat: r[9], lng: r[10], t: String(r[11]) });
    }
  });
  return siteJson_({ ok: true, updates: updates, found: found });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const d = JSON.parse(e.postData.contents);
    if (d.website) return siteJson_({ ok: true }); // hidden field: only bots fill it in

    const type = d.type === 'missing' ? 'Missing' : 'Update';
    const email = siteText_(d.email, 120).toLowerCase();
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(email)) return siteJson_({ ok: false, error: 'That email doesn\'t look right.' });

    const ss = siteFormSpreadsheet_();
    const sheet = ss.getSheetByName(SITE_FORM.TAB);
    const rows = sheet.getDataRange().getValues().slice(1);
    const dayAgo = Date.now() - 24 * 3600 * 1000;
    const recent = rows.filter(function (r) { return r[0] instanceof Date && r[0].getTime() > dayAgo; });
    if (recent.length >= SITE_FORM.MAX_PER_DAY) return siteJson_({ ok: false, error: 'We\'re getting a lot of these today. Please try again tomorrow.' });

    const row = { roll: '', name: '', year: '', city: '', state: '', lat: '', lng: '', text: '', from: '' };
    if (type === 'Missing') {
      const m = siteFindMissing_(ss, siteText_(d.roll, 12));
      if (!m) return siteJson_({ ok: false, error: 'Pick a brother from the list.' });
      row.roll = m.roll; row.name = m.first + ' ' + m.last; row.year = m.year; row.first = m.first; row.last = m.last;
      row.from = siteText_(d.from, 80);
      const repeat = rows.some(function (r) { return r[1] === 'Missing' && String(r[3]) === m.roll && String(r[6]).toLowerCase() === email; });
      if (repeat) return siteJson_({ ok: true });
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

    const mc = row.roll ? siteAddToMailchimp_(email, row) : 'Not added: no roll number match';
    sheet.appendRow([new Date(), type, false, row.roll, row.name, row.year, email, row.city, row.state,
      row.lat, row.lng, row.text, row.from, mc].map(siteSafe_));
    sheet.getRange(sheet.getLastRow(), 3).insertCheckboxes();
    siteNotify_(ss, type, row, mc);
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

/** Match a typed name to the Alumni tab. Returns null unless exactly one brother fits. */
function siteFindAlumnus_(ss, name, year) {
  const clean = function (s) { return String(s).toLowerCase().replace(/[^a-z ]/g, '').trim(); };
  const typed = clean(name).split(/\s+/);
  const yy = year.slice(-2);
  const hits = ss.getSheetByName(SITE_FORM.ALUMNI_TAB).getDataRange().getValues().filter(function (r) {
    const last = clean(r[14]).split(' ').pop();
    if (!last || last !== typed[typed.length - 1]) return false;
    const first = clean(r[12]);
    return first === typed[0] || (yy && String(r[11]).replace(/\D/g, '') === yy && first.charAt(0) === typed[0].charAt(0));
  });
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
 * Invite an email to the Mailchimp audience. New contacts go in as "pending", so
 * Mailchimp asks them to confirm: anyone can type an email into a public form.
 * Existing contacts are never changed, which also leaves unsubscribes alone.
 */
function siteAddToMailchimp_(email, row) {
  try {
    const members = mcGetAllMembers();
    for (let i = 0; i < members.length; i++) {
      if (members[i].email === email) return 'Already there: ' + members[i].status;
    }
    for (let i = 0; i < members.length; i++) {
      if (members[i].roll === row.roll) return 'Not added: listed under ' + members[i].email + ' (' + members[i].status + ')';
    }
    const fields = { FNAME: row.first, LNAME: row.last };
    fields[getMcRollTag()] = row.roll;
    const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, email)
      .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
    const res = UrlFetchApp.fetch(getMcBaseUrl() + '/lists/' + getMcListId() + '/members/' + hash + '?skip_merge_validation=true', {
      method: 'put',
      contentType: 'application/json',
      headers: { Authorization: 'Basic ' + Utilities.base64Encode('apikey:' + getMcApiKey()) },
      payload: JSON.stringify({ email_address: email, status_if_new: 'pending', merge_fields: fields }),
      muteHttpExceptions: true
    });
    if (res.getResponseCode() === 200) return 'Invited: waiting for him to confirm';
    return 'Failed: ' + res.getContentText().substring(0, 150);
  } catch (err) {
    return 'Failed: ' + err.message.substring(0, 150);
  }
}

/** Tell the sheet's owner there is something to approve, without eating the campaign quota. */
function siteNotify_(ss, type, row, mc) {
  try {
    if (MailApp.getRemainingDailyQuota() < 30) return;
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
      type === 'Missing' ? 'Missing brother lead: ' + row.name : 'Brother update to approve: ' + row.name,
      (type === 'Missing' ? 'Someone sent an email for ' : 'New update from ') + row.name + '.\n\n'
        + (row.text ? row.text + '\n\n' : '') + 'Mailchimp: ' + mc + '\n\nTick Approved on the ' + SITE_FORM.TAB + ' tab:\n' + ss.getUrl());
  } catch (err) {
    Logger.log('Notify failed: ' + err.message);
  }
}
