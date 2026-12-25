// Kleine Nachbildung der benutzten Google-Dienste, damit der echte Code lokal läuft.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

module.exports = function google(datei = 'Code.gs') {
  const w = {
    ich: 'halle@example.com', imWeb: false, jetzt: null, ja: true, mails: [], meldungen: [], fenster: [], logs: [], props: {}, cache: {},
    trigger: [], quote: 100, mailFehler: 0, auswahl: [], aktivesBlatt: null, versteckt: new Set(), blaetter: [], sperre: false, aliase: [],
  };
  // Beliebig verkettbares Objekt für reine Gestaltung
  const egal = (extra = {}) => new Proxy(function () {}, { get: (_, k) => (k in extra ? extra[k] : k === Symbol.toPrimitive ? undefined : () => egal(extra)), apply: () => egal(extra) });

  class Blatt {
    constructor(name) { this.name = name; this.max = 1000; this.z = {}; this.f = {}; this.filter = null; this.schutz = []; }
    getName() { return this.name; }
    getMaxRows() { return this.max; }
    getLastRow() { return Math.max(0, ...Object.keys(this.z).filter((k) => this.z[k] !== '').map((k) => +k.split(',')[0])); }
    letzteSpalte() { return Math.max(1, ...Object.keys(this.z).filter((k) => this.z[k] !== '').map((k) => +k.split(',')[1])); }
    getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), this.letzteSpalte()); }
    insertRowsAfter(_, n) { this.max += n; }
    insertRowsBefore(_, n) { this.max += n; }
    deleteRow(n) {
      if (this.max <= 2) throw new Error('letzte Zeile');
      const neu = {};
      for (const k in this.z) { const [r, c] = k.split(',').map(Number); if (r !== n) neu[(r > n ? r - 1 : r) + ',' + c] = this.z[k]; }
      this.z = neu; this.max--;
    }
    clear() { this.z = {}; }
    isRowHiddenByFilter(z) { return w.versteckt.has(z); }
    isRowHiddenByUser() { return false; }
    getActiveRangeList() { return { getRanges: () => w.auswahl.map(([a, n]) => ({ getRow: () => a, getNumRows: () => n })) }; }
    getFilter() { return this.filter; }
    getProtections() { return this.schutz; }
    protect() { const p = egal({ canDomainEdit: () => false, getEditors: () => [] }); this.schutz.push(p); return p; }
    setFrozenRows() {} setColumnWidth() {} hideColumns() {} setHiddenGridlines() {}
    getRange(r, c, h = 1, b = 1) {
      const blatt = this;
      if (r < 1 || r + h - 1 > this.max) throw new Error('Bereich außerhalb');
      const setze = (i, j, v) => {
        const k = r + i + ',' + (c + j);
        if (typeof v === 'string' && v.startsWith('=')) throw new Error('FORMEL geschrieben');
        // Google macht aus "00123" ohne Textformat die Zahl 123.
        if (typeof v === 'string' && blatt.f[k] !== '@' && /^\d+$/.test(v)) v = Number(v);
        blatt.z[k] = v;
      };
      const obj = {
        getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: b }, (_, j) => blatt.z[r + i + ',' + (c + j)] ?? '')),
        setValues(v) { if (v.length !== h || v.some((x) => x.length !== b)) throw new Error('Größe passt nicht'); v.forEach((x, i) => x.forEach((y, j) => setze(i, j, y))); return p; },
        setValue(v) { setze(0, 0, v); return p; },
        setFormula(v) { blatt.z[r + ',' + c] = 'FORMEL ' + v; return p; },
        setNumberFormat(f) { for (let i = 0; i < h; i++) for (let j = 0; j < b; j++) blatt.f[r + i + ',' + (c + j)] = f; return p; },
        setNumberFormats(f) { f.forEach((x, i) => x.forEach((y, j) => { blatt.f[r + i + ',' + (c + j)] = y; })); return p; },
        createFilter() { blatt.filter = {}; return blatt.filter; },
      };
      const p = new Proxy(obj, { get: (o, k) => (k in o ? o[k] : () => p) });
      return p;
    }
  }
  const mappe = {
    getSheetByName: (n) => w.blaetter.find((b) => b.name === n) || null,
    insertSheet: (n) => { const b = new Blatt(n); w.blaetter.push(b); return b; },
    getNumSheets: () => w.blaetter.length, getActiveSheet: () => w.aktivesBlatt || mappe.getSheetByName('Anmeldungen'),
    setActiveSheet() {}, moveActiveSheet() {}, toast: (t) => w.meldungen.push(t),
  };
  const menue = new Proxy({}, { get: () => () => menue });
  const ui = {
    ButtonSet: { YES_NO: 1, OK: 2 }, Button: { YES: 'ja', NO: 'nein' }, createMenu: () => menue,
    alert: (...a) => { w.meldungen.push(a.filter((x) => typeof x === 'string').join(' | ')); return w.ja ? 'ja' : 'nein'; },
    showModalDialog: (h, titel) => w.fenster.push({ titel, html: h.html }),
  };
  const ausgabe = (html) => { const o = { html, setWidth: () => o, setHeight: () => o, setTitle: () => o, addMetaTag: () => o }; return o; };
  class Zeit extends Date {
    constructor(...a) { if (a.length) super(...a); else super(w.jetzt ?? Date.now()); }
    static now() { return w.jetzt ?? Date.now(); }
  }
  // Mails mit Alias und normale Mails landen in derselben Liste.
  const senden = (m) => { if (w.mailFehler > 0) { w.mailFehler--; throw new Error('kaputt ' + m.to); } w.mails.push({ ...m, vonKonto: w.ich }); };
  const ctx = {
    console: { log: (...a) => w.logs.push(a.join(' ')), error: (...a) => w.logs.push(a.join(' ')) }, Date: Zeit,
    SpreadsheetApp: {
      getActive: () => mappe, flush() {}, ProtectionType: { SHEET: 1 }, newDataValidation: () => egal(),
      getUi: () => { if (w.imWeb) throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); return ui; },
    },
    LockService: { getScriptLock: () => ({ tryLock: () => { if (w.sperre) return false; w.sperre = true; return true; }, releaseLock: () => { w.sperre = false; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => w.props[k] ?? null, setProperty: (k, v) => { w.props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: (k) => w.cache[k] ?? null, put: (k, v) => { w.cache[k] = String(v); } }) },
    Session: { getActiveUser: () => ({ getEmail: () => (w.imWeb ? '' : w.ich) }), getEffectiveUser: () => ({ getEmail: () => w.ich }), getScriptTimeZone: () => 'Europe/Berlin' },
    Utilities: {
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, getUuid: () => crypto.randomUUID(),
      computeDigest: (_, t) => [...crypto.createHash('sha256').update(t).digest()].map((b) => (b > 127 ? b - 256 : b)),
      formatDate: (d, tz, f) => {
        const t = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
        return f.replace('yyyy', t.year).replace('MM', t.month).replace('dd', t.day).replace('HH', t.hour).replace('mm', t.minute);
      },
    },
    MailApp: { getRemainingDailyQuota: () => w.quote, sendEmail: senden },
    GmailApp: { getAliases: () => w.aliase, sendEmail: (to, subject, body, o) => senden({ to, subject, body, ...o }) },
    ScriptApp: { getProjectTriggers: () => [...w.trigger], deleteTrigger: (t) => { w.trigger = w.trigger.filter((x) => x !== t); }, newTrigger: (n) => egal({ create: () => {}, timeBased: () => { w.trigger.push(n); return egal(); } }) },
    ContentService: { MimeType: { JAVASCRIPT: 'text/javascript', JSON: 'application/json' }, createTextOutput: (t) => ({ inhalt: t, setMimeType(m) { this.typ = m; return this; } }) },
    HtmlService: { createHtmlOutput: ausgabe },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', datei), 'utf8'), ctx);
  w.g = ctx;
  w.js = (code) => vm.runInContext(code, ctx);
  w.zeilen = (blatt = 'ANMELDUNGEN') => w.js(`lesen_(BLATT.${blatt}).zeilen`);
  w.setze = (name, wert) => {
    const b = mappe.getSheetByName('Einstellungen');
    const i = b.getDataRange().getValues().findIndex((z) => z[0] === name);
    if (i < 0) throw new Error('Einstellung fehlt: ' + name);
    b.getRange(i + 1, 2).setValue(wert);
  };
  w.post = (d) => { w.imWeb = true; try { return JSON.parse(ctx.doPost({ postData: { contents: typeof d === 'string' ? d : JSON.stringify(d) } }).inhalt); } finally { w.imWeb = false; } };
  w.waehle = (...ids) => { w.auswahl = ids.map((id) => [w.zeilen().find((a) => a.id === id)._zeile, 1]); };
  w.fensterRuf = (aktion, d) => ctx.fensterAufruf(JSON.parse(/var D = (.*);/.exec(w.fenster.at(-1).html)[1]).schluessel, aktion, d);
  w.einrichten = (web = 'https://script.google.com/macros/s/TEST/exec') => {
    ctx.menuEinrichten();
    Object.entries({ 'Name der Halle': 'Padel Musterstadt', 'Mailadresse der Halle': 'info@halle.example', 'Web-App-Adresse': web, 'Kategorie in Playtomic': 'Firmenfitness',
      'Datenschutzhinweis': 'Wir nutzen deine Daten nur für die Freischaltung.', 'Link zur Datenschutzerklärung': 'https://halle.example/datenschutz' }).forEach(([k, v]) => w.setze(k, v));
    return w;
  };
  return w;
};
