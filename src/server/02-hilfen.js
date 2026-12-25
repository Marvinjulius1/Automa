// ---------- Reine Hilfsfunktionen ----------
// Funktionen mit _ am Ende kann niemand von außen aufrufen (Regel von Apps Script).

function Hinweis_(text) { const e = new Error(text); e.hinweis = true; return e; }

function zweistellig_(n) { return ('0' + n).slice(-2); }

// Liest TT.MM.JJJJ, JJJJ-MM-TT oder ein Datum. Ergebnis: [Jahr, Monat, Tag] oder null.
function datumLesen_(wert) {
  if (Object.prototype.toString.call(wert) === '[object Date]') {
    if (isNaN(wert.getTime())) return null;
    return Utilities.formatDate(wert, Session.getScriptTimeZone(), 'yyyy-MM-dd').split('-').map(Number);
  }
  const s = String(wert == null ? '' : wert).trim();
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  let t;
  if (m) t = [Number(m[3]), Number(m[2]), Number(m[1])];
  else if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) t = [Number(m[1]), Number(m[2]), Number(m[3])];
  else return null;
  const d = new Date(Date.UTC(t[0], t[1] - 1, t[2]));
  return d.getUTCFullYear() === t[0] && d.getUTCMonth() === t[1] - 1 && d.getUTCDate() === t[2] ? t : null;
}
function datumIso_(wert) {
  const t = datumLesen_(wert);
  if (!t) throw Hinweis_('Ungültiges Datum.');
  return t[0] + '-' + zweistellig_(t[1]) + '-' + zweistellig_(t[2]);
}
function datumDeutsch_(wert) {
  const t = datumLesen_(wert);
  return t ? zweistellig_(t[2]) + '.' + zweistellig_(t[1]) + '.' + t[0] : '';
}
// 31.01. + 1 Monat = 28./29.02.
function plusMonate_(datum, monate) {
  const t = datumLesen_(datum);
  const ziel = new Date(Date.UTC(t[0], t[1] - 1 + monate, 1));
  const j = ziel.getUTCFullYear(), mo = ziel.getUTCMonth();
  const letzter = new Date(Date.UTC(j, mo + 1, 0)).getUTCDate();
  return zweistellig_(Math.min(t[2], letzter)) + '.' + zweistellig_(mo + 1) + '.' + j;
}
function plusTage_(datum, tage) { return new Date(datum.getTime() + tage * 86400000); }

// Text, der mit = + - @ beginnt, könnte als Formel ausgeführt werden.
function zelleSicher_(wert) {
  return typeof wert === 'string' && /^[=+\-@\t\r]/.test(wert) ? ' ' + wert : wert;
}
function csvZelle_(wert) {
  let s = String(wert == null ? '' : wert).trim();
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function csvBauen_(anmeldungen, exp) {
  const zeilen = [CSV_SPALTEN.map((s) => s[0]).join(',')];
  anmeldungen.forEach((a) => zeilen.push(CSV_SPALTEN.map((s) => csvZelle_(s[1](a, exp))).join(',')));
  return zeilen.join('\r\n') + '\r\n';
}

// Ersetzt Platzhalter in einem Durchgang. Eingaben von Spielern werden nicht erneut ersetzt.
function platzhalter_(text, werte) {
  return String(text).replace(/\{\{(\w+)\}\}/g, (alles, k) => (Object.prototype.hasOwnProperty.call(werte, k) ? String(werte[k]) : alles));
}

function jsonFuerHtml_(daten) {
  return JSON.stringify(daten).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function helligkeit_(hex) {
  const f = [1, 3, 5].map((i) => parseInt(hex.substr(i, 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
}
function kontrast_(a, b) {
  const x = helligkeit_(a), y = helligkeit_(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function istFarbe_(s) { return /^#[0-9a-f]{6}$/i.test(s); }
function istLink_(s) { return /^https:\/\/[^\s"'<>]+$/i.test(s); }
function istWebapp_(s) { return /^https:\/\/script\.google\.com\/[\w./-]+\/exec$/.test(s); }

function pruefwert_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map((b) => zweistelligHex_(b)).join('');
}
function zweistelligHex_(b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }
function zufall_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
