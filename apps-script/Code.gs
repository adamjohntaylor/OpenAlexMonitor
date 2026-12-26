/**
 * Open Alex Monitor: email script.
 *
 * Emails one RIS file, as an attachment, to one address. It runs in your own
 * Google account. The address and the passphrase are NOT in this file. They are
 * kept in Project Settings > Script Properties:
 *
 *   OAM_TO          the address that receives the files
 *   OAM_PASSPHRASE  at least 12 characters; the app sends the same words
 *
 * The app posts JSON as text/plain:
 *   { passphrase, action: "check" }                       tests the link, sends nothing
 *   { passphrase, action: "send", id, filename, ris, count }
 * and reads back { ok: true, ... } or { ok: false, error: "..." }.
 */
var MIN_PASSPHRASE = 12;
var MAX_RIS_CHARS = 5000000;

function doPost(e) {
  try {
    return reply_(handle_(e && e.postData ? e.postData.contents : ''));
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, error: 'script-error', detail: String(err && err.message || err) });
  }
}

/** Opening the script's address in a browser shows this line and nothing else. */
function doGet() {
  return ContentService.createTextOutput('The Open Alex Monitor email script is running.');
}

/** Run this once from the editor. It asks for permission and checks the two properties. */
function checkSetup() {
  var s = settings_();
  console.log(s.error ? 'NOT READY: ' + s.error
    : 'READY. Emails left today: ' + MailApp.getRemainingDailyQuota());
}

function handle_(body) {
  var s = settings_();
  if (s.error) return { ok: false, error: 'not-set-up', detail: s.error };

  var req;
  try { req = JSON.parse(body); } catch (err) { req = null; }
  if (!req || typeof req !== 'object') return { ok: false, error: 'bad-request' };
  if (typeof req.passphrase !== 'string' || req.passphrase.trim() !== s.passphrase) {
    return { ok: false, error: 'wrong-passphrase' };
  }
  if (req.action === 'check') return { ok: true, action: 'check' };
  if (req.action !== 'send') return { ok: false, error: 'bad-request' };

  if (!/^[\w-]{8,64}$/.test(req.id || '')) return { ok: false, error: 'bad-request' };
  if (!/^[\w .-]{1,80}\.ris$/.test(req.filename || '')) return { ok: false, error: 'bad-request' };
  if (typeof req.ris !== 'string' || !/^\uFEFF?TY  - /.test(req.ris)) return { ok: false, error: 'not-ris' };
  if (req.ris.length > MAX_RIS_CHARS) return { ok: false, error: 'too-big' };

  // One request at a time, and the same id is never emailed twice. If the phone
  // loses the reply and tries again, it is told about the first email instead.
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get('sent-' + req.id)) return { ok: true, action: 'send', id: req.id, repeat: true };
    if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: 'daily-limit' };

    var n = Math.floor(Number(req.count)) || 0;
    MailApp.sendEmail({
      to: s.to,
      subject: 'Open Alex Monitor: ' + (n === 1 ? '1 article' : n + ' articles'),
      body: 'The RIS file is attached.\n\nSent by Open Alex Monitor.',
      name: 'Open Alex Monitor',
      attachments: [Utilities.newBlob('', 'application/x-research-info-systems', req.filename)
        .setDataFromString(req.ris, 'UTF-8')]
    });
    cache.put('sent-' + req.id, '1', 21600);
    return { ok: true, action: 'send', id: req.id };
  } finally {
    lock.releaseLock();
  }
}

function settings_() {
  var p = PropertiesService.getScriptProperties();
  var to = (p.getProperty('OAM_TO') || '').trim();
  var pass = (p.getProperty('OAM_PASSPHRASE') || '').trim();
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to)) return { error: 'OAM_TO must hold one email address' };
  if (pass.length < MIN_PASSPHRASE) return { error: 'OAM_PASSPHRASE must have at least ' + MIN_PASSPHRASE + ' characters' };
  return { to: to, passphrase: pass };
}

function reply_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
