/**
 * Automa: Firmenfitness-Anmeldungen für Padelhallen.
 * Automatisch erzeugt. Änderungen bitte in src/ machen.
 * Enthält "QR Code Generator for JavaScript", (c) Kazuhiko Arase, MIT-Lizenz.
 *
 * Zugriff nur auf diese eine Tabelle:
 * @OnlyCurrentDoc
 */
// ---------- Zentrale Angaben ----------
// Der Name der Software steht nur hier.
const APP = { name: 'Automa', version: '0.1.0' };

// Spalten der Playtomic-Importdatei: genau diese Namen, genau diese Reihenfolge.
// Vor dem Livegang mit der Beispieldatei aus dem Playtomic Manager abgleichen.
const CSV_SPALTEN = [
  ['name', (a) => a.vorname + ' ' + a.nachname],
  ['email', (a) => a.email],
  ['phone_number', () => ''],
  ['gender', () => ''],
  ['birthdate', (a) => datumIso_(a.geburtsdatum)],
  ['category_name', (a, exp) => exp.kategorie],
  ['category_expires', (a, exp) => datumIso_(exp.ablauf)],
  ['benefit_price_id', () => ''],
  ['next_due_date', () => ''],
];

const S = {
  NEU: 'Neu',
  KORRIGIERT: 'Korrektur eingereicht',
  GEPRUEFT: 'Geprüft',
  EXPORTIERT: 'Exportiert',
  EINGETRAGEN: 'In Playtomic eingetragen',
  ABGELEHNT: 'Abgelehnt',
};

// Erlaubte Statuswechsel. Alles andere wird abgewiesen.
const WECHSEL = {
  [S.NEU]: [S.GEPRUEFT, S.ABGELEHNT],
  [S.KORRIGIERT]: [S.GEPRUEFT, S.ABGELEHNT],
  [S.GEPRUEFT]: [S.NEU, S.EXPORTIERT, S.ABGELEHNT],
  [S.EXPORTIERT]: [S.GEPRUEFT, S.EINGETRAGEN, S.ABGELEHNT],
  [S.ABGELEHNT]: [S.KORRIGIERT],
  [S.EINGETRAGEN]: [],
};

const M = {
  WARTET: 'wartet',
  SENDET: 'wird gesendet',
  VERSENDET: 'versendet',
  TEST: 'Test: an Hallen-Konto gesendet',
  FEHLER: 'Fehler',
  UNKLAR: 'unklar',
  ENTFAELLT: 'entfällt',
};

// Tabellenblätter. t = Text, d = Zeitpunkt, z = Zahl, h = ausgeblendet
const BLATT = {
  ANMELDUNGEN: {
    name: 'Anmeldungen',
    spalten: {
      status: ['Status', 't', 170], eingang: ['Eingang', 'd', 130],
      vorname: ['Vorname', 't', 120], nachname: ['Nachname', 't', 130],
      email: ['Playtomic-Mail', 't', 220], mitgliedsId: ['Mitglieds-ID', 't', 130],
      geburtsdatum: ['Geburtsdatum', 't', 110], anbieter: ['Anbieter', 't', 140],
      zusatz: ['Zusatzangaben', 't', 180], hinweis: ['Hinweis', 't', 180],
      gruende: ['Ablehnungsgründe', 't', 220], freitext: ['Freitext', 't', 180],
      exportNr: ['Export-Nr.', 't', 90], mail: ['Mail', 't', 180],
      geaendert: ['Geändert', 'd', 130], bearbeiter: ['Bearbeiter', 't', 180],
      id: ['ID', 't', 120], grundKeys: ['Grund-Codes', 't', 90, 'h'],
      felder: ['Korrekturfelder', 't', 90, 'h'], linkHash: ['Link-Prüfwert', 't', 90, 'h'],
      linkBis: ['Link gültig bis', 'd', 130, 'h'], runde: ['Ablehnung Nr.', 't', 90, 'h'],
    },
  },
  EXPORTE: {
    name: 'Exporte',
    spalten: {
      nr: ['Export-Nr.', 't', 90], datum: ['Datum', 'd', 130], anzahl: ['Anzahl', 'z', 80],
      bearbeiter: ['Bearbeiter', 't', 200], kategorie: ['Kategorie', 't', 180],
      ablauf: ['Gültig bis', 't', 110], bestaetigt: ['Bestätigt am', 'd', 130],
      bestaetigtVon: ['Bestätigt von', 't', 200],
    },
  },
  POST: {
    name: 'Postausgang',
    spalten: {
      schluessel: ['Vorgang', 't', 220], anmeldung: ['ID', 't', 120], art: ['Art', 't', 120],
      status: ['Status', 't', 210], versuche: ['Versuche', 'z', 80], zeit: ['Zeitpunkt', 'd', 130],
    },
  },
  PROTOKOLL: {
    name: 'Protokoll',
    spalten: {
      zeit: ['Zeitpunkt', 'd', 130], anmeldung: ['ID', 't', 120], von: ['Von', 't', 180],
      nach: ['Nach', 't', 180], bearbeiter: ['Bearbeiter', 't', 220],
    },
  },
  FELDER: {
    name: 'Zusatzfelder',
    spalten: { name: ['Bezeichnung', 't', 260], pflicht: ['Pflicht (ja/nein)', 't', 130] },
  },
  ANBIETER: {
    name: 'Anbieter',
    spalten: {
      name: ['Name', 't', 220], regel: ['Prüfregel Mitglieds-ID (leer = nur ausgefüllt)', 't', 320],
      hilfe: ['Hilfetext im Formular', 't', 320],
    },
  },
};
const BLATT_START = 'Start';
const BLATT_EINSTELLUNGEN = 'Einstellungen';
const BLATT_MAILTEXTE = 'Mailtexte';

// key: [Bezeichnung, Startwert, Erklärung]
const EINSTELLUNGEN = {
  club: ['Name der Halle', '', 'Erscheint im Formular und als Absendername der Mails.'],
  antwortAn: ['Mailadresse der Halle', '', 'Antworten der Spieler gehen hierhin.'],
  testmodus: ['Testmodus', 'ja', 'ja = alle Mails gehen nur an das Hallen-Konto. Zum Start auf nein stellen.'],
  webapp: ['Web-App-Adresse', '', 'Aus "Bereitstellen" kopieren. Endet auf /exec.'],
  formularseite: ['Seite mit dem Formular', '', 'Adresse der Unterseite eurer Website, auf der das Formular eingebaut ist. Leer = direkter Link.'],
  kategorie: ['Kategorie in Playtomic', '', 'Muss exakt so heißen wie im Playtomic Manager.'],
  laufzeit: ['Laufzeit in Monaten', '12', 'So lange gilt der Vorteil ab Exportdatum.'],
  datenschutzText: ['Datenschutzhinweis', '', 'Pflicht. Kurzer Text unter dem Formular.'],
  datenschutzLink: ['Link zur Datenschutzerklärung', '', 'Pflicht. Beginnt mit https://'],
  titel: ['Überschrift', 'Firmenfitness anmelden', 'Überschrift des Formulars.'],
  einleitung: ['Einleitung', 'Trag deine Daten ein. Wir prüfen sie und schalten deinen Vorteil in Playtomic frei.', 'Text unter der Überschrift.'],
  hinweisText: ['Playtomic-Hinweis', 'Markiere unseren Club in Playtomic zuerst mit „Gefällt mir“. Verwende hier dieselbe Mailadresse wie in Playtomic.', 'Gut sichtbarer Kasten im Formular.'],
  hinweisLink: ['Link zum Club in Playtomic', '', 'Optional. Beginnt mit https://'],
  hinweisHaken: ['Text der Bestätigung', 'Ich habe den Club mit „Gefällt mir“ markiert und verwende meine Playtomic-Mailadresse.', 'Text neben dem Kästchen.'],
  logo: ['Logo-Adresse', '', 'Optional. Adresse des Logos auf eurer Website, beginnt mit https://'],
  farbeAkzent: ['Akzentfarbe', '#111111', 'Farbe des Buttons, zum Beispiel #111111.'],
  farbeText: ['Textfarbe', '#111111', ''],
  farbeGrund: ['Hintergrundfarbe', '#ffffff', ''],
  rundung: ['Rundung in Pixel', '12', '0 = eckig, 24 = sehr rund.'],
  linkTage: ['Korrektur-Link gültig (Tage)', '14', ''],
  loeschEingetragen: ['Löschen nach Eintragung (Tage)', '7', 'Danach wird die Anmeldung automatisch gelöscht.'],
  loeschAbgelehnt: ['Löschen nach Ablehnung (Tage)', '30', 'Frühestens, wenn der Korrektur-Link abgelaufen ist.'],
};

const FELDER = {
  vorname: { label: 'Vorname', auto: 'given-name', max: 60 },
  nachname: { label: 'Nachname', auto: 'family-name', max: 60 },
  email: { label: 'Playtomic-Mailadresse', auto: 'email', typ: 'email', max: 120 },
  mitgliedsId: { label: 'Mitglieds-ID', auto: 'off', max: 60 },
  geburtsdatum: { label: 'Geburtsdatum', auto: 'bday', typ: 'datum', max: 10, hilfe: 'TT.MM.JJJJ' },
};

const GRUENDE = {
  mitgliedsId: { label: 'Falsche Mitglieds-ID', felder: ['mitgliedsId'] },
  email: { label: 'Playtomic-Mail nicht gefunden', felder: ['email'] },
  like: { label: 'Club nicht mit „Gefällt mir“ markiert', felder: ['bestaetigung'] },
  daten: { label: 'Falsche persönliche Daten', felder: ['vorname', 'nachname', 'geburtsdatum'] },
  sonstiges: { label: 'Sonstiges', felder: [] },
};

// ---------- Alle sichtbaren Texte ----------
const T = {
  formular: {
    absenden: 'Anmeldung absenden', sendet: 'Wird gesendet …', pflicht: 'Pflichtfeld', optional: 'optional',
    anbieter: 'Anbieter', playtomicLink: 'Club in Playtomic öffnen', datenschutzLink: 'Datenschutzerklärung',
    bitteWaehlen: 'Bitte wählen', fehlerTitel: 'Bitte prüfe deine Angaben.',
    dankeTitel: 'Danke, deine Anmeldung ist da.', dankeText: 'Wir prüfen deine Angaben. Sobald dein Vorteil freigeschaltet ist, bekommst du eine Mail.',
    korrekturTitel: 'Angaben korrigieren', korrekturText: 'Bitte korrigiere nur die folgenden Angaben.',
    korrekturAbsenden: 'Korrektur absenden', korrekturDanke: 'Danke, deine Korrektur ist da.',
    linkUngueltig: 'Dieser Link ist abgelaufen oder wurde schon verwendet. Bitte melde dich bei der Halle.',
    laedt: 'Wird geladen …', netz: 'Das hat nicht geklappt. Prüfe deine Internetverbindung und versuche es noch einmal.',
    vorschau: 'Das ist nur eine Vorschau. Es wurde nichts gesendet.',
    geschlossen: 'Das Formular ist noch nicht verfügbar. Bitte schau später noch einmal vorbei.',
  },
  fehler: {
    leer: 'Bitte ausfüllen.', lang: 'Diese Angabe ist zu lang.', zeichen: 'Diese Angabe enthält Zeichen, die nicht erlaubt sind.',
    email: 'Bitte gib eine gültige Mailadresse ein.', datum: 'Bitte gib ein gültiges Datum ein, zum Beispiel 24.03.1990.',
    regel: 'Diese Mitglieds-ID hat nicht das erwartete Format.', haken: 'Bitte bestätige diesen Punkt.',
    anbieter: 'Bitte wähle deinen Anbieter.', viele: 'Gerade gehen sehr viele Anmeldungen ein. Bitte versuche es in ein paar Minuten noch einmal.',
    allgemein: 'Das hat leider nicht geklappt. Bitte versuche es später noch einmal.',
  },
};

// Startwerte der Mailtexte: Name: [Betreff, Text]
const MAILTEXTE = {
  'Freischaltung': ['Dein Firmenfitness-Vorteil bei {{club}} ist aktiv',
    'Hallo {{vorname}},\n\ndein Firmenfitness-Vorteil bei {{club}} ist jetzt in Playtomic freigeschaltet. Du kannst ab sofort buchen.\n\nViel Spaß auf dem Court!\n{{club}}'],
  'Ablehnung': ['Bitte prüfe deine Anmeldung bei {{club}}',
    'Hallo {{vorname}},\n\nwir konnten deine Firmenfitness-Anmeldung noch nicht freischalten.\n\n{{gruende}}\n\n{{korrektur}}\n\nBei Fragen antworte einfach auf diese Mail.\n{{club}}'],
  'Baustein: Korrektur-Link': ['',
    'Hier kannst du deine Angaben korrigieren:\n{{korrekturlink}}\n\nDer Link gilt bis {{gueltig_bis}} und funktioniert einmal.'],
  'Grund: Falsche Mitglieds-ID': ['', '1. Öffne die App deines Firmenfitness-Anbieters.\n2. Suche dort deine Mitglieds-ID.\n3. Übertrage sie genau so in das Korrektur-Formular.'],
  'Grund: Playtomic-Mail nicht gefunden': ['', '1. Öffne Playtomic und gehe zu deinem Profil.\n2. Schau nach, mit welcher Mailadresse du angemeldet bist.\n3. Trage genau diese Adresse im Korrektur-Formular ein.'],
  'Grund: Club nicht mit „Gefällt mir“ markiert': ['', '1. Öffne Playtomic und suche nach {{club}}.\n2. Markiere den Club mit „Gefällt mir“.\n3. Bestätige das danach im Korrektur-Formular.'],
  'Grund: Falsche persönliche Daten': ['', '1. Vergleiche Name und Geburtsdatum mit den Angaben bei deinem Firmenfitness-Anbieter.\n2. Trage sie im Korrektur-Formular richtig ein.'],
  'Grund: Sonstiges': ['', '{{freitext}}'],
};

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

// ---------- Zugriff auf die Tabellenblätter ----------
function blatt_(def) {
  const b = SpreadsheetApp.getActive().getSheetByName(def.name);
  if (!b) throw Hinweis_('Das Blatt „' + def.name + '“ fehlt. Bitte im Menü „Einrichten“ wählen.');
  return b;
}
// Spalten werden über ihre Überschrift gefunden und dürfen verschoben werden.
function lesen_(def) {
  const b = blatt_(def);
  const werte = b.getDataRange().getValues();
  const kopf = werte[0].map(String);
  const pos = {};
  Object.keys(def.spalten).forEach((k) => {
    pos[k] = kopf.indexOf(def.spalten[k][0]);
    if (pos[k] < 0) throw Hinweis_('Im Blatt „' + def.name + '“ fehlt die Spalte „' + def.spalten[k][0] + '“.');
  });
  const zeilen = [];
  for (let i = 1; i < werte.length; i++) {
    if (werte[i].every((v) => v === '')) continue;
    const o = { _zeile: i + 1 };
    Object.keys(pos).forEach((k) => {
      const v = werte[i][pos[k]];
      const typ = def.spalten[k][1];
      o[k] = typ === 't' ? (Object.prototype.toString.call(v) === '[object Date]' ? datumDeutsch_(v) : String(v).trim()) : v;
    });
    zeilen.push(o);
  }
  return { blatt: b, def: def, pos: pos, breite: kopf.length, zeilen: zeilen };
}
function format_(typ) { return typ === 'd' ? 'dd.MM.yyyy HH:mm' : typ === 'z' ? '0' : '@'; }

function anhaengen_(def, objekt) {
  const t = lesen_(def);
  const b = t.blatt;
  const zeile = b.getLastRow() + 1;
  // Vor der letzten Zeile einfügen, damit Filter und Formate mitwachsen.
  if (zeile === b.getMaxRows()) b.insertRowsBefore(b.getMaxRows(), 50);
  else if (zeile > b.getMaxRows()) b.insertRowsAfter(b.getMaxRows(), 50);
  const werte = [], formate = [];
  for (let i = 0; i < t.breite; i++) { werte.push(''); formate.push('@'); }
  Object.keys(t.pos).forEach((k) => {
    formate[t.pos[k]] = format_(def.spalten[k][1]);
    if (objekt[k] !== undefined) werte[t.pos[k]] = zelleSicher_(objekt[k]);
  });
  b.getRange(zeile, 1, 1, t.breite).setNumberFormats([formate]).setValues([werte]);
}
function aendern_(t, objekt, neu) {
  Object.keys(neu).forEach((k) => {
    t.blatt.getRange(objekt._zeile, t.pos[k] + 1).setValue(zelleSicher_(neu[k]));
    objekt[k] = neu[k];
  });
}
function zeilenLoeschen_(t, objekte) {
  const b = t.blatt;
  objekte.map((o) => o._zeile).sort((x, y) => y - x).forEach((z) => {
    // Google erlaubt nicht, die letzte freie Zeile zu löschen.
    if (b.getMaxRows() <= 2) b.insertRowsAfter(b.getMaxRows(), 10);
    b.deleteRow(z);
  });
}

// Verhindert, dass zwei Personen gleichzeitig dasselbe ändern.
function mitSperre_(fn) {
  const sperre = LockService.getScriptLock();
  if (!sperre.tryLock(20000)) throw Hinweis_('Gerade arbeitet noch jemand. Bitte versuche es gleich noch einmal.');
  try {
    const r = fn();
    SpreadsheetApp.flush();
    return r;
  } finally {
    sperre.releaseLock();
  }
}

function einstellungen_() {
  const b = blatt_({ name: BLATT_EINSTELLUNGEN });
  const map = {};
  b.getDataRange().getValues().forEach((z) => { map[String(z[0]).trim()] = String(z[1]).trim(); });
  const e = {};
  Object.keys(EINSTELLUNGEN).forEach((k) => { e[k] = map[EINSTELLUNGEN[k][0]] || ''; });
  ['laufzeit', 'linkTage', 'loeschEingetragen', 'loeschAbgelehnt', 'rundung'].forEach((k) => {
    e[k] = /^\d{1,3}$/.test(e[k]) ? Number(e[k]) : Number(EINSTELLUNGEN[k][1]);
  });
  ['laufzeit', 'linkTage'].forEach((k) => { if (e[k] < 1) e[k] = Number(EINSTELLUNGEN[k][1]); });
  // Nur ein ausdrückliches "nein" schaltet den echten Versand ein.
  e.testmodus = e.testmodus.toLowerCase() !== 'nein';
  return e;
}
function mailtexte_() {
  const texte = JSON.parse(JSON.stringify(MAILTEXTE));
  blatt_({ name: BLATT_MAILTEXTE }).getDataRange().getValues().forEach((z) => {
    const name = String(z[0]).trim();
    if (texte[name] && String(z[2]).trim()) texte[name] = [String(z[1]).trim() || texte[name][0], String(z[2]).trim()];
  });
  return texte;
}
function zusatzfelder_() {
  const gesehen = {};
  return lesen_(BLATT.FELDER).zeilen.filter((f) => f.name && !gesehen[f.name] && (gesehen[f.name] = true))
    .map((f) => ({ key: 'z:' + f.name, label: f.name, pflicht: f.pflicht.toLowerCase() === 'ja', max: 300 }));
}
function anbieter_() { return lesen_(BLATT.ANBIETER).zeilen.filter((a) => a.name); }

function hallenkonto_() { return PropertiesService.getScriptProperties().getProperty('HALLENKONTO') || ''; }
function ich_() { return Session.getActiveUser().getEmail() || 'unbekannt'; }

// ---------- Statusablauf ----------
function protokoll_(id, von, nach, wer) {
  anhaengen_(BLATT.PROTOKOLL, { zeit: new Date(), anmeldung: id, von: von, nach: nach, bearbeiter: wer });
}
function statusSetzen_(t, a, nach, wer, weitere) {
  if ((WECHSEL[a.status] || []).indexOf(nach) < 0) {
    throw Hinweis_('„' + a.status + '“ kann nicht auf „' + nach + '“ geändert werden.');
  }
  const von = a.status;
  aendern_(t, a, Object.assign({ status: nach, geaendert: new Date(), bearbeiter: wer }, weitere || {}));
  protokoll_(a.id, von, nach, wer);
}
function finden_(t, id) {
  const a = t.zeilen.filter((z) => z.id === id)[0];
  if (!a) throw Hinweis_('Diese Anmeldung gibt es nicht mehr.');
  return a;
}

function pruefen_(ids, wer) {
  return mitSperre_(() => {
    const t = lesen_(BLATT.ANMELDUNGEN);
    let ok = 0;
    ids.forEach((id) => {
      const a = finden_(t, id);
      if (a.status !== S.NEU && a.status !== S.KORRIGIERT) return;
      statusSetzen_(t, a, S.GEPRUEFT, wer);
      ok++;
    });
    return ok;
  });
}
function zuruecknehmen_(ids, wer) {
  return mitSperre_(() => {
    const t = lesen_(BLATT.ANMELDUNGEN);
    let ok = 0;
    ids.forEach((id) => {
      const a = finden_(t, id);
      if (a.status === S.GEPRUEFT) statusSetzen_(t, a, S.NEU, wer);
      else if (a.status === S.EXPORTIERT) statusSetzen_(t, a, S.GEPRUEFT, wer, { exportNr: '' });
      else return;
      ok++;
    });
    return ok;
  });
}

// ---------- Ablehnung ----------
function ablehnungPruefen_(eingabe) {
  const gruende = Object.keys(GRUENDE).filter((g) => (eingabe.gruende || []).indexOf(g) >= 0);
  if (!gruende.length) throw Hinweis_('Bitte wähle mindestens einen Grund.');
  const freitext = String(eingabe.freitext || '').trim().slice(0, 1000);
  let felder = [];
  gruende.forEach((g) => { felder = felder.concat(GRUENDE[g].felder); });
  if (gruende.indexOf('sonstiges') >= 0) {
    if (!freitext) throw Hinweis_('Bitte beschreibe den Grund bei „Sonstiges“.');
    felder = felder.concat(Object.keys(FELDER).filter((f) => (eingabe.felder || []).indexOf(f) >= 0));
  }
  return { gruende: gruende, freitext: gruende.indexOf('sonstiges') >= 0 ? freitext : '', felder: felder.filter((f, i) => felder.indexOf(f) === i) };
}
function linkBasis_(e) {
  if (istLink_(e.formularseite)) return e.formularseite.split('#')[0] + '#ff-k=';
  if (istWebapp_(e.webapp)) return e.webapp + '?k=';
  throw Hinweis_('Für Korrektur-Links fehlt in den Einstellungen die Web-App-Adresse.');
}
function ablehnungMail_(a, daten, link, bis) {
  const e = einstellungen_();
  const texte = mailtexte_();
  const basis = { vorname: a.vorname, nachname: a.nachname, club: e.club, freitext: daten.freitext };
  const gruende = daten.gruende.map((g) => {
    const label = GRUENDE[g].label;
    return (g === 'sonstiges' ? '' : label + '\n') + platzhalter_(texte['Grund: ' + label][1], basis);
  }).join('\n\n');
  const korrektur = daten.felder.length
    ? platzhalter_(texte['Baustein: Korrektur-Link'][1], Object.assign({ korrekturlink: link, gueltig_bis: datumDeutsch_(bis) }, basis)) : '';
  const werte = Object.assign({ gruende: gruende, korrektur: korrektur }, basis);
  return {
    betreff: platzhalter_(texte['Ablehnung'][0], werte).replace(/[\r\n]+/g, ' '),
    text: platzhalter_(texte['Ablehnung'][1], werte).replace(/\n{3,}/g, '\n\n'),
  };
}
function freischaltungMail_(a) {
  const e = einstellungen_();
  const v = mailtexte_()['Freischaltung'];
  const werte = { vorname: a.vorname, nachname: a.nachname, club: e.club };
  return { betreff: platzhalter_(v[0], werte).replace(/[\r\n]+/g, ' '), text: platzhalter_(v[1], werte) };
}
function ablehnen_(id, eingabe, wer) {
  const daten = ablehnungPruefen_(eingabe);
  if (daten.felder.length) linkBasis_(einstellungen_());
  mitSperre_(() => {
    const t = lesen_(BLATT.ANMELDUNGEN);
    const a = finden_(t, id);
    const runde = String((Number(a.runde) || 0) + 1);
    statusSetzen_(t, a, S.ABGELEHNT, wer, {
      gruende: daten.gruende.map((g) => GRUENDE[g].label).join(', '), grundKeys: daten.gruende.join(','),
      freitext: daten.freitext, felder: daten.felder.join(','), runde: runde, exportNr: '', linkHash: '', linkBis: '', mail: M.WARTET,
    });
    mailVormerken_(id, 'Ablehnung', runde);
  });
}
// Erzeugt einen neuen Link. Ein älterer Link wird damit ungültig.
function neuerLink_(t, a) {
  const e = einstellungen_();
  if (a.status !== S.ABGELEHNT || !a.felder) throw Hinweis_('Einen Korrektur-Link gibt es nur für abgelehnte Anmeldungen mit Feldern zum Korrigieren.');
  const basis = linkBasis_(e);
  const token = zufall_();
  const bis = plusTage_(new Date(), e.linkTage);
  aendern_(t, a, { linkHash: pruefwert_(token), linkBis: bis });
  return { link: basis + token, bis: bis };
}

// ---------- Export ----------
function exportErstellen_(wer) {
  const e = einstellungen_();
  if (!e.kategorie) throw Hinweis_('Bitte trage zuerst in den Einstellungen die Kategorie aus Playtomic ein.');
  return mitSperre_(() => {
    const t = lesen_(BLATT.ANMELDUNGEN);
    const liste = t.zeilen.filter((a) => a.status === S.GEPRUEFT);
    if (!liste.length) throw Hinweis_('Es gibt keine geprüften Anmeldungen.');
    const kaputt = liste.filter((a) => Object.keys(FELDER).some((f) => f !== 'mitgliedsId' && feldFehler_(f, a[f])));
    if (kaputt.length) throw Hinweis_('Bitte korrigiere zuerst Name, Mail oder Geburtsdatum in Zeile ' + kaputt.map((a) => a._zeile).join(', ') + '.');
    const nummern = lesen_(BLATT.EXPORTE).zeilen.map((x) => Number(x.nr) || 0);
    const letzte = Number(PropertiesService.getScriptProperties().getProperty('EXPORT_NR')) || 0;
    const nr = String(Math.max.apply(null, nummern.concat([letzte])) + 1);
    PropertiesService.getScriptProperties().setProperty('EXPORT_NR', nr);
    const jetzt = new Date();
    anhaengen_(BLATT.EXPORTE, { nr: nr, datum: jetzt, anzahl: liste.length, bearbeiter: wer, kategorie: e.kategorie, ablauf: plusMonate_(jetzt, e.laufzeit) });
    liste.forEach((a) => statusSetzen_(t, a, S.EXPORTIERT, wer, { exportNr: nr }));
    return nr;
  });
}
function exportSuchen_(nr) {
  const t = lesen_(BLATT.EXPORTE);
  const x = t.zeilen.filter((z) => z.nr === String(nr))[0];
  if (!x) throw Hinweis_('Diesen Export gibt es nicht.');
  return { t: t, x: x };
}
function exportCsv_(nr) {
  const x = exportSuchen_(nr).x;
  const liste = lesen_(BLATT.ANMELDUNGEN).zeilen.filter((a) => a.exportNr === String(nr) && (a.status === S.EXPORTIERT || a.status === S.EINGETRAGEN));
  if (!liste.length) throw Hinweis_('Die Daten dieses Exports wurden bereits gelöscht.');
  return { name: 'playtomic-import-' + datumIso_(x.datum) + '-nr' + nr + '.csv', inhalt: csvBauen_(liste, x), anzahl: liste.length };
}
function exportBestaetigen_(nr, wer) {
  return mitSperre_(() => {
    const e = exportSuchen_(nr);
    const t = lesen_(BLATT.ANMELDUNGEN);
    const liste = t.zeilen.filter((a) => a.exportNr === String(nr) && a.status === S.EXPORTIERT);
    if (!liste.length) throw Hinweis_('In diesem Export ist nichts mehr zu bestätigen.');
    liste.forEach((a) => {
      statusSetzen_(t, a, S.EINGETRAGEN, wer, { mail: M.WARTET });
      mailVormerken_(a.id, 'Freischaltung', '1');
    });
    aendern_(e.t, e.x, { bestaetigt: new Date(), bestaetigtVon: wer });
    return liste.length;
  });
}
function exportListe_() {
  const alle = lesen_(BLATT.ANMELDUNGEN).zeilen;
  return {
    bereit: alle.filter((a) => a.status === S.GEPRUEFT).length,
    exporte: lesen_(BLATT.EXPORTE).zeilen.map((x) => ({
      nr: x.nr, datum: datumDeutsch_(x.datum), bearbeiter: x.bearbeiter,
      offen: alle.filter((a) => a.exportNr === x.nr && a.status === S.EXPORTIERT).length,
      vorhanden: alle.filter((a) => a.exportNr === x.nr).length,
    })).filter((x) => x.vorhanden).reverse(),
  };
}

// ---------- Postausgang ----------
// Mitarbeiter merken Mails nur vor. Versendet wird immer vom Hallen-Konto,
// sonst käme die Mail vom privaten Konto des Mitarbeiters.
function mailVormerken_(id, art, runde) {
  const schluessel = id + '/' + art + '/' + runde;
  if (lesen_(BLATT.POST).zeilen.some((p) => p.schluessel === schluessel)) return;
  anhaengen_(BLATT.POST, { schluessel: schluessel, anmeldung: id, art: art, status: M.WARTET, versuche: 0, zeit: new Date() });
}

function postStatus_(schluessel, status) {
  mitSperre_(() => {
    const p = lesen_(BLATT.POST);
    const z = p.zeilen.filter((x) => x.schluessel === schluessel)[0];
    if (!z) return;
    aendern_(p, z, { status: status, zeit: new Date() });
    const t = lesen_(BLATT.ANMELDUNGEN);
    const a = t.zeilen.filter((x) => x.id === z.anmeldung)[0];
    if (a) aendern_(t, a, { mail: status });
  });
}

// Reserviert die nächste Mail. Danach kann sie kein zweiter Lauf mehr greifen.
function naechsteMail_() {
  return mitSperre_(() => {
    const p = lesen_(BLATT.POST);
    const t = lesen_(BLATT.ANMELDUNGEN);
    const nach = (id) => t.zeilen.filter((x) => x.id === id)[0];
    for (let i = 0; i < p.zeilen.length; i++) {
      const z = p.zeilen[i];
      const a = nach(z.anmeldung);
      if (z.status === M.SENDET && new Date() - new Date(z.zeit) > 15 * 60000) {
        // Abbruch mitten im Versand: lieber nachfragen als doppelt senden.
        aendern_(p, z, { status: M.UNKLAR });
        if (a) aendern_(t, a, { mail: M.UNKLAR });
        continue;
      }
      if (z.status !== M.WARTET) continue;
      const passt = a && (z.art === 'Freischaltung' ? a.status === S.EINGETRAGEN
        : a.status === S.ABGELEHNT && z.schluessel === a.id + '/Ablehnung/' + a.runde);
      if (!passt) { aendern_(p, z, { status: M.ENTFAELLT }); continue; }
      let inhalt;
      if (z.art === 'Freischaltung') inhalt = freischaltungMail_(a);
      else {
        const l = a.felder ? neuerLink_(t, a) : { link: '', bis: '' };
        inhalt = ablehnungMail_(a, { gruende: a.grundKeys.split(','), freitext: a.freitext, felder: a.felder ? a.felder.split(',') : [] }, l.link, l.bis);
      }
      const versuch = (Number(z.versuche) || 0) + 1;
      aendern_(p, z, { status: M.SENDET, versuche: versuch, zeit: new Date() });
      return { schluessel: z.schluessel, versuch: versuch, an: a.email, test: a.id.indexOf('TEST-') === 0, betreff: inhalt.betreff, text: inhalt.text };
    }
    return null;
  });
}

// Läuft alle 5 Minuten im Hallen-Konto.
function postausgangSenden() {
  if (!hallenkonto_() || Session.getEffectiveUser().getEmail() !== hallenkonto_()) return;
  const e = einstellungen_();
  for (let i = 0; i < 40; i++) {
    if (MailApp.getRemainingDailyQuota() < 1) return;
    const m = naechsteMail_();
    if (!m) return;
    const test = e.testmodus || m.test;
    try {
      mailSenden_({
        to: test ? hallenkonto_() : m.an,
        subject: (test ? '[TEST] ' : '') + m.betreff,
        body: m.text,
        name: e.club || APP.name,
        replyTo: e.antwortAn || hallenkonto_(),
      });
    } catch (fehler) {
      // Keine Fehlertexte protokollieren: sie können die Mailadresse enthalten.
      console.error('Mailversand fehlgeschlagen');
      postStatus_(m.schluessel, m.versuch < 3 ? M.WARTET : M.FEHLER);
      if (m.versuch < 3) return;
      continue;
    }
    postStatus_(m.schluessel, test ? M.TEST : M.VERSENDET);
  }
}

// ---------- Öffentliches Formular ----------
function feldFehler_(key, wert) {
  const s = String(wert == null ? '' : wert).trim();
  if (!s) return T.fehler.leer;
  if (s.length > (FELDER[key] ? FELDER[key].max : 300)) return T.fehler.lang;
  if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(s) || /^[=+\-@]/.test(s)) return T.fehler.zeichen;
  if (key === 'email' && !/^[a-z0-9_][a-z0-9._%+'-]*@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(s)) return T.fehler.email;
  if (key === 'geburtsdatum') {
    const t = datumLesen_(s);
    if (!t || t[0] < 1900 || datumIso_(s) >= datumIso_(new Date())) return T.fehler.datum;
  }
  return '';
}
function regelFehler_(name, id) {
  const a = anbieter_().filter((x) => x.name === name)[0];
  if (!a || !a.regel) return '';
  try { return new RegExp('^(?:' + a.regel + ')$').test(id) ? '' : T.fehler.regel; } catch (x) { return ''; }
}
function doppelt_(zeilen, a) {
  const norm = (s) => String(s).toLowerCase().replace(/\s/g, '');
  const treffer = [];
  const andere = zeilen.filter((z) => z.id !== a.id);
  if (andere.some((z) => norm(z.email) === norm(a.email))) treffer.push('Mail');
  if (andere.some((z) => norm(z.mitgliedsId) === norm(a.mitgliedsId))) treffer.push('Mitglieds-ID');
  return treffer.length ? 'Doppelt: ' + treffer.join(' und ') : '';
}
// Google verrät keine IP-Adressen. Deshalb gilt eine Grenze für das ganze Formular.
function zuViele_(name, grenze, sekunden) {
  const c = CacheService.getScriptCache();
  const k = name + ':' + Math.floor(Date.now() / (sekunden * 1000));
  const n = Number(c.get(k)) || 0;
  if (n >= grenze) return true;
  c.put(k, String(n + 1), sekunden);
  return false;
}
function istOffen_(e) {
  return !!(e.club && e.datenschutzText && istLink_(e.datenschutzLink) && istWebapp_(e.webapp) && anbieter_().length);
}

function formularConfig_(extra) {
  const e = einstellungen_();
  const farbe = (k) => (istFarbe_(e[k]) ? e[k] : EINSTELLUNGEN[k][1]);
  const akzent = farbe('farbeAkzent');
  const link = (s) => (istLink_(s) ? s : '');
  return Object.assign({
    url: e.webapp, offen: istOffen_(e), club: e.club, logo: link(e.logo), titel: e.titel, einleitung: e.einleitung,
    hinweisText: e.hinweisText, hinweisLink: link(e.hinweisLink), hinweisHaken: e.hinweisHaken || EINSTELLUNGEN.hinweisHaken[1],
    datenschutzText: e.datenschutzText, datenschutzLink: link(e.datenschutzLink),
    design: { akzent: akzent, aufAkzent: kontrast_(akzent, '#ffffff') >= kontrast_(akzent, '#000000') ? '#ffffff' : '#000000', text: farbe('farbeText'), grund: farbe('farbeGrund'), rundung: Math.min(e.rundung, 32) },
    anbieter: anbieter_().map((a) => ({ name: a.name, hilfe: a.hilfe })),
    felder: Object.keys(FELDER).map((k) => Object.assign({ key: k, pflicht: true }, FELDER[k])).concat(zusatzfelder_()),
    texte: T.formular,
  }, extra || {});
}
function formularJs_(extra) { return ASSETS.formular.replace('__CONFIG__', () => jsonFuerHtml_(formularConfig_(extra))); }
function formularSeite_(extra) {
  return '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><base target="_top"><style>body{margin:0;padding:24px 16px}#firmenfitness-formular{max-width:560px;margin:0 auto}</style></head>' +
    '<body><div id="firmenfitness-formular"></div><script>' + formularJs_(extra) + '</script></body></html>';
}

function doGet(anfrage) {
  const p = (anfrage && anfrage.parameter) || {};
  if (p.teil === 'js') return ContentService.createTextOutput(formularJs_()).setMimeType(ContentService.MimeType.JAVASCRIPT);
  const token = /^[a-f0-9]{64}$/.test(p.k || '') ? p.k : '';
  return HtmlService.createHtmlOutput(formularSeite_({ token: token }))
    .setTitle(einstellungen_().titel || 'Formular').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function doPost(anfrage) {
  let antwort;
  try {
    const roh = (anfrage && anfrage.postData && anfrage.postData.contents) || '';
    if (roh.length > 20000) throw new Error('zu gross');
    const d = JSON.parse(roh);
    if (d.aktion === 'anmelden') antwort = anmelden_(d);
    else if (d.aktion === 'korrekturLesen') antwort = korrekturLesen_(d);
    else if (d.aktion === 'korrigieren') antwort = korrigieren_(d);
    else antwort = { ok: false, meldung: T.fehler.allgemein };
  } catch (fehler) {
    console.error('Formularanfrage fehlgeschlagen');
    antwort = { ok: false, meldung: T.fehler.allgemein };
  }
  return ContentService.createTextOutput(JSON.stringify(antwort)).setMimeType(ContentService.MimeType.JSON);
}

function werteLesen_(d, felder) {
  const w = {}, fehler = {};
  const quelle = d.werte && typeof d.werte === 'object' ? d.werte : {};
  felder.forEach((f) => {
    const s = typeof quelle[f.key] === 'string' ? quelle[f.key].trim() : '';
    if (!s && !f.pflicht) { w[f.key] = ''; return; }
    const x = feldFehler_(f.key, s);
    if (x) fehler[f.key] = x;
    w[f.key] = f.key === 'email' ? s.toLowerCase() : f.key === 'geburtsdatum' ? datumDeutsch_(s) : s;
  });
  return { w: w, fehler: fehler };
}

function anmelden_(d) {
  if (!istOffen_(einstellungen_())) return { ok: false, meldung: T.formular.geschlossen };
  // Falle für Roboter: für Menschen unsichtbares Feld oder unmöglich schnelles Absenden.
  if (d.webseite || !(Number(d.dauer) >= 2000)) return { ok: true };
  const zusatz = zusatzfelder_();
  const r = werteLesen_(d, Object.keys(FELDER).map((k) => ({ key: k, pflicht: true })).concat(zusatz));
  const liste = anbieter_();
  const anbieter = liste.length === 1 ? liste[0].name : (liste.filter((a) => a.name === d.anbieter)[0] || {}).name;
  if (!anbieter) r.fehler.anbieter = T.fehler.anbieter;
  else if (!r.fehler.mitgliedsId) {
    const x = regelFehler_(anbieter, r.w.mitgliedsId);
    if (x) r.fehler.mitgliedsId = x;
  }
  if (d.bestaetigung !== true) r.fehler.bestaetigung = T.fehler.haken;
  if (Object.keys(r.fehler).length) return { ok: false, fehler: r.fehler };

  return mitSperre_(() => {
    // Derselbe Vorgang zweimal gesendet, zum Beispiel nach einem Netzfehler
    const c = CacheService.getScriptCache();
    const vorgang = /^[a-f0-9-]{16,64}$/.test(d.vorgang || '') ? 'v:' + d.vorgang : '';
    if (vorgang && c.get(vorgang)) return { ok: true };
    if (zuViele_('anmeldung', 60, 600) || zuViele_('mail' + pruefwert_(r.w.email), 5, 3600)) return { ok: false, meldung: T.fehler.viele };
    const a = {
      status: S.NEU, eingang: new Date(), geaendert: new Date(), bearbeiter: 'Formular', anbieter: anbieter, runde: '0',
      id: 'A-' + zufall_().slice(0, 10).toUpperCase(),
      zusatz: zusatz.filter((f) => r.w[f.key]).map((f) => f.label + ': ' + r.w[f.key]).join('\n'),
    };
    Object.keys(FELDER).forEach((k) => { a[k] = r.w[k]; });
    a.hinweis = doppelt_(lesen_(BLATT.ANMELDUNGEN).zeilen, a);
    anhaengen_(BLATT.ANMELDUNGEN, a);
    protokoll_(a.id, '', S.NEU, 'Formular');
    if (vorgang) c.put(vorgang, '1', 21600);
    return { ok: true };
  });
}

function tokenSuchen_(t, token) {
  if (!/^[a-f0-9]{64}$/.test(token || '')) return null;
  const h = pruefwert_(token);
  const a = t.zeilen.filter((z) => z.linkHash && z.linkHash === h)[0];
  return a && a.status === S.ABGELEHNT && new Date(a.linkBis) > new Date() ? a : null;
}
function korrekturLesen_(d) {
  const a = zuViele_('link', 200, 600) ? null : tokenSuchen_(lesen_(BLATT.ANMELDUNGEN), d.token);
  if (!a) return { ok: false, meldung: T.formular.linkUngueltig };
  // Bisherige Werte werden bewusst nicht angezeigt.
  return { ok: true, felder: a.felder.split(','), gruende: a.grundKeys.split(',').map((g) => (g === 'sonstiges' ? a.freitext : GRUENDE[g].label)) };
}
function korrigieren_(d) {
  return mitSperre_(() => {
    const t = lesen_(BLATT.ANMELDUNGEN);
    const a = zuViele_('link', 200, 600) ? null : tokenSuchen_(t, d.token);
    if (!a) return { ok: false, meldung: T.formular.linkUngueltig };
    const felder = a.felder.split(',');
    const r = werteLesen_(d, felder.filter((f) => FELDER[f]).map((k) => ({ key: k, pflicht: true })));
    if (r.w.mitgliedsId && !r.fehler.mitgliedsId) {
      const x = regelFehler_(a.anbieter, r.w.mitgliedsId);
      if (x) r.fehler.mitgliedsId = x;
    }
    if (felder.indexOf('bestaetigung') >= 0 && d.bestaetigung !== true) r.fehler.bestaetigung = T.fehler.haken;
    if (Object.keys(r.fehler).length) return { ok: false, fehler: r.fehler };
    const neu = Object.assign({}, a, r.w);
    statusSetzen_(t, a, S.KORRIGIERT, 'Formular', Object.assign({}, r.w, { linkHash: '', linkBis: '', hinweis: doppelt_(t.zeilen, neu) }));
    return { ok: true };
  });
}

// ---------- Menü und Fenster ----------
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu(APP.name)
    .addItem('✓ Ausgewählte: Geprüft', 'menuGeprueft')
    .addItem('✕ Ausgewählte ablehnen …', 'menuAblehnen')
    .addItem('↩ Einen Schritt zurück', 'menuZurueck')
    .addSeparator()
    .addItem('Export und Bestätigung …', 'menuExport')
    .addSeparator()
    .addItem('Neuen Korrektur-Link erzeugen …', 'menuLink')
    .addItem('Mail unzustellbar markieren', 'menuUnzustellbar')
    .addSubMenu(ui.createMenu('Datenschutz')
      .addItem('Auskunft zur ausgewählten Person …', 'menuAuskunft')
      .addItem('Ausgewählte endgültig löschen …', 'menuLoeschen'))
    .addSubMenu(ui.createMenu('Einrichtung')
      .addItem('1. Einrichten', 'menuEinrichten')
      .addItem('2. Prüfen, Code-Schnipsel und QR-Code …', 'menuEinbau')
      .addItem('3. Vorschau des Formulars …', 'menuVorschau')
      .addSeparator()
      .addItem('Testdaten anlegen', 'menuTestdaten')
      .addItem('Testdaten löschen', 'menuTestdatenWeg')
      .addItem('Mailtexte auf Standard zurücksetzen …', 'menuMailtexte'))
    .addToUi();
}

// getUi() schlägt außerhalb der Tabelle fehl. Dadurch kann kein Besucher der
// öffentlichen Seite diese Funktionen ausführen.
function menue_(fn) {
  const ui = SpreadsheetApp.getUi();
  try { fn(ui); } catch (f) {
    if (!f.hinweis) console.error('Menüaktion fehlgeschlagen');
    ui.alert(f.hinweis ? f.message : 'Das hat nicht geklappt. Bitte versuche es noch einmal.');
  }
}
function auswahl_(einzeln) {
  const b = SpreadsheetApp.getActive().getActiveSheet();
  if (b.getName() !== BLATT.ANMELDUNGEN.name) throw Hinweis_('Bitte wähle zuerst im Blatt „Anmeldungen“ eine oder mehrere Zeilen aus.');
  const zeilen = {};
  const liste = b.getActiveRangeList();
  (liste ? liste.getRanges() : []).forEach((r) => {
    for (let z = r.getRow(); z < r.getRow() + r.getNumRows() && z <= b.getLastRow(); z++) {
      // Weggefilterte Zeilen liegen unsichtbar in der Auswahl und dürfen nicht mitlaufen.
      if (z > 1 && !b.isRowHiddenByFilter(z) && !b.isRowHiddenByUser(z)) zeilen[z] = true;
    }
  });
  const treffer = lesen_(BLATT.ANMELDUNGEN).zeilen.filter((a) => zeilen[a._zeile]);
  if (!treffer.length) throw Hinweis_('Bitte wähle zuerst eine Anmeldung aus.');
  if (einzeln && treffer.length > 1) throw Hinweis_('Bitte wähle genau eine Anmeldung aus.');
  return treffer;
}
function sofortSenden_() { try { postausgangSenden(); } catch (f) { console.error('Sofortversand fehlgeschlagen'); } }

function menuGeprueft() {
  menue_((ui) => {
    const alle = auswahl_();
    const n = pruefen_(alle.map((a) => a.id), ich_());
    if (n < alle.length) ui.alert(n + ' von ' + alle.length + ' geändert. Nur „Neu“ und „Korrektur eingereicht“ können geprüft werden.');
    else SpreadsheetApp.getActive().toast(n + ' Anmeldung(en) geprüft.', APP.name);
  });
}
function menuZurueck() {
  menue_((ui) => {
    const alle = auswahl_();
    const n = zuruecknehmen_(alle.map((a) => a.id), ich_());
    if (n < alle.length) ui.alert(n + ' von ' + alle.length + ' geändert. Zurück geht nur von „Exportiert“ auf „Geprüft“ und von „Geprüft“ auf „Neu“.');
    else SpreadsheetApp.getActive().toast(n + ' Anmeldung(en) einen Schritt zurückgesetzt.', APP.name);
  });
}
function menuAblehnen() {
  menue_((ui) => {
    const a = auswahl_(true)[0];
    if (WECHSEL[a.status].indexOf(S.ABGELEHNT) < 0) throw Hinweis_('„' + a.status + '“ kann nicht abgelehnt werden.');
    fenster_(ui, 'ablehnen', 'Anmeldung ablehnen', 640, 640, {
      id: a.id, name: a.vorname + ' ' + a.nachname,
      gruende: Object.keys(GRUENDE).map((k) => ({ key: k, label: GRUENDE[k].label })),
      felder: Object.keys(FELDER).map((k) => ({ key: k, label: FELDER[k].label })),
    });
  });
}
function menuExport() { menue_((ui) => fenster_(ui, 'export', 'Export und Bestätigung', 640, 600, exportListe_())); }
function menuEinbau() { menue_((ui) => fenster_(ui, 'einbau', 'Einrichtung prüfen und Formular einbauen', 680, 680, einbauDaten_())); }
function menuVorschau() {
  menue_((ui) => ui.showModalDialog(HtmlService.createHtmlOutput(formularSeite_({ vorschau: true, offen: true })).setWidth(460).setHeight(720), 'Vorschau'));
}
function menuLink() {
  menue_((ui) => {
    const id = auswahl_(true)[0].id;
    const l = mitSperre_(() => { const t = lesen_(BLATT.ANMELDUNGEN); return neuerLink_(t, finden_(t, id)); });
    fenster_(ui, 'text', 'Neuer Korrektur-Link', 560, 300, { hinweis: 'Schick diesen Link selbst an den Spieler. Der frühere Link gilt nicht mehr. Gültig bis ' + datumDeutsch_(l.bis) + '.', text: l.link });
  });
}
function menuUnzustellbar() {
  menue_(() => {
    const ids = auswahl_().map((a) => a.id);
    mitSperre_(() => { const t = lesen_(BLATT.ANMELDUNGEN); ids.forEach((id) => aendern_(t, finden_(t, id), { mail: 'unzustellbar' })); });
  });
}
function menuAuskunft() {
  menue_((ui) => {
    const a = auswahl_(true)[0];
    const sp = BLATT.ANMELDUNGEN.spalten;
    const zeit = (d) => (d ? Utilities.formatDate(new Date(d), Session.getScriptTimeZone(), 'dd.MM.yyyy HH:mm') : '');
    const zeilen = Object.keys(sp).filter((k) => ['linkHash', 'grundKeys', 'felder', 'runde', 'bearbeiter'].indexOf(k) < 0 && a[k] !== '')
      .map((k) => sp[k][0] + ': ' + (sp[k][1] === 'd' ? zeit(a[k]) : a[k]));
    const verlauf = lesen_(BLATT.PROTOKOLL).zeilen.filter((p) => p.anmeldung === a.id).map((p) => zeit(p.zeit) + '  ' + p.nach);
    fenster_(ui, 'text', 'Auskunft', 560, 520, { hinweis: 'Alle gespeicherten Angaben zu dieser Anmeldung.', text: zeilen.join('\n') + '\n\nVerlauf\n' + verlauf.join('\n') });
  });
}
function menuLoeschen() {
  menue_((ui) => {
    const alle = auswahl_();
    const frage = alle.length + ' Anmeldung(en) endgültig löschen?\n\nBereits heruntergeladene CSV-Dateien, Mails und Einträge in Playtomic musst du selbst löschen.';
    if (ui.alert('Löschen', frage, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
    anmeldungenLoeschen_(alle.map((a) => a.id));
  });
}
function menuEinrichten() { menue_((ui) => einrichten_(ui)); }
function menuTestdaten() { menue_(() => testdaten_()); }
function menuTestdatenWeg() {
  menue_(() => anmeldungenLoeschen_(lesen_(BLATT.ANMELDUNGEN).zeilen.filter((a) => a.id.indexOf('TEST-') === 0).map((a) => a.id)));
}
function menuMailtexte() {
  menue_((ui) => {
    if (ui.alert('Mailtexte', 'Alle Mailtexte auf den Standard zurücksetzen? Eigene Änderungen gehen verloren.', ui.ButtonSet.YES_NO) === ui.Button.YES) mailtexteSchreiben_();
  });
}

// Jedes Fenster bekommt einen geheimen Einmalwert. Ohne ihn lehnt der Server jeden Aufruf ab.
function fenster_(ui, vorlage, titel, breite, hoehe, daten) {
  const schluessel = zufall_();
  CacheService.getScriptCache().put('f:' + schluessel, '1', 21600);
  const html = ASSETS.rahmen.replace('__INHALT__', () => ASSETS[vorlage]).replace('__QR__', () => (vorlage === 'einbau' ? ASSETS.qr : ''))
    .replace('__DATEN__', () => jsonFuerHtml_(Object.assign({ schluessel: schluessel }, daten)));
  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(breite).setHeight(hoehe), titel);
}
// Einziger Zugang für Knöpfe in den Fenstern.
function fensterAufruf(schluessel, aktion, d) {
  if (typeof schluessel !== 'string' || !/^[a-f0-9]{64}$/.test(schluessel) || !CacheService.getScriptCache().get('f:' + schluessel)) {
    return { ok: false, meldung: 'Das Fenster ist abgelaufen. Bitte öffne es neu.' };
  }
  try {
    if (aktion === 'vorschau') {
      const a = finden_(lesen_(BLATT.ANMELDUNGEN), d.id);
      const daten = ablehnungPruefen_(d);
      return { ok: true, daten: ablehnungMail_(a, daten, '[persönlicher Link]', plusTage_(new Date(), einstellungen_().linkTage)) };
    }
    if (aktion === 'ablehnen') { ablehnen_(d.id, d, ich_()); sofortSenden_(); return { ok: true }; }
    if (aktion === 'exportNeu') { const nr = exportErstellen_(ich_()); return { ok: true, csv: exportCsv_(nr), daten: exportListe_() }; }
    if (aktion === 'exportCsv') return { ok: true, csv: exportCsv_(d.nr) };
    if (aktion === 'exportFertig') { const n = exportBestaetigen_(d.nr, ich_()); sofortSenden_(); return { ok: true, anzahl: n, daten: exportListe_() }; }
    return { ok: false, meldung: 'Unbekannte Aktion.' };
  } catch (f) {
    if (!f.hinweis) console.error('Fensteraktion fehlgeschlagen');
    return { ok: false, meldung: f.hinweis ? f.message : 'Das hat nicht geklappt. Bitte versuche es noch einmal.' };
  }
}

// ---------- Einrichtung, Löschfristen, Testdaten ----------
function blattAnlegen_(name) {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheetByName(name) || ss.insertSheet(name, ss.getNumSheets());
}
function kopf_(b, titel) {
  b.getRange(1, 1, 1, titel.length).setValues([titel]).setFontWeight('bold').setBackground('#111111').setFontColor('#ffffff');
  b.setFrozenRows(1);
}
function warnschutz_(b, text) {
  if (!b.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) b.protect().setDescription(text).setWarningOnly(true);
}
function janein_(bereich) {
  bereich.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['ja', 'nein'], true).build());
}

function einrichten_(ui) {
  const ich = Session.getEffectiveUser().getEmail();
  const bisher = hallenkonto_();
  if (bisher && bisher !== ich) throw Hinweis_('Diese Tabelle wurde schon mit dem Konto ' + bisher + ' eingerichtet. Bitte melde dich damit an.');
  const ss = SpreadsheetApp.getActive();
  if (ui.alert('Einrichten', 'Alle Mails werden künftig vom Konto ' + ich + ' verschickt. Ist das das Google-Konto der Halle?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

  Object.keys(BLATT).forEach((k) => {
    const def = BLATT[k];
    if (ss.getSheetByName(def.name)) return;
    const b = blattAnlegen_(def.name);
    const sp = Object.keys(def.spalten).map((x) => def.spalten[x]);
    sp.forEach((s, i) => {
      b.getRange(1, i + 1, b.getMaxRows(), 1).setNumberFormat(format_(s[1]));
      b.setColumnWidth(i + 1, s[2]);
      if (s[3] === 'h') b.hideColumns(i + 1);
    });
    kopf_(b, sp.map((s) => s[0]));
  });
  const an = blatt_(BLATT.ANMELDUNGEN);
  if (!an.getFilter()) an.getRange(1, 1, an.getMaxRows(), Object.keys(BLATT.ANMELDUNGEN.spalten).length).createFilter();
  warnschutz_(an, 'Status bitte nur über das Menü ändern');
  [BLATT.EXPORTE, BLATT.POST, BLATT.PROTOKOLL].forEach((d) => warnschutz_(blatt_(d), 'Wird automatisch geführt'));
  if (!anbieter_().length) anhaengen_(BLATT.ANBIETER, { name: 'Epassi (Hansefit)' });
  janein_(blatt_(BLATT.FELDER).getRange(2, 2, 50, 1));

  einstellungenAnlegen_();
  if (!ss.getSheetByName(BLATT_MAILTEXTE)) mailtexteSchreiben_();
  startblatt_();
  // Einstellungen darf nur das Hallen-Konto ändern.
  [BLATT_EINSTELLUNGEN, BLATT_MAILTEXTE, BLATT.FELDER.name, BLATT.ANBIETER.name].forEach((n) => {
    const b = ss.getSheetByName(n);
    if (b.getProtections(SpreadsheetApp.ProtectionType.SHEET).length) return;
    const p = b.protect().setDescription('Nur Hallen-Konto');
    p.removeEditors(p.getEditors());
    if (p.canDomainEdit()) p.setDomainEdit(false);
  });

  PropertiesService.getScriptProperties().setProperty('HALLENKONTO', ich);
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('postausgangSenden').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('aufraeumen').timeBased().everyDays(1).atHour(3).create();
  ui.alert('Fertig', 'Fülle jetzt das Blatt „Einstellungen“ aus. Danach: ' + APP.name + ' > Einrichtung > 2. Prüfen.', ui.ButtonSet.OK);
}

function einstellungenAnlegen_() {
  const b = blattAnlegen_(BLATT_EINSTELLUNGEN);
  kopf_(b, ['Einstellung', 'Wert', 'Erklärung']);
  b.setColumnWidth(1, 240); b.setColumnWidth(2, 460); b.setColumnWidth(3, 460);
  const da = b.getDataRange().getValues().map((z) => String(z[0]).trim());
  Object.keys(EINSTELLUNGEN).forEach((k) => {
    const e = EINSTELLUNGEN[k];
    if (da.indexOf(e[0]) >= 0) return;
    const z = b.getLastRow() + 1;
    b.getRange(z, 1, 1, 3).setNumberFormats([['@', '@', '@']]).setValues([e]).setWrap(true).setVerticalAlignment('top');
    if (k === 'testmodus') janein_(b.getRange(z, 2));
  });
}
function mailtexteSchreiben_() {
  const b = blattAnlegen_(BLATT_MAILTEXTE);
  kopf_(b, ['Vorlage', 'Betreff', 'Text']);
  b.setColumnWidth(1, 260); b.setColumnWidth(2, 320); b.setColumnWidth(3, 620);
  const zeilen = Object.keys(MAILTEXTE).map((n) => [n].concat(MAILTEXTE[n]));
  b.getRange(2, 1, zeilen.length, 3).setNumberFormat('@').setValues(zeilen).setWrap(true).setVerticalAlignment('top');
}
function startblatt_() {
  const b = blattAnlegen_(BLATT_START);
  const zahl = (s) => '=COUNTIF(\'' + BLATT.ANMELDUNGEN.name + '\'!A2:A;"' + s + '")';
  b.clear();
  b.setHiddenGridlines(true);
  b.setColumnWidth(1, 330); b.setColumnWidth(2, 110); b.setColumnWidth(3, 520);
  b.getRange(1, 1).setValue('Was ist heute zu tun?').setFontSize(20).setFontWeight('bold');
  const punkte = [
    ['Neue Anmeldungen', S.NEU, 'Daten prüfen, Zeile auswählen, im Menü „Geprüft“ oder „Ablehnen“ wählen.'],
    ['Korrekturen eingereicht', S.KORRIGIERT, 'Genauso prüfen wie neue Anmeldungen.'],
    ['Bereit zum Export', S.GEPRUEFT, 'Menü „Export und Bestätigung“ öffnen und CSV-Datei erstellen.'],
    ['Wartet auf Bestätigung', S.EXPORTIERT, 'In Playtomic hochladen, danach im selben Fenster bestätigen.'],
  ];
  punkte.forEach((p, i) => {
    b.getRange(3 + i, 1).setValue(p[0]).setFontSize(13);
    b.getRange(3 + i, 2).setFormula(zahl(p[1])).setFontSize(16).setFontWeight('bold').setHorizontalAlignment('left');
    b.getRange(3 + i, 3).setValue(p[2]).setFontColor('#666666');
  });
  SpreadsheetApp.getActive().setActiveSheet(b);
  SpreadsheetApp.getActive().moveActiveSheet(1);
}

function einbauDaten_() {
  const e = einstellungen_();
  const punkte = [];
  const p = (ok, text, warnung) => punkte.push({ ok: !!ok, text: text, warnung: !!warnung });
  p(hallenkonto_(), 'Einrichtung ausgeführt' + (hallenkonto_() ? ' (Mails kommen von ' + hallenkonto_() + ')' : ''));
  p(e.club, 'Name der Halle');
  p(e.antwortAn && !feldFehler_('email', e.antwortAn), 'Mailadresse der Halle');
  p(istWebapp_(e.webapp), 'Web-App-Adresse (endet auf /exec)');
  p(e.kategorie, 'Kategorie in Playtomic');
  p(e.datenschutzText && istLink_(e.datenschutzLink), 'Datenschutzhinweis und Link');
  p(anbieter_().length, 'Mindestens ein Anbieter');
  anbieter_().forEach((a) => { try { new RegExp(a.regel); } catch (x) { p(false, 'Prüfregel bei „' + a.name + '“ ist ungültig und wird ignoriert', true); } });
  ['formularseite', 'hinweisLink', 'logo'].forEach((k) => { if (e[k] && !istLink_(e[k])) p(false, EINSTELLUNGEN[k][0] + ' muss mit https:// beginnen', true); });
  ['farbeAkzent', 'farbeText', 'farbeGrund'].forEach((k) => { if (!istFarbe_(e[k])) p(false, EINSTELLUNGEN[k][0] + ' ist ungültig, Beispiel: #111111', true); });
  if (istFarbe_(e.farbeText) && istFarbe_(e.farbeGrund) && kontrast_(e.farbeText, e.farbeGrund) < 4.5) p(false, 'Text ist auf dem Hintergrund schlecht lesbar', true);
  if (istFarbe_(e.farbeAkzent) && istFarbe_(e.farbeGrund) && kontrast_(e.farbeAkzent, e.farbeGrund) < 3) p(false, 'Button hebt sich kaum vom Hintergrund ab', true);
  p(!e.testmodus, e.testmodus ? 'Testmodus ist an: Mails gehen nur an das Hallen-Konto' : 'Testmodus ist aus: Mails gehen an Spieler', true);
  return {
    punkte: punkte, offen: istOffen_(e), link: istWebapp_(e.webapp) ? (istLink_(e.formularseite) ? e.formularseite : e.webapp) : '',
    code: istWebapp_(e.webapp) ? '<div id="firmenfitness-formular"></div>\n<script async crossorigin="anonymous" src="' + e.webapp + '?teil=js"></script>' : '',
  };
}

function anmeldungenLoeschen_(ids) {
  if (!ids.length) return 0;
  return mitSperre_(() => {
    const weg = (def, k) => { const t = lesen_(def); const l = t.zeilen.filter((z) => ids.indexOf(z[k]) >= 0); zeilenLoeschen_(t, l); return l.length; };
    weg(BLATT.POST, 'anmeldung');
    weg(BLATT.PROTOKOLL, 'anmeldung');
    return weg(BLATT.ANMELDUNGEN, 'id');
  });
}
// Läuft jede Nacht im Hallen-Konto.
function aufraeumen() {
  if (!hallenkonto_() || Session.getEffectiveUser().getEmail() !== hallenkonto_()) return;
  const e = einstellungen_();
  const alt = (d, tage) => d && plusTage_(new Date(d), tage) <= new Date();
  const wartend = {};
  lesen_(BLATT.POST).zeilen.forEach((p) => { if (p.status === M.WARTET || p.status === M.SENDET) wartend[p.anmeldung] = true; });
  anmeldungenLoeschen_(lesen_(BLATT.ANMELDUNGEN).zeilen.filter((a) => !wartend[a.id] && (
    (a.status === S.EINGETRAGEN && alt(a.geaendert, e.loeschEingetragen)) ||
    (a.status === S.ABGELEHNT && alt(a.geaendert, e.loeschAbgelehnt) && !(a.linkBis && new Date(a.linkBis) > new Date())))).map((a) => a.id));
  mitSperre_(() => {
    const t = lesen_(BLATT.EXPORTE);
    zeilenLoeschen_(t, t.zeilen.filter((x) => alt(x.datum, 365)));
  });
}

// 15 erfundene Anmeldungen. Adressen auf example.com gehören niemandem.
function testdaten_() {
  if (!einstellungen_().testmodus) throw Hinweis_('Testdaten gibt es nur im Testmodus.');
  mitSperre_(() => {
    const t = lesen_(BLATT.ANMELDUNGEN);
    if (t.zeilen.some((a) => a.id.indexOf('TEST-') === 0)) throw Hinweis_('Die Testdaten sind schon da.');
    const namen = ['Mara Beispiel', 'Jonas Muster', 'Leyla Probe', 'Tom Testmann', 'Ida Vorlage', 'Emil Fiktiv', 'Nora Erfunden', 'Ben Platzhalter',
      'Zoe Demo', 'Paul Entwurf', 'Lina Skizze', 'Finn Modell', 'Ella Schablone', 'Noah Attrappe', 'Mia Kulisse'];
    const status = [S.NEU, S.NEU, S.NEU, S.NEU, S.NEU, S.NEU, S.NEU, S.KORRIGIERT, S.KORRIGIERT, S.GEPRUEFT, S.GEPRUEFT, S.GEPRUEFT, S.ABGELEHNT, S.ABGELEHNT, S.NEU];
    namen.forEach((n, i) => {
      const v = n.split(' ');
      const a = {
        status: status[i], eingang: new Date(), geaendert: new Date(), bearbeiter: 'Testdaten', vorname: v[0], nachname: v[1],
        email: (v[0] + '.' + v[1]).toLowerCase() + '@example.com', mitgliedsId: '00' + (12345 + i), geburtsdatum: zweistellig_(i + 1) + '.0' + (i % 9 + 1) + '.' + (1980 + i),
        anbieter: 'Epassi (Hansefit)', id: 'TEST-' + zweistellig_(i + 1), runde: '0',
      };
      if (i === 14) { a.mitgliedsId = '0012345'; a.hinweis = 'Doppelt: Mitglieds-ID'; }
      if (a.status === S.ABGELEHNT) Object.assign(a, { gruende: GRUENDE.mitgliedsId.label, grundKeys: 'mitgliedsId', felder: 'mitgliedsId', runde: '1' });
      anhaengen_(BLATT.ANMELDUNGEN, a);
      protokoll_(a.id, '', a.status, 'Testdaten');
    });
  });
}

// Versand über Gmail mit der "Mailadresse der Halle" als Absender.
// Diese Adresse muss in Gmail unter "Senden als" bestätigt sein.
function mailSenden_(m) {
  const absender = einstellungen_().antwortAn.toLowerCase();
  if (GmailApp.getAliases().map((x) => x.toLowerCase()).indexOf(absender) < 0) throw new Error('Absender fehlt');
  GmailApp.sendEmail(m.to, m.subject, m.body, { name: m.name, replyTo: m.replyTo, from: absender });
}

// ---------- Oberfläche ----------
const ASSETS = {
 "formular": "(function () {\n  'use strict';\n  var C = __CONFIG__;\n  var T = C.texte;\n  var ziel = document.getElementById('firmenfitness-formular');\n  if (!ziel || ziel.shadowRoot) return;\n  // Shadow DOM: Das Design der Website und des Formulars stören sich nicht.\n  var wurzel = ziel.attachShadow({ mode: 'open' });\n  var start = Date.now();\n  var vorgang = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');\n\n  var token = C.token || '';\n  var m = /[#&]ff-k=([a-f0-9]{64})/.exec(location.hash);\n  if (m) {\n    token = m[1];\n    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ohne Folgen */ }\n  }\n\n  // Baut Elemente nur aus Text, nie aus HTML.\n  function el(tag, attr, kinder) {\n    var e = document.createElement(tag);\n    Object.keys(attr || {}).forEach(function (k) { if (attr[k] !== undefined && attr[k] !== false) e.setAttribute(k, attr[k] === true ? '' : attr[k]); });\n    [].concat(kinder || []).forEach(function (k) { if (k) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });\n    return e;\n  }\n\n  var d = C.design;\n  var stil = el('style', {}, [\n    ':host{all:initial;display:block;--akzent:' + d.akzent + ';--auf:' + d.aufAkzent + ';--text:' + d.text + ';--grund:' + d.grund + ';--rund:' + d.rundung + 'px;--fehler:#b3261e}' +\n    '*{box-sizing:border-box}' +\n    '.k{font:400 16px/1.5 system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;color:var(--text);background:var(--grund);padding:28px 20px;border-radius:var(--rund);-webkit-font-smoothing:antialiased}' +\n    '@media(min-width:520px){.k{padding:40px}}' +\n    'img{display:block;max-height:44px;max-width:200px;margin:0 0 28px}' +\n    'h2{font-size:28px;line-height:1.15;letter-spacing:-.02em;font-weight:650;margin:0 0 10px}' +\n    'h2:focus{outline:none}p{margin:0 0 16px;white-space:pre-line}.leise{opacity:.75}' +\n    '.kasten{border:1.5px solid var(--text);border-radius:var(--rund);padding:18px;margin:24px 0}.kasten p{font-weight:550}' +\n    '.feld{margin:0 0 18px}label{display:block;font-weight:550;font-size:15px;margin:0 0 6px}.opt{font-weight:400;opacity:.7}' +\n    'input:not([type=checkbox]),select{width:100%;height:52px;padding:0 14px;font:inherit;color:inherit;background:transparent;border:1px solid color-mix(in srgb,var(--text) 55%,transparent);border-radius:min(var(--rund),16px);transition:border-color .15s,box-shadow .15s}' +\n    'select option{color:#111;background:#fff}' +\n    'input:focus-visible,select:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid var(--text);outline-offset:2px}' +\n    '[aria-invalid=true]{border-color:var(--fehler)!important;border-width:2px!important}' +\n    '.hilfe{font-size:14px;opacity:.75;margin:6px 0 0}.fehler{font-size:14px;font-weight:550;margin:6px 0 0;color:var(--text)}.fehler:before{content:\"! \";color:var(--fehler);font-weight:700}' +\n    '.haken{display:flex;gap:12px;align-items:flex-start;font-weight:450;margin:0;cursor:pointer}.haken input{width:22px;height:22px;flex:none;margin:1px 0 0;accent-color:var(--akzent)}' +\n    'button{width:100%;height:54px;border:0;border-radius:min(var(--rund),27px);background:var(--akzent);color:var(--auf);font:inherit;font-weight:600;cursor:pointer;transition:opacity .15s,transform .15s}button:hover{opacity:.88}button:active{transform:scale(.99)}button[disabled]{opacity:.6;cursor:default}' +\n    'a{color:inherit;text-underline-offset:3px}.klein{font-size:14px;margin:18px 0 0}.falle{position:absolute;left:-9999px}' +\n    '.meldung{border-left:4px solid var(--fehler);padding:4px 0 4px 14px;margin:0 0 18px;font-weight:550}.meldung:empty{display:none}ul{margin:0 0 20px;padding-left:20px}' +\n    '@media(prefers-reduced-motion:reduce){*{transition:none!important}}',\n  ]);\n  var karte = el('div', { 'class': 'k', lang: 'de' });\n  wurzel.appendChild(stil);\n  wurzel.appendChild(karte);\n\n  function zeigen(teile) { karte.replaceChildren.apply(karte, teile.filter(Boolean)); }\n  function text(titel, inhalt, fokus) {\n    var h = el('h2', { tabindex: '-1' }, titel);\n    zeigen([logo(), h, inhalt && el('p', { role: 'status' }, inhalt)]);\n    if (fokus) { h.focus(); ziel.scrollIntoView({ block: 'nearest' }); }\n  }\n  function logo() { return C.logo ? el('img', { src: C.logo, alt: C.club, referrerpolicy: 'no-referrer' }) : null; }\n  function senden(daten) {\n    if (C.vorschau) return new Promise(function (ok) { setTimeout(function () { ok({ ok: false, meldung: T.vorschau }); }, 300); });\n    return fetch(C.url, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(daten) })\n      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })\n      .catch(function () { return { ok: false, meldung: T.netz }; });\n  }\n\n  function feld(f) {\n    var hilfe = f.hilfe ? el('p', { 'class': 'hilfe', id: 'h-' + f.nr }, f.hilfe) : null;\n    var ein = el('input', {\n      id: 'f-' + f.nr, name: f.key, type: f.typ === 'email' ? 'email' : 'text', maxlength: f.max, autocomplete: f.auto || 'off',\n      inputmode: f.typ === 'datum' ? 'numeric' : undefined, 'aria-required': f.pflicht ? 'true' : undefined,\n      'aria-describedby': hilfe ? 'h-' + f.nr : undefined, spellcheck: 'false', autocapitalize: f.typ === 'email' ? 'none' : undefined,\n    });\n    if (f.typ === 'datum') {\n      // Setzt die Punkte beim Tippen, stört aber nicht beim Löschen.\n      ein.addEventListener('input', function (ev) {\n        if ((ev.inputType || '').indexOf('delete') === 0 || /[^\\d.]/.test(ein.value) || ein.selectionStart !== ein.value.length) return;\n        if (/^\\d{2}$/.test(ein.value) || /^\\d{1,2}\\.\\d{2}$/.test(ein.value)) ein.value += '.';\n      });\n    }\n    return el('div', { 'class': 'feld', 'data-key': f.key }, [el('label', { 'for': 'f-' + f.nr }, [f.label, f.pflicht ? '' : el('span', { 'class': 'opt' }, ' (' + T.optional + ')')]), ein, hilfe]);\n  }\n  function haken() {\n    return el('div', { 'class': 'feld', 'data-key': 'bestaetigung', style: 'margin:0' }, [\n      el('label', { 'class': 'haken' }, [el('input', { type: 'checkbox', name: 'bestaetigung', 'aria-required': 'true' }), el('span', {}, C.hinweisHaken)])]);\n  }\n  function hinweis() {\n    return el('div', { 'class': 'kasten' }, [el('p', {}, C.hinweisText),\n      C.hinweisLink && el('p', {}, el('a', { href: C.hinweisLink, target: '_blank', rel: 'noopener noreferrer' }, T.playtomicLink)), haken()]);\n  }\n\n  function fehlerZeigen(form, antwort) {\n    form.querySelectorAll('.fehler').forEach(function (x) { x.remove(); });\n    form.querySelectorAll('[aria-invalid]').forEach(function (x) { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-errormessage'); });\n    var erstes = null, fehler = antwort.fehler || {};\n    form.querySelectorAll('[data-key]').forEach(function (box, i) {\n      var t = fehler[box.getAttribute('data-key')];\n      if (!t) return;\n      var ein = box.querySelector('input,select');\n      ein.setAttribute('aria-invalid', 'true');\n      ein.setAttribute('aria-errormessage', 'e-' + i);\n      box.appendChild(el('p', { 'class': 'fehler', id: 'e-' + i }, t));\n      erstes = erstes || ein;\n    });\n    form.querySelector('.meldung').textContent = antwort.meldung || (erstes ? T.fehlerTitel : '');\n    if (erstes) erstes.focus();\n  }\n\n  function formular(felder, mitHinweis, knopf, aktion, danke, dankeText, oben, unten) {\n    var button = el('button', { type: 'submit' }, knopf);\n    var falle = el('input', { name: 'webseite', tabindex: '-1', autocomplete: 'off' });\n    var form = el('form', { novalidate: true }, [\n      el('div', { 'class': 'meldung', role: 'alert' }), mitHinweis && hinweis(),\n    ].concat(felder, [el('div', { 'class': 'falle', 'aria-hidden': 'true' }, el('label', {}, ['Webseite', falle])), button, unten]));\n    form.addEventListener('submit', function (ev) {\n      ev.preventDefault();\n      if (button.disabled) return;\n      var daten = { aktion: aktion, werte: {}, vorgang: vorgang, dauer: Date.now() - start, webseite: falle.value, token: token };\n      form.querySelectorAll('input[name],select[name]').forEach(function (x) {\n        if (x.name === 'bestaetigung') daten.bestaetigung = x.checked;\n        else if (x.name === 'anbieter') daten.anbieter = x.value;\n        else if (x.name !== 'webseite') daten.werte[x.name] = x.value;\n      });\n      button.disabled = true;\n      button.textContent = T.sendet;\n      senden(daten).then(function (a) {\n        if (a.ok) return text(danke, dankeText, true);\n        button.disabled = false;\n        button.textContent = knopf;\n        fehlerZeigen(form, a);\n      });\n    });\n    zeigen(oben.concat(form));\n  }\n\n  function anmeldung() {\n    var felder = C.felder.map(function (f, i) { f.nr = i; return feld(f); });\n    if (C.anbieter.length > 1) {\n      felder.unshift(el('div', { 'class': 'feld', 'data-key': 'anbieter' }, [el('label', { 'for': 'f-anb' }, T.anbieter),\n        el('select', { id: 'f-anb', name: 'anbieter' }, [el('option', { value: '' }, T.bitteWaehlen)].concat(C.anbieter.map(function (a) { return el('option', { value: a.name }, a.name); })))]));\n    }\n    var a = C.anbieter[0];\n    if (C.anbieter.length === 1 && a.hilfe) C.felder.forEach(function (f, i) { if (f.key === 'mitgliedsId') { f.hilfe = a.hilfe; felder[i] = feld(f); } });\n    var unten = el('p', { 'class': 'klein' }, [C.datenschutzText + ' ', C.datenschutzLink && el('a', { href: C.datenschutzLink, target: '_blank', rel: 'noopener noreferrer' }, T.datenschutzLink)]);\n    formular(felder, true, T.absenden, 'anmelden', T.dankeTitel, T.dankeText,\n      [logo(), el('h2', {}, C.titel), C.einleitung && el('p', { 'class': 'leise' }, C.einleitung), C.anbieter.length === 1 && el('p', { 'class': 'leise' }, T.anbieter + ': ' + a.name)], unten);\n  }\n  function korrektur() {\n    text(T.laedt);\n    senden({ aktion: 'korrekturLesen', token: token }).then(function (a) {\n      if (!a.ok) return text(T.korrekturTitel, a.meldung);\n      var felder = C.felder.filter(function (f) { return a.felder.indexOf(f.key) >= 0; }).map(function (f, i) { f.nr = i; return feld(f); });\n      formular(felder, a.felder.indexOf('bestaetigung') >= 0, T.korrekturAbsenden, 'korrigieren', T.korrekturDanke, T.dankeText,\n        [logo(), el('h2', {}, T.korrekturTitel), el('p', {}, T.korrekturText), el('ul', {}, a.gruende.map(function (g) { return el('li', {}, g); }))]);\n    });\n  }\n\n  if (token) korrektur();\n  else if (!C.offen) text(C.titel || '', T.geschlossen);\n  else anmeldung();\n})();\n",
 "qr": "//---------------------------------------------------------------------\n//\n// QR Code Generator for JavaScript\n//\n// Copyright (c) 2009 Kazuhiko Arase\n//\n// URL: http://www.d-project.com/\n//\n// Licensed under the MIT license:\n//  http://www.opensource.org/licenses/mit-license.php\n//\n// The word 'QR Code' is registered trademark of\n// DENSO WAVE INCORPORATED\n//  http://www.denso-wave.com/qrcode/faqpatent-e.html\n//\n//---------------------------------------------------------------------\n\nvar qrcode = function() {\n\n  //---------------------------------------------------------------------\n  // qrcode\n  //---------------------------------------------------------------------\n\n  /**\n   * qrcode\n   * @param typeNumber 1 to 40\n   * @param errorCorrectionLevel 'L','M','Q','H'\n   */\n  var qrcode = function(typeNumber, errorCorrectionLevel) {\n\n    var PAD0 = 0xEC;\n    var PAD1 = 0x11;\n\n    var _typeNumber = typeNumber;\n    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];\n    var _modules = null;\n    var _moduleCount = 0;\n    var _dataCache = null;\n    var _dataList = [];\n\n    var _this = {};\n\n    var makeImpl = function(test, maskPattern) {\n\n      _moduleCount = _typeNumber * 4 + 17;\n      _modules = function(moduleCount) {\n        var modules = new Array(moduleCount);\n        for (var row = 0; row < moduleCount; row += 1) {\n          modules[row] = new Array(moduleCount);\n          for (var col = 0; col < moduleCount; col += 1) {\n            modules[row][col] = null;\n          }\n        }\n        return modules;\n      }(_moduleCount);\n\n      setupPositionProbePattern(0, 0);\n      setupPositionProbePattern(_moduleCount - 7, 0);\n      setupPositionProbePattern(0, _moduleCount - 7);\n      setupPositionAdjustPattern();\n      setupTimingPattern();\n      setupTypeInfo(test, maskPattern);\n\n      if (_typeNumber >= 7) {\n        setupTypeNumber(test);\n      }\n\n      if (_dataCache == null) {\n        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);\n      }\n\n      mapData(_dataCache, maskPattern);\n    };\n\n    var setupPositionProbePattern = function(row, col) {\n\n      for (var r = -1; r <= 7; r += 1) {\n\n        if (row + r <= -1 || _moduleCount <= row + r) continue;\n\n        for (var c = -1; c <= 7; c += 1) {\n\n          if (col + c <= -1 || _moduleCount <= col + c) continue;\n\n          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )\n              || (0 <= c && c <= 6 && (r == 0 || r == 6) )\n              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {\n            _modules[row + r][col + c] = true;\n          } else {\n            _modules[row + r][col + c] = false;\n          }\n        }\n      }\n    };\n\n    var getBestMaskPattern = function() {\n\n      var minLostPoint = 0;\n      var pattern = 0;\n\n      for (var i = 0; i < 8; i += 1) {\n\n        makeImpl(true, i);\n\n        var lostPoint = QRUtil.getLostPoint(_this);\n\n        if (i == 0 || minLostPoint > lostPoint) {\n          minLostPoint = lostPoint;\n          pattern = i;\n        }\n      }\n\n      return pattern;\n    };\n\n    var setupTimingPattern = function() {\n\n      for (var r = 8; r < _moduleCount - 8; r += 1) {\n        if (_modules[r][6] != null) {\n          continue;\n        }\n        _modules[r][6] = (r % 2 == 0);\n      }\n\n      for (var c = 8; c < _moduleCount - 8; c += 1) {\n        if (_modules[6][c] != null) {\n          continue;\n        }\n        _modules[6][c] = (c % 2 == 0);\n      }\n    };\n\n    var setupPositionAdjustPattern = function() {\n\n      var pos = QRUtil.getPatternPosition(_typeNumber);\n\n      for (var i = 0; i < pos.length; i += 1) {\n\n        for (var j = 0; j < pos.length; j += 1) {\n\n          var row = pos[i];\n          var col = pos[j];\n\n          if (_modules[row][col] != null) {\n            continue;\n          }\n\n          for (var r = -2; r <= 2; r += 1) {\n\n            for (var c = -2; c <= 2; c += 1) {\n\n              if (r == -2 || r == 2 || c == -2 || c == 2\n                  || (r == 0 && c == 0) ) {\n                _modules[row + r][col + c] = true;\n              } else {\n                _modules[row + r][col + c] = false;\n              }\n            }\n          }\n        }\n      }\n    };\n\n    var setupTypeNumber = function(test) {\n\n      var bits = QRUtil.getBCHTypeNumber(_typeNumber);\n\n      for (var i = 0; i < 18; i += 1) {\n        var mod = (!test && ( (bits >> i) & 1) == 1);\n        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;\n      }\n\n      for (var i = 0; i < 18; i += 1) {\n        var mod = (!test && ( (bits >> i) & 1) == 1);\n        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;\n      }\n    };\n\n    var setupTypeInfo = function(test, maskPattern) {\n\n      var data = (_errorCorrectionLevel << 3) | maskPattern;\n      var bits = QRUtil.getBCHTypeInfo(data);\n\n      // vertical\n      for (var i = 0; i < 15; i += 1) {\n\n        var mod = (!test && ( (bits >> i) & 1) == 1);\n\n        if (i < 6) {\n          _modules[i][8] = mod;\n        } else if (i < 8) {\n          _modules[i + 1][8] = mod;\n        } else {\n          _modules[_moduleCount - 15 + i][8] = mod;\n        }\n      }\n\n      // horizontal\n      for (var i = 0; i < 15; i += 1) {\n\n        var mod = (!test && ( (bits >> i) & 1) == 1);\n\n        if (i < 8) {\n          _modules[8][_moduleCount - i - 1] = mod;\n        } else if (i < 9) {\n          _modules[8][15 - i - 1 + 1] = mod;\n        } else {\n          _modules[8][15 - i - 1] = mod;\n        }\n      }\n\n      // fixed module\n      _modules[_moduleCount - 8][8] = (!test);\n    };\n\n    var mapData = function(data, maskPattern) {\n\n      var inc = -1;\n      var row = _moduleCount - 1;\n      var bitIndex = 7;\n      var byteIndex = 0;\n      var maskFunc = QRUtil.getMaskFunction(maskPattern);\n\n      for (var col = _moduleCount - 1; col > 0; col -= 2) {\n\n        if (col == 6) col -= 1;\n\n        while (true) {\n\n          for (var c = 0; c < 2; c += 1) {\n\n            if (_modules[row][col - c] == null) {\n\n              var dark = false;\n\n              if (byteIndex < data.length) {\n                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);\n              }\n\n              var mask = maskFunc(row, col - c);\n\n              if (mask) {\n                dark = !dark;\n              }\n\n              _modules[row][col - c] = dark;\n              bitIndex -= 1;\n\n              if (bitIndex == -1) {\n                byteIndex += 1;\n                bitIndex = 7;\n              }\n            }\n          }\n\n          row += inc;\n\n          if (row < 0 || _moduleCount <= row) {\n            row -= inc;\n            inc = -inc;\n            break;\n          }\n        }\n      }\n    };\n\n    var createBytes = function(buffer, rsBlocks) {\n\n      var offset = 0;\n\n      var maxDcCount = 0;\n      var maxEcCount = 0;\n\n      var dcdata = new Array(rsBlocks.length);\n      var ecdata = new Array(rsBlocks.length);\n\n      for (var r = 0; r < rsBlocks.length; r += 1) {\n\n        var dcCount = rsBlocks[r].dataCount;\n        var ecCount = rsBlocks[r].totalCount - dcCount;\n\n        maxDcCount = Math.max(maxDcCount, dcCount);\n        maxEcCount = Math.max(maxEcCount, ecCount);\n\n        dcdata[r] = new Array(dcCount);\n\n        for (var i = 0; i < dcdata[r].length; i += 1) {\n          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];\n        }\n        offset += dcCount;\n\n        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);\n        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);\n\n        var modPoly = rawPoly.mod(rsPoly);\n        ecdata[r] = new Array(rsPoly.getLength() - 1);\n        for (var i = 0; i < ecdata[r].length; i += 1) {\n          var modIndex = i + modPoly.getLength() - ecdata[r].length;\n          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;\n        }\n      }\n\n      var totalCodeCount = 0;\n      for (var i = 0; i < rsBlocks.length; i += 1) {\n        totalCodeCount += rsBlocks[i].totalCount;\n      }\n\n      var data = new Array(totalCodeCount);\n      var index = 0;\n\n      for (var i = 0; i < maxDcCount; i += 1) {\n        for (var r = 0; r < rsBlocks.length; r += 1) {\n          if (i < dcdata[r].length) {\n            data[index] = dcdata[r][i];\n            index += 1;\n          }\n        }\n      }\n\n      for (var i = 0; i < maxEcCount; i += 1) {\n        for (var r = 0; r < rsBlocks.length; r += 1) {\n          if (i < ecdata[r].length) {\n            data[index] = ecdata[r][i];\n            index += 1;\n          }\n        }\n      }\n\n      return data;\n    };\n\n    var createData = function(typeNumber, errorCorrectionLevel, dataList) {\n\n      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);\n\n      var buffer = qrBitBuffer();\n\n      for (var i = 0; i < dataList.length; i += 1) {\n        var data = dataList[i];\n        buffer.put(data.getMode(), 4);\n        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );\n        data.write(buffer);\n      }\n\n      // calc num max data.\n      var totalDataCount = 0;\n      for (var i = 0; i < rsBlocks.length; i += 1) {\n        totalDataCount += rsBlocks[i].dataCount;\n      }\n\n      if (buffer.getLengthInBits() > totalDataCount * 8) {\n        throw 'code length overflow. ('\n          + buffer.getLengthInBits()\n          + '>'\n          + totalDataCount * 8\n          + ')';\n      }\n\n      // end code\n      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {\n        buffer.put(0, 4);\n      }\n\n      // padding\n      while (buffer.getLengthInBits() % 8 != 0) {\n        buffer.putBit(false);\n      }\n\n      // padding\n      while (true) {\n\n        if (buffer.getLengthInBits() >= totalDataCount * 8) {\n          break;\n        }\n        buffer.put(PAD0, 8);\n\n        if (buffer.getLengthInBits() >= totalDataCount * 8) {\n          break;\n        }\n        buffer.put(PAD1, 8);\n      }\n\n      return createBytes(buffer, rsBlocks);\n    };\n\n    _this.addData = function(data, mode) {\n\n      mode = mode || 'Byte';\n\n      var newData = null;\n\n      switch(mode) {\n      case 'Numeric' :\n        newData = qrNumber(data);\n        break;\n      case 'Alphanumeric' :\n        newData = qrAlphaNum(data);\n        break;\n      case 'Byte' :\n        newData = qr8BitByte(data);\n        break;\n      case 'Kanji' :\n        newData = qrKanji(data);\n        break;\n      default :\n        throw 'mode:' + mode;\n      }\n\n      _dataList.push(newData);\n      _dataCache = null;\n    };\n\n    _this.isDark = function(row, col) {\n      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {\n        throw row + ',' + col;\n      }\n      return _modules[row][col];\n    };\n\n    _this.getModuleCount = function() {\n      return _moduleCount;\n    };\n\n    _this.make = function() {\n      if (_typeNumber < 1) {\n        var typeNumber = 1;\n\n        for (; typeNumber < 40; typeNumber++) {\n          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);\n          var buffer = qrBitBuffer();\n\n          for (var i = 0; i < _dataList.length; i++) {\n            var data = _dataList[i];\n            buffer.put(data.getMode(), 4);\n            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );\n            data.write(buffer);\n          }\n\n          var totalDataCount = 0;\n          for (var i = 0; i < rsBlocks.length; i++) {\n            totalDataCount += rsBlocks[i].dataCount;\n          }\n\n          if (buffer.getLengthInBits() <= totalDataCount * 8) {\n            break;\n          }\n        }\n\n        _typeNumber = typeNumber;\n      }\n\n      makeImpl(false, getBestMaskPattern() );\n    };\n\n    _this.createTableTag = function(cellSize, margin) {\n\n      cellSize = cellSize || 2;\n      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;\n\n      var qrHtml = '';\n\n      qrHtml += '<table style=\"';\n      qrHtml += ' border-width: 0px; border-style: none;';\n      qrHtml += ' border-collapse: collapse;';\n      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';\n      qrHtml += '\">';\n      qrHtml += '<tbody>';\n\n      for (var r = 0; r < _this.getModuleCount(); r += 1) {\n\n        qrHtml += '<tr>';\n\n        for (var c = 0; c < _this.getModuleCount(); c += 1) {\n          qrHtml += '<td style=\"';\n          qrHtml += ' border-width: 0px; border-style: none;';\n          qrHtml += ' border-collapse: collapse;';\n          qrHtml += ' padding: 0px; margin: 0px;';\n          qrHtml += ' width: ' + cellSize + 'px;';\n          qrHtml += ' height: ' + cellSize + 'px;';\n          qrHtml += ' background-color: ';\n          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';\n          qrHtml += ';';\n          qrHtml += '\"/>';\n        }\n\n        qrHtml += '</tr>';\n      }\n\n      qrHtml += '</tbody>';\n      qrHtml += '</table>';\n\n      return qrHtml;\n    };\n\n    _this.createSvgTag = function(cellSize, margin, alt, title) {\n\n      var opts = {};\n      if (typeof arguments[0] == 'object') {\n        // Called by options.\n        opts = arguments[0];\n        // overwrite cellSize and margin.\n        cellSize = opts.cellSize;\n        margin = opts.margin;\n        alt = opts.alt;\n        title = opts.title;\n      }\n\n      cellSize = cellSize || 2;\n      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;\n\n      // Compose alt property surrogate\n      alt = (typeof alt === 'string') ? {text: alt} : alt || {};\n      alt.text = alt.text || null;\n      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;\n\n      // Compose title property surrogate\n      title = (typeof title === 'string') ? {text: title} : title || {};\n      title.text = title.text || null;\n      title.id = (title.text) ? title.id || 'qrcode-title' : null;\n\n      var size = _this.getModuleCount() * cellSize + margin * 2;\n      var c, mc, r, mr, qrSvg='', rect;\n\n      rect = 'l' + cellSize + ',0 0,' + cellSize +\n        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';\n\n      qrSvg += '<svg version=\"1.1\" xmlns=\"http://www.w3.org/2000/svg\"';\n      qrSvg += !opts.scalable ? ' width=\"' + size + 'px\" height=\"' + size + 'px\"' : '';\n      qrSvg += ' viewBox=\"0 0 ' + size + ' ' + size + '\" ';\n      qrSvg += ' preserveAspectRatio=\"xMinYMin meet\"';\n      qrSvg += (title.text || alt.text) ? ' role=\"img\" aria-labelledby=\"' +\n          escapeXml([title.id, alt.id].join(' ').trim() ) + '\"' : '';\n      qrSvg += '>';\n      qrSvg += (title.text) ? '<title id=\"' + escapeXml(title.id) + '\">' +\n          escapeXml(title.text) + '</title>' : '';\n      qrSvg += (alt.text) ? '<description id=\"' + escapeXml(alt.id) + '\">' +\n          escapeXml(alt.text) + '</description>' : '';\n      qrSvg += '<rect width=\"100%\" height=\"100%\" fill=\"white\" cx=\"0\" cy=\"0\"/>';\n      qrSvg += '<path d=\"';\n\n      for (r = 0; r < _this.getModuleCount(); r += 1) {\n        mr = r * cellSize + margin;\n        for (c = 0; c < _this.getModuleCount(); c += 1) {\n          if (_this.isDark(r, c) ) {\n            mc = c*cellSize+margin;\n            qrSvg += 'M' + mc + ',' + mr + rect;\n          }\n        }\n      }\n\n      qrSvg += '\" stroke=\"transparent\" fill=\"black\"/>';\n      qrSvg += '</svg>';\n\n      return qrSvg;\n    };\n\n    _this.createDataURL = function(cellSize, margin) {\n\n      cellSize = cellSize || 2;\n      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;\n\n      var size = _this.getModuleCount() * cellSize + margin * 2;\n      var min = margin;\n      var max = size - margin;\n\n      return createDataURL(size, size, function(x, y) {\n        if (min <= x && x < max && min <= y && y < max) {\n          var c = Math.floor( (x - min) / cellSize);\n          var r = Math.floor( (y - min) / cellSize);\n          return _this.isDark(r, c)? 0 : 1;\n        } else {\n          return 1;\n        }\n      } );\n    };\n\n    _this.createImgTag = function(cellSize, margin, alt) {\n\n      cellSize = cellSize || 2;\n      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;\n\n      var size = _this.getModuleCount() * cellSize + margin * 2;\n\n      var img = '';\n      img += '<img';\n      img += '\\u0020src=\"';\n      img += _this.createDataURL(cellSize, margin);\n      img += '\"';\n      img += '\\u0020width=\"';\n      img += size;\n      img += '\"';\n      img += '\\u0020height=\"';\n      img += size;\n      img += '\"';\n      if (alt) {\n        img += '\\u0020alt=\"';\n        img += escapeXml(alt);\n        img += '\"';\n      }\n      img += '/>';\n\n      return img;\n    };\n\n    var escapeXml = function(s) {\n      var escaped = '';\n      for (var i = 0; i < s.length; i += 1) {\n        var c = s.charAt(i);\n        switch(c) {\n        case '<': escaped += '&lt;'; break;\n        case '>': escaped += '&gt;'; break;\n        case '&': escaped += '&amp;'; break;\n        case '\"': escaped += '&quot;'; break;\n        default : escaped += c; break;\n        }\n      }\n      return escaped;\n    };\n\n    var _createHalfASCII = function(margin) {\n      var cellSize = 1;\n      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;\n\n      var size = _this.getModuleCount() * cellSize + margin * 2;\n      var min = margin;\n      var max = size - margin;\n\n      var y, x, r1, r2, p;\n\n      var blocks = {\n        '██': '█',\n        '█ ': '▀',\n        ' █': '▄',\n        '  ': ' '\n      };\n\n      var blocksLastLineNoMargin = {\n        '██': '▀',\n        '█ ': '▀',\n        ' █': ' ',\n        '  ': ' '\n      };\n\n      var ascii = '';\n      for (y = 0; y < size; y += 2) {\n        r1 = Math.floor((y - min) / cellSize);\n        r2 = Math.floor((y + 1 - min) / cellSize);\n        for (x = 0; x < size; x += 1) {\n          p = '█';\n\n          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {\n            p = ' ';\n          }\n\n          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {\n            p += ' ';\n          }\n          else {\n            p += '█';\n          }\n\n          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.\n          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];\n        }\n\n        ascii += '\\n';\n      }\n\n      if (size % 2 && margin > 0) {\n        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');\n      }\n\n      return ascii.substring(0, ascii.length-1);\n    };\n\n    _this.createASCII = function(cellSize, margin) {\n      cellSize = cellSize || 1;\n\n      if (cellSize < 2) {\n        return _createHalfASCII(margin);\n      }\n\n      cellSize -= 1;\n      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;\n\n      var size = _this.getModuleCount() * cellSize + margin * 2;\n      var min = margin;\n      var max = size - margin;\n\n      var y, x, r, p;\n\n      var white = Array(cellSize+1).join('██');\n      var black = Array(cellSize+1).join('  ');\n\n      var ascii = '';\n      var line = '';\n      for (y = 0; y < size; y += 1) {\n        r = Math.floor( (y - min) / cellSize);\n        line = '';\n        for (x = 0; x < size; x += 1) {\n          p = 1;\n\n          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {\n            p = 0;\n          }\n\n          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.\n          line += p ? white : black;\n        }\n\n        for (r = 0; r < cellSize; r += 1) {\n          ascii += line + '\\n';\n        }\n      }\n\n      return ascii.substring(0, ascii.length-1);\n    };\n\n    _this.renderTo2dContext = function(context, cellSize) {\n      cellSize = cellSize || 2;\n      var length = _this.getModuleCount();\n      for (var row = 0; row < length; row++) {\n        for (var col = 0; col < length; col++) {\n          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';\n          context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);\n        }\n      }\n    }\n\n    return _this;\n  };\n\n  //---------------------------------------------------------------------\n  // qrcode.stringToBytes\n  //---------------------------------------------------------------------\n\n  qrcode.stringToBytesFuncs = {\n    'default' : function(s) {\n      var bytes = [];\n      for (var i = 0; i < s.length; i += 1) {\n        var c = s.charCodeAt(i);\n        bytes.push(c & 0xff);\n      }\n      return bytes;\n    }\n  };\n\n  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];\n\n  //---------------------------------------------------------------------\n  // qrcode.createStringToBytes\n  //---------------------------------------------------------------------\n\n  /**\n   * @param unicodeData base64 string of byte array.\n   * [16bit Unicode],[16bit Bytes], ...\n   * @param numChars\n   */\n  qrcode.createStringToBytes = function(unicodeData, numChars) {\n\n    // create conversion map.\n\n    var unicodeMap = function() {\n\n      var bin = base64DecodeInputStream(unicodeData);\n      var read = function() {\n        var b = bin.read();\n        if (b == -1) throw 'eof';\n        return b;\n      };\n\n      var count = 0;\n      var unicodeMap = {};\n      while (true) {\n        var b0 = bin.read();\n        if (b0 == -1) break;\n        var b1 = read();\n        var b2 = read();\n        var b3 = read();\n        var k = String.fromCharCode( (b0 << 8) | b1);\n        var v = (b2 << 8) | b3;\n        unicodeMap[k] = v;\n        count += 1;\n      }\n      if (count != numChars) {\n        throw count + ' != ' + numChars;\n      }\n\n      return unicodeMap;\n    }();\n\n    var unknownChar = '?'.charCodeAt(0);\n\n    return function(s) {\n      var bytes = [];\n      for (var i = 0; i < s.length; i += 1) {\n        var c = s.charCodeAt(i);\n        if (c < 128) {\n          bytes.push(c);\n        } else {\n          var b = unicodeMap[s.charAt(i)];\n          if (typeof b == 'number') {\n            if ( (b & 0xff) == b) {\n              // 1byte\n              bytes.push(b);\n            } else {\n              // 2bytes\n              bytes.push(b >>> 8);\n              bytes.push(b & 0xff);\n            }\n          } else {\n            bytes.push(unknownChar);\n          }\n        }\n      }\n      return bytes;\n    };\n  };\n\n  //---------------------------------------------------------------------\n  // QRMode\n  //---------------------------------------------------------------------\n\n  var QRMode = {\n    MODE_NUMBER :    1 << 0,\n    MODE_ALPHA_NUM : 1 << 1,\n    MODE_8BIT_BYTE : 1 << 2,\n    MODE_KANJI :     1 << 3\n  };\n\n  //---------------------------------------------------------------------\n  // QRErrorCorrectionLevel\n  //---------------------------------------------------------------------\n\n  var QRErrorCorrectionLevel = {\n    L : 1,\n    M : 0,\n    Q : 3,\n    H : 2\n  };\n\n  //---------------------------------------------------------------------\n  // QRMaskPattern\n  //---------------------------------------------------------------------\n\n  var QRMaskPattern = {\n    PATTERN000 : 0,\n    PATTERN001 : 1,\n    PATTERN010 : 2,\n    PATTERN011 : 3,\n    PATTERN100 : 4,\n    PATTERN101 : 5,\n    PATTERN110 : 6,\n    PATTERN111 : 7\n  };\n\n  //---------------------------------------------------------------------\n  // QRUtil\n  //---------------------------------------------------------------------\n\n  var QRUtil = function() {\n\n    var PATTERN_POSITION_TABLE = [\n      [],\n      [6, 18],\n      [6, 22],\n      [6, 26],\n      [6, 30],\n      [6, 34],\n      [6, 22, 38],\n      [6, 24, 42],\n      [6, 26, 46],\n      [6, 28, 50],\n      [6, 30, 54],\n      [6, 32, 58],\n      [6, 34, 62],\n      [6, 26, 46, 66],\n      [6, 26, 48, 70],\n      [6, 26, 50, 74],\n      [6, 30, 54, 78],\n      [6, 30, 56, 82],\n      [6, 30, 58, 86],\n      [6, 34, 62, 90],\n      [6, 28, 50, 72, 94],\n      [6, 26, 50, 74, 98],\n      [6, 30, 54, 78, 102],\n      [6, 28, 54, 80, 106],\n      [6, 32, 58, 84, 110],\n      [6, 30, 58, 86, 114],\n      [6, 34, 62, 90, 118],\n      [6, 26, 50, 74, 98, 122],\n      [6, 30, 54, 78, 102, 126],\n      [6, 26, 52, 78, 104, 130],\n      [6, 30, 56, 82, 108, 134],\n      [6, 34, 60, 86, 112, 138],\n      [6, 30, 58, 86, 114, 142],\n      [6, 34, 62, 90, 118, 146],\n      [6, 30, 54, 78, 102, 126, 150],\n      [6, 24, 50, 76, 102, 128, 154],\n      [6, 28, 54, 80, 106, 132, 158],\n      [6, 32, 58, 84, 110, 136, 162],\n      [6, 26, 54, 82, 110, 138, 166],\n      [6, 30, 58, 86, 114, 142, 170]\n    ];\n    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);\n    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);\n    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);\n\n    var _this = {};\n\n    var getBCHDigit = function(data) {\n      var digit = 0;\n      while (data != 0) {\n        digit += 1;\n        data >>>= 1;\n      }\n      return digit;\n    };\n\n    _this.getBCHTypeInfo = function(data) {\n      var d = data << 10;\n      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {\n        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );\n      }\n      return ( (data << 10) | d) ^ G15_MASK;\n    };\n\n    _this.getBCHTypeNumber = function(data) {\n      var d = data << 12;\n      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {\n        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );\n      }\n      return (data << 12) | d;\n    };\n\n    _this.getPatternPosition = function(typeNumber) {\n      return PATTERN_POSITION_TABLE[typeNumber - 1];\n    };\n\n    _this.getMaskFunction = function(maskPattern) {\n\n      switch (maskPattern) {\n\n      case QRMaskPattern.PATTERN000 :\n        return function(i, j) { return (i + j) % 2 == 0; };\n      case QRMaskPattern.PATTERN001 :\n        return function(i, j) { return i % 2 == 0; };\n      case QRMaskPattern.PATTERN010 :\n        return function(i, j) { return j % 3 == 0; };\n      case QRMaskPattern.PATTERN011 :\n        return function(i, j) { return (i + j) % 3 == 0; };\n      case QRMaskPattern.PATTERN100 :\n        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };\n      case QRMaskPattern.PATTERN101 :\n        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };\n      case QRMaskPattern.PATTERN110 :\n        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };\n      case QRMaskPattern.PATTERN111 :\n        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };\n\n      default :\n        throw 'bad maskPattern:' + maskPattern;\n      }\n    };\n\n    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {\n      var a = qrPolynomial([1], 0);\n      for (var i = 0; i < errorCorrectLength; i += 1) {\n        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );\n      }\n      return a;\n    };\n\n    _this.getLengthInBits = function(mode, type) {\n\n      if (1 <= type && type < 10) {\n\n        // 1 - 9\n\n        switch(mode) {\n        case QRMode.MODE_NUMBER    : return 10;\n        case QRMode.MODE_ALPHA_NUM : return 9;\n        case QRMode.MODE_8BIT_BYTE : return 8;\n        case QRMode.MODE_KANJI     : return 8;\n        default :\n          throw 'mode:' + mode;\n        }\n\n      } else if (type < 27) {\n\n        // 10 - 26\n\n        switch(mode) {\n        case QRMode.MODE_NUMBER    : return 12;\n        case QRMode.MODE_ALPHA_NUM : return 11;\n        case QRMode.MODE_8BIT_BYTE : return 16;\n        case QRMode.MODE_KANJI     : return 10;\n        default :\n          throw 'mode:' + mode;\n        }\n\n      } else if (type < 41) {\n\n        // 27 - 40\n\n        switch(mode) {\n        case QRMode.MODE_NUMBER    : return 14;\n        case QRMode.MODE_ALPHA_NUM : return 13;\n        case QRMode.MODE_8BIT_BYTE : return 16;\n        case QRMode.MODE_KANJI     : return 12;\n        default :\n          throw 'mode:' + mode;\n        }\n\n      } else {\n        throw 'type:' + type;\n      }\n    };\n\n    _this.getLostPoint = function(qrcode) {\n\n      var moduleCount = qrcode.getModuleCount();\n\n      var lostPoint = 0;\n\n      // LEVEL1\n\n      for (var row = 0; row < moduleCount; row += 1) {\n        for (var col = 0; col < moduleCount; col += 1) {\n\n          var sameCount = 0;\n          var dark = qrcode.isDark(row, col);\n\n          for (var r = -1; r <= 1; r += 1) {\n\n            if (row + r < 0 || moduleCount <= row + r) {\n              continue;\n            }\n\n            for (var c = -1; c <= 1; c += 1) {\n\n              if (col + c < 0 || moduleCount <= col + c) {\n                continue;\n              }\n\n              if (r == 0 && c == 0) {\n                continue;\n              }\n\n              if (dark == qrcode.isDark(row + r, col + c) ) {\n                sameCount += 1;\n              }\n            }\n          }\n\n          if (sameCount > 5) {\n            lostPoint += (3 + sameCount - 5);\n          }\n        }\n      };\n\n      // LEVEL2\n\n      for (var row = 0; row < moduleCount - 1; row += 1) {\n        for (var col = 0; col < moduleCount - 1; col += 1) {\n          var count = 0;\n          if (qrcode.isDark(row, col) ) count += 1;\n          if (qrcode.isDark(row + 1, col) ) count += 1;\n          if (qrcode.isDark(row, col + 1) ) count += 1;\n          if (qrcode.isDark(row + 1, col + 1) ) count += 1;\n          if (count == 0 || count == 4) {\n            lostPoint += 3;\n          }\n        }\n      }\n\n      // LEVEL3\n\n      for (var row = 0; row < moduleCount; row += 1) {\n        for (var col = 0; col < moduleCount - 6; col += 1) {\n          if (qrcode.isDark(row, col)\n              && !qrcode.isDark(row, col + 1)\n              &&  qrcode.isDark(row, col + 2)\n              &&  qrcode.isDark(row, col + 3)\n              &&  qrcode.isDark(row, col + 4)\n              && !qrcode.isDark(row, col + 5)\n              &&  qrcode.isDark(row, col + 6) ) {\n            lostPoint += 40;\n          }\n        }\n      }\n\n      for (var col = 0; col < moduleCount; col += 1) {\n        for (var row = 0; row < moduleCount - 6; row += 1) {\n          if (qrcode.isDark(row, col)\n              && !qrcode.isDark(row + 1, col)\n              &&  qrcode.isDark(row + 2, col)\n              &&  qrcode.isDark(row + 3, col)\n              &&  qrcode.isDark(row + 4, col)\n              && !qrcode.isDark(row + 5, col)\n              &&  qrcode.isDark(row + 6, col) ) {\n            lostPoint += 40;\n          }\n        }\n      }\n\n      // LEVEL4\n\n      var darkCount = 0;\n\n      for (var col = 0; col < moduleCount; col += 1) {\n        for (var row = 0; row < moduleCount; row += 1) {\n          if (qrcode.isDark(row, col) ) {\n            darkCount += 1;\n          }\n        }\n      }\n\n      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;\n      lostPoint += ratio * 10;\n\n      return lostPoint;\n    };\n\n    return _this;\n  }();\n\n  //---------------------------------------------------------------------\n  // QRMath\n  //---------------------------------------------------------------------\n\n  var QRMath = function() {\n\n    var EXP_TABLE = new Array(256);\n    var LOG_TABLE = new Array(256);\n\n    // initialize tables\n    for (var i = 0; i < 8; i += 1) {\n      EXP_TABLE[i] = 1 << i;\n    }\n    for (var i = 8; i < 256; i += 1) {\n      EXP_TABLE[i] = EXP_TABLE[i - 4]\n        ^ EXP_TABLE[i - 5]\n        ^ EXP_TABLE[i - 6]\n        ^ EXP_TABLE[i - 8];\n    }\n    for (var i = 0; i < 255; i += 1) {\n      LOG_TABLE[EXP_TABLE[i] ] = i;\n    }\n\n    var _this = {};\n\n    _this.glog = function(n) {\n\n      if (n < 1) {\n        throw 'glog(' + n + ')';\n      }\n\n      return LOG_TABLE[n];\n    };\n\n    _this.gexp = function(n) {\n\n      while (n < 0) {\n        n += 255;\n      }\n\n      while (n >= 256) {\n        n -= 255;\n      }\n\n      return EXP_TABLE[n];\n    };\n\n    return _this;\n  }();\n\n  //---------------------------------------------------------------------\n  // qrPolynomial\n  //---------------------------------------------------------------------\n\n  function qrPolynomial(num, shift) {\n\n    if (typeof num.length == 'undefined') {\n      throw num.length + '/' + shift;\n    }\n\n    var _num = function() {\n      var offset = 0;\n      while (offset < num.length && num[offset] == 0) {\n        offset += 1;\n      }\n      var _num = new Array(num.length - offset + shift);\n      for (var i = 0; i < num.length - offset; i += 1) {\n        _num[i] = num[i + offset];\n      }\n      return _num;\n    }();\n\n    var _this = {};\n\n    _this.getAt = function(index) {\n      return _num[index];\n    };\n\n    _this.getLength = function() {\n      return _num.length;\n    };\n\n    _this.multiply = function(e) {\n\n      var num = new Array(_this.getLength() + e.getLength() - 1);\n\n      for (var i = 0; i < _this.getLength(); i += 1) {\n        for (var j = 0; j < e.getLength(); j += 1) {\n          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );\n        }\n      }\n\n      return qrPolynomial(num, 0);\n    };\n\n    _this.mod = function(e) {\n\n      if (_this.getLength() - e.getLength() < 0) {\n        return _this;\n      }\n\n      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );\n\n      var num = new Array(_this.getLength() );\n      for (var i = 0; i < _this.getLength(); i += 1) {\n        num[i] = _this.getAt(i);\n      }\n\n      for (var i = 0; i < e.getLength(); i += 1) {\n        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);\n      }\n\n      // recursive call\n      return qrPolynomial(num, 0).mod(e);\n    };\n\n    return _this;\n  };\n\n  //---------------------------------------------------------------------\n  // QRRSBlock\n  //---------------------------------------------------------------------\n\n  var QRRSBlock = function() {\n\n    var RS_BLOCK_TABLE = [\n\n      // L\n      // M\n      // Q\n      // H\n\n      // 1\n      [1, 26, 19],\n      [1, 26, 16],\n      [1, 26, 13],\n      [1, 26, 9],\n\n      // 2\n      [1, 44, 34],\n      [1, 44, 28],\n      [1, 44, 22],\n      [1, 44, 16],\n\n      // 3\n      [1, 70, 55],\n      [1, 70, 44],\n      [2, 35, 17],\n      [2, 35, 13],\n\n      // 4\n      [1, 100, 80],\n      [2, 50, 32],\n      [2, 50, 24],\n      [4, 25, 9],\n\n      // 5\n      [1, 134, 108],\n      [2, 67, 43],\n      [2, 33, 15, 2, 34, 16],\n      [2, 33, 11, 2, 34, 12],\n\n      // 6\n      [2, 86, 68],\n      [4, 43, 27],\n      [4, 43, 19],\n      [4, 43, 15],\n\n      // 7\n      [2, 98, 78],\n      [4, 49, 31],\n      [2, 32, 14, 4, 33, 15],\n      [4, 39, 13, 1, 40, 14],\n\n      // 8\n      [2, 121, 97],\n      [2, 60, 38, 2, 61, 39],\n      [4, 40, 18, 2, 41, 19],\n      [4, 40, 14, 2, 41, 15],\n\n      // 9\n      [2, 146, 116],\n      [3, 58, 36, 2, 59, 37],\n      [4, 36, 16, 4, 37, 17],\n      [4, 36, 12, 4, 37, 13],\n\n      // 10\n      [2, 86, 68, 2, 87, 69],\n      [4, 69, 43, 1, 70, 44],\n      [6, 43, 19, 2, 44, 20],\n      [6, 43, 15, 2, 44, 16],\n\n      // 11\n      [4, 101, 81],\n      [1, 80, 50, 4, 81, 51],\n      [4, 50, 22, 4, 51, 23],\n      [3, 36, 12, 8, 37, 13],\n\n      // 12\n      [2, 116, 92, 2, 117, 93],\n      [6, 58, 36, 2, 59, 37],\n      [4, 46, 20, 6, 47, 21],\n      [7, 42, 14, 4, 43, 15],\n\n      // 13\n      [4, 133, 107],\n      [8, 59, 37, 1, 60, 38],\n      [8, 44, 20, 4, 45, 21],\n      [12, 33, 11, 4, 34, 12],\n\n      // 14\n      [3, 145, 115, 1, 146, 116],\n      [4, 64, 40, 5, 65, 41],\n      [11, 36, 16, 5, 37, 17],\n      [11, 36, 12, 5, 37, 13],\n\n      // 15\n      [5, 109, 87, 1, 110, 88],\n      [5, 65, 41, 5, 66, 42],\n      [5, 54, 24, 7, 55, 25],\n      [11, 36, 12, 7, 37, 13],\n\n      // 16\n      [5, 122, 98, 1, 123, 99],\n      [7, 73, 45, 3, 74, 46],\n      [15, 43, 19, 2, 44, 20],\n      [3, 45, 15, 13, 46, 16],\n\n      // 17\n      [1, 135, 107, 5, 136, 108],\n      [10, 74, 46, 1, 75, 47],\n      [1, 50, 22, 15, 51, 23],\n      [2, 42, 14, 17, 43, 15],\n\n      // 18\n      [5, 150, 120, 1, 151, 121],\n      [9, 69, 43, 4, 70, 44],\n      [17, 50, 22, 1, 51, 23],\n      [2, 42, 14, 19, 43, 15],\n\n      // 19\n      [3, 141, 113, 4, 142, 114],\n      [3, 70, 44, 11, 71, 45],\n      [17, 47, 21, 4, 48, 22],\n      [9, 39, 13, 16, 40, 14],\n\n      // 20\n      [3, 135, 107, 5, 136, 108],\n      [3, 67, 41, 13, 68, 42],\n      [15, 54, 24, 5, 55, 25],\n      [15, 43, 15, 10, 44, 16],\n\n      // 21\n      [4, 144, 116, 4, 145, 117],\n      [17, 68, 42],\n      [17, 50, 22, 6, 51, 23],\n      [19, 46, 16, 6, 47, 17],\n\n      // 22\n      [2, 139, 111, 7, 140, 112],\n      [17, 74, 46],\n      [7, 54, 24, 16, 55, 25],\n      [34, 37, 13],\n\n      // 23\n      [4, 151, 121, 5, 152, 122],\n      [4, 75, 47, 14, 76, 48],\n      [11, 54, 24, 14, 55, 25],\n      [16, 45, 15, 14, 46, 16],\n\n      // 24\n      [6, 147, 117, 4, 148, 118],\n      [6, 73, 45, 14, 74, 46],\n      [11, 54, 24, 16, 55, 25],\n      [30, 46, 16, 2, 47, 17],\n\n      // 25\n      [8, 132, 106, 4, 133, 107],\n      [8, 75, 47, 13, 76, 48],\n      [7, 54, 24, 22, 55, 25],\n      [22, 45, 15, 13, 46, 16],\n\n      // 26\n      [10, 142, 114, 2, 143, 115],\n      [19, 74, 46, 4, 75, 47],\n      [28, 50, 22, 6, 51, 23],\n      [33, 46, 16, 4, 47, 17],\n\n      // 27\n      [8, 152, 122, 4, 153, 123],\n      [22, 73, 45, 3, 74, 46],\n      [8, 53, 23, 26, 54, 24],\n      [12, 45, 15, 28, 46, 16],\n\n      // 28\n      [3, 147, 117, 10, 148, 118],\n      [3, 73, 45, 23, 74, 46],\n      [4, 54, 24, 31, 55, 25],\n      [11, 45, 15, 31, 46, 16],\n\n      // 29\n      [7, 146, 116, 7, 147, 117],\n      [21, 73, 45, 7, 74, 46],\n      [1, 53, 23, 37, 54, 24],\n      [19, 45, 15, 26, 46, 16],\n\n      // 30\n      [5, 145, 115, 10, 146, 116],\n      [19, 75, 47, 10, 76, 48],\n      [15, 54, 24, 25, 55, 25],\n      [23, 45, 15, 25, 46, 16],\n\n      // 31\n      [13, 145, 115, 3, 146, 116],\n      [2, 74, 46, 29, 75, 47],\n      [42, 54, 24, 1, 55, 25],\n      [23, 45, 15, 28, 46, 16],\n\n      // 32\n      [17, 145, 115],\n      [10, 74, 46, 23, 75, 47],\n      [10, 54, 24, 35, 55, 25],\n      [19, 45, 15, 35, 46, 16],\n\n      // 33\n      [17, 145, 115, 1, 146, 116],\n      [14, 74, 46, 21, 75, 47],\n      [29, 54, 24, 19, 55, 25],\n      [11, 45, 15, 46, 46, 16],\n\n      // 34\n      [13, 145, 115, 6, 146, 116],\n      [14, 74, 46, 23, 75, 47],\n      [44, 54, 24, 7, 55, 25],\n      [59, 46, 16, 1, 47, 17],\n\n      // 35\n      [12, 151, 121, 7, 152, 122],\n      [12, 75, 47, 26, 76, 48],\n      [39, 54, 24, 14, 55, 25],\n      [22, 45, 15, 41, 46, 16],\n\n      // 36\n      [6, 151, 121, 14, 152, 122],\n      [6, 75, 47, 34, 76, 48],\n      [46, 54, 24, 10, 55, 25],\n      [2, 45, 15, 64, 46, 16],\n\n      // 37\n      [17, 152, 122, 4, 153, 123],\n      [29, 74, 46, 14, 75, 47],\n      [49, 54, 24, 10, 55, 25],\n      [24, 45, 15, 46, 46, 16],\n\n      // 38\n      [4, 152, 122, 18, 153, 123],\n      [13, 74, 46, 32, 75, 47],\n      [48, 54, 24, 14, 55, 25],\n      [42, 45, 15, 32, 46, 16],\n\n      // 39\n      [20, 147, 117, 4, 148, 118],\n      [40, 75, 47, 7, 76, 48],\n      [43, 54, 24, 22, 55, 25],\n      [10, 45, 15, 67, 46, 16],\n\n      // 40\n      [19, 148, 118, 6, 149, 119],\n      [18, 75, 47, 31, 76, 48],\n      [34, 54, 24, 34, 55, 25],\n      [20, 45, 15, 61, 46, 16]\n    ];\n\n    var qrRSBlock = function(totalCount, dataCount) {\n      var _this = {};\n      _this.totalCount = totalCount;\n      _this.dataCount = dataCount;\n      return _this;\n    };\n\n    var _this = {};\n\n    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {\n\n      switch(errorCorrectionLevel) {\n      case QRErrorCorrectionLevel.L :\n        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];\n      case QRErrorCorrectionLevel.M :\n        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];\n      case QRErrorCorrectionLevel.Q :\n        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];\n      case QRErrorCorrectionLevel.H :\n        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];\n      default :\n        return undefined;\n      }\n    };\n\n    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {\n\n      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);\n\n      if (typeof rsBlock == 'undefined') {\n        throw 'bad rs block @ typeNumber:' + typeNumber +\n            '/errorCorrectionLevel:' + errorCorrectionLevel;\n      }\n\n      var length = rsBlock.length / 3;\n\n      var list = [];\n\n      for (var i = 0; i < length; i += 1) {\n\n        var count = rsBlock[i * 3 + 0];\n        var totalCount = rsBlock[i * 3 + 1];\n        var dataCount = rsBlock[i * 3 + 2];\n\n        for (var j = 0; j < count; j += 1) {\n          list.push(qrRSBlock(totalCount, dataCount) );\n        }\n      }\n\n      return list;\n    };\n\n    return _this;\n  }();\n\n  //---------------------------------------------------------------------\n  // qrBitBuffer\n  //---------------------------------------------------------------------\n\n  var qrBitBuffer = function() {\n\n    var _buffer = [];\n    var _length = 0;\n\n    var _this = {};\n\n    _this.getBuffer = function() {\n      return _buffer;\n    };\n\n    _this.getAt = function(index) {\n      var bufIndex = Math.floor(index / 8);\n      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;\n    };\n\n    _this.put = function(num, length) {\n      for (var i = 0; i < length; i += 1) {\n        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);\n      }\n    };\n\n    _this.getLengthInBits = function() {\n      return _length;\n    };\n\n    _this.putBit = function(bit) {\n\n      var bufIndex = Math.floor(_length / 8);\n      if (_buffer.length <= bufIndex) {\n        _buffer.push(0);\n      }\n\n      if (bit) {\n        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );\n      }\n\n      _length += 1;\n    };\n\n    return _this;\n  };\n\n  //---------------------------------------------------------------------\n  // qrNumber\n  //---------------------------------------------------------------------\n\n  var qrNumber = function(data) {\n\n    var _mode = QRMode.MODE_NUMBER;\n    var _data = data;\n\n    var _this = {};\n\n    _this.getMode = function() {\n      return _mode;\n    };\n\n    _this.getLength = function(buffer) {\n      return _data.length;\n    };\n\n    _this.write = function(buffer) {\n\n      var data = _data;\n\n      var i = 0;\n\n      while (i + 2 < data.length) {\n        buffer.put(strToNum(data.substring(i, i + 3) ), 10);\n        i += 3;\n      }\n\n      if (i < data.length) {\n        if (data.length - i == 1) {\n          buffer.put(strToNum(data.substring(i, i + 1) ), 4);\n        } else if (data.length - i == 2) {\n          buffer.put(strToNum(data.substring(i, i + 2) ), 7);\n        }\n      }\n    };\n\n    var strToNum = function(s) {\n      var num = 0;\n      for (var i = 0; i < s.length; i += 1) {\n        num = num * 10 + chatToNum(s.charAt(i) );\n      }\n      return num;\n    };\n\n    var chatToNum = function(c) {\n      if ('0' <= c && c <= '9') {\n        return c.charCodeAt(0) - '0'.charCodeAt(0);\n      }\n      throw 'illegal char :' + c;\n    };\n\n    return _this;\n  };\n\n  //---------------------------------------------------------------------\n  // qrAlphaNum\n  //---------------------------------------------------------------------\n\n  var qrAlphaNum = function(data) {\n\n    var _mode = QRMode.MODE_ALPHA_NUM;\n    var _data = data;\n\n    var _this = {};\n\n    _this.getMode = function() {\n      return _mode;\n    };\n\n    _this.getLength = function(buffer) {\n      return _data.length;\n    };\n\n    _this.write = function(buffer) {\n\n      var s = _data;\n\n      var i = 0;\n\n      while (i + 1 < s.length) {\n        buffer.put(\n          getCode(s.charAt(i) ) * 45 +\n          getCode(s.charAt(i + 1) ), 11);\n        i += 2;\n      }\n\n      if (i < s.length) {\n        buffer.put(getCode(s.charAt(i) ), 6);\n      }\n    };\n\n    var getCode = function(c) {\n\n      if ('0' <= c && c <= '9') {\n        return c.charCodeAt(0) - '0'.charCodeAt(0);\n      } else if ('A' <= c && c <= 'Z') {\n        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;\n      } else {\n        switch (c) {\n        case ' ' : return 36;\n        case '$' : return 37;\n        case '%' : return 38;\n        case '*' : return 39;\n        case '+' : return 40;\n        case '-' : return 41;\n        case '.' : return 42;\n        case '/' : return 43;\n        case ':' : return 44;\n        default :\n          throw 'illegal char :' + c;\n        }\n      }\n    };\n\n    return _this;\n  };\n\n  //---------------------------------------------------------------------\n  // qr8BitByte\n  //---------------------------------------------------------------------\n\n  var qr8BitByte = function(data) {\n\n    var _mode = QRMode.MODE_8BIT_BYTE;\n    var _data = data;\n    var _bytes = qrcode.stringToBytes(data);\n\n    var _this = {};\n\n    _this.getMode = function() {\n      return _mode;\n    };\n\n    _this.getLength = function(buffer) {\n      return _bytes.length;\n    };\n\n    _this.write = function(buffer) {\n      for (var i = 0; i < _bytes.length; i += 1) {\n        buffer.put(_bytes[i], 8);\n      }\n    };\n\n    return _this;\n  };\n\n  //---------------------------------------------------------------------\n  // qrKanji\n  //---------------------------------------------------------------------\n\n  var qrKanji = function(data) {\n\n    var _mode = QRMode.MODE_KANJI;\n    var _data = data;\n\n    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];\n    if (!stringToBytes) {\n      throw 'sjis not supported.';\n    }\n    !function(c, code) {\n      // self test for sjis support.\n      var test = stringToBytes(c);\n      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {\n        throw 'sjis not supported.';\n      }\n    }('\\u53cb', 0x9746);\n\n    var _bytes = stringToBytes(data);\n\n    var _this = {};\n\n    _this.getMode = function() {\n      return _mode;\n    };\n\n    _this.getLength = function(buffer) {\n      return ~~(_bytes.length / 2);\n    };\n\n    _this.write = function(buffer) {\n\n      var data = _bytes;\n\n      var i = 0;\n\n      while (i + 1 < data.length) {\n\n        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);\n\n        if (0x8140 <= c && c <= 0x9FFC) {\n          c -= 0x8140;\n        } else if (0xE040 <= c && c <= 0xEBBF) {\n          c -= 0xC140;\n        } else {\n          throw 'illegal char at ' + (i + 1) + '/' + c;\n        }\n\n        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);\n\n        buffer.put(c, 13);\n\n        i += 2;\n      }\n\n      if (i < data.length) {\n        throw 'illegal char at ' + (i + 1);\n      }\n    };\n\n    return _this;\n  };\n\n  //=====================================================================\n  // GIF Support etc.\n  //\n\n  //---------------------------------------------------------------------\n  // byteArrayOutputStream\n  //---------------------------------------------------------------------\n\n  var byteArrayOutputStream = function() {\n\n    var _bytes = [];\n\n    var _this = {};\n\n    _this.writeByte = function(b) {\n      _bytes.push(b & 0xff);\n    };\n\n    _this.writeShort = function(i) {\n      _this.writeByte(i);\n      _this.writeByte(i >>> 8);\n    };\n\n    _this.writeBytes = function(b, off, len) {\n      off = off || 0;\n      len = len || b.length;\n      for (var i = 0; i < len; i += 1) {\n        _this.writeByte(b[i + off]);\n      }\n    };\n\n    _this.writeString = function(s) {\n      for (var i = 0; i < s.length; i += 1) {\n        _this.writeByte(s.charCodeAt(i) );\n      }\n    };\n\n    _this.toByteArray = function() {\n      return _bytes;\n    };\n\n    _this.toString = function() {\n      var s = '';\n      s += '[';\n      for (var i = 0; i < _bytes.length; i += 1) {\n        if (i > 0) {\n          s += ',';\n        }\n        s += _bytes[i];\n      }\n      s += ']';\n      return s;\n    };\n\n    return _this;\n  };\n\n  //---------------------------------------------------------------------\n  // base64EncodeOutputStream\n  //---------------------------------------------------------------------\n\n  var base64EncodeOutputStream = function() {\n\n    var _buffer = 0;\n    var _buflen = 0;\n    var _length = 0;\n    var _base64 = '';\n\n    var _this = {};\n\n    var writeEncoded = function(b) {\n      _base64 += String.fromCharCode(encode(b & 0x3f) );\n    };\n\n    var encode = function(n) {\n      if (n < 0) {\n        // error.\n      } else if (n < 26) {\n        return 0x41 + n;\n      } else if (n < 52) {\n        return 0x61 + (n - 26);\n      } else if (n < 62) {\n        return 0x30 + (n - 52);\n      } else if (n == 62) {\n        return 0x2b;\n      } else if (n == 63) {\n        return 0x2f;\n      }\n      throw 'n:' + n;\n    };\n\n    _this.writeByte = function(n) {\n\n      _buffer = (_buffer << 8) | (n & 0xff);\n      _buflen += 8;\n      _length += 1;\n\n      while (_buflen >= 6) {\n        writeEncoded(_buffer >>> (_buflen - 6) );\n        _buflen -= 6;\n      }\n    };\n\n    _this.flush = function() {\n\n      if (_buflen > 0) {\n        writeEncoded(_buffer << (6 - _buflen) );\n        _buffer = 0;\n        _buflen = 0;\n      }\n\n      if (_length % 3 != 0) {\n        // padding\n        var padlen = 3 - _length % 3;\n        for (var i = 0; i < padlen; i += 1) {\n          _base64 += '=';\n        }\n      }\n    };\n\n    _this.toString = function() {\n      return _base64;\n    };\n\n    return _this;\n  };\n\n  //---------------------------------------------------------------------\n  // base64DecodeInputStream\n  //---------------------------------------------------------------------\n\n  var base64DecodeInputStream = function(str) {\n\n    var _str = str;\n    var _pos = 0;\n    var _buffer = 0;\n    var _buflen = 0;\n\n    var _this = {};\n\n    _this.read = function() {\n\n      while (_buflen < 8) {\n\n        if (_pos >= _str.length) {\n          if (_buflen == 0) {\n            return -1;\n          }\n          throw 'unexpected end of file./' + _buflen;\n        }\n\n        var c = _str.charAt(_pos);\n        _pos += 1;\n\n        if (c == '=') {\n          _buflen = 0;\n          return -1;\n        } else if (c.match(/^\\s$/) ) {\n          // ignore if whitespace.\n          continue;\n        }\n\n        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );\n        _buflen += 6;\n      }\n\n      var n = (_buffer >>> (_buflen - 8) ) & 0xff;\n      _buflen -= 8;\n      return n;\n    };\n\n    var decode = function(c) {\n      if (0x41 <= c && c <= 0x5a) {\n        return c - 0x41;\n      } else if (0x61 <= c && c <= 0x7a) {\n        return c - 0x61 + 26;\n      } else if (0x30 <= c && c <= 0x39) {\n        return c - 0x30 + 52;\n      } else if (c == 0x2b) {\n        return 62;\n      } else if (c == 0x2f) {\n        return 63;\n      } else {\n        throw 'c:' + c;\n      }\n    };\n\n    return _this;\n  };\n\n  //---------------------------------------------------------------------\n  // gifImage (B/W)\n  //---------------------------------------------------------------------\n\n  var gifImage = function(width, height) {\n\n    var _width = width;\n    var _height = height;\n    var _data = new Array(width * height);\n\n    var _this = {};\n\n    _this.setPixel = function(x, y, pixel) {\n      _data[y * _width + x] = pixel;\n    };\n\n    _this.write = function(out) {\n\n      //---------------------------------\n      // GIF Signature\n\n      out.writeString('GIF87a');\n\n      //---------------------------------\n      // Screen Descriptor\n\n      out.writeShort(_width);\n      out.writeShort(_height);\n\n      out.writeByte(0x80); // 2bit\n      out.writeByte(0);\n      out.writeByte(0);\n\n      //---------------------------------\n      // Global Color Map\n\n      // black\n      out.writeByte(0x00);\n      out.writeByte(0x00);\n      out.writeByte(0x00);\n\n      // white\n      out.writeByte(0xff);\n      out.writeByte(0xff);\n      out.writeByte(0xff);\n\n      //---------------------------------\n      // Image Descriptor\n\n      out.writeString(',');\n      out.writeShort(0);\n      out.writeShort(0);\n      out.writeShort(_width);\n      out.writeShort(_height);\n      out.writeByte(0);\n\n      //---------------------------------\n      // Local Color Map\n\n      //---------------------------------\n      // Raster Data\n\n      var lzwMinCodeSize = 2;\n      var raster = getLZWRaster(lzwMinCodeSize);\n\n      out.writeByte(lzwMinCodeSize);\n\n      var offset = 0;\n\n      while (raster.length - offset > 255) {\n        out.writeByte(255);\n        out.writeBytes(raster, offset, 255);\n        offset += 255;\n      }\n\n      out.writeByte(raster.length - offset);\n      out.writeBytes(raster, offset, raster.length - offset);\n      out.writeByte(0x00);\n\n      //---------------------------------\n      // GIF Terminator\n      out.writeString(';');\n    };\n\n    var bitOutputStream = function(out) {\n\n      var _out = out;\n      var _bitLength = 0;\n      var _bitBuffer = 0;\n\n      var _this = {};\n\n      _this.write = function(data, length) {\n\n        if ( (data >>> length) != 0) {\n          throw 'length over';\n        }\n\n        while (_bitLength + length >= 8) {\n          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );\n          length -= (8 - _bitLength);\n          data >>>= (8 - _bitLength);\n          _bitBuffer = 0;\n          _bitLength = 0;\n        }\n\n        _bitBuffer = (data << _bitLength) | _bitBuffer;\n        _bitLength = _bitLength + length;\n      };\n\n      _this.flush = function() {\n        if (_bitLength > 0) {\n          _out.writeByte(_bitBuffer);\n        }\n      };\n\n      return _this;\n    };\n\n    var getLZWRaster = function(lzwMinCodeSize) {\n\n      var clearCode = 1 << lzwMinCodeSize;\n      var endCode = (1 << lzwMinCodeSize) + 1;\n      var bitLength = lzwMinCodeSize + 1;\n\n      // Setup LZWTable\n      var table = lzwTable();\n\n      for (var i = 0; i < clearCode; i += 1) {\n        table.add(String.fromCharCode(i) );\n      }\n      table.add(String.fromCharCode(clearCode) );\n      table.add(String.fromCharCode(endCode) );\n\n      var byteOut = byteArrayOutputStream();\n      var bitOut = bitOutputStream(byteOut);\n\n      // clear code\n      bitOut.write(clearCode, bitLength);\n\n      var dataIndex = 0;\n\n      var s = String.fromCharCode(_data[dataIndex]);\n      dataIndex += 1;\n\n      while (dataIndex < _data.length) {\n\n        var c = String.fromCharCode(_data[dataIndex]);\n        dataIndex += 1;\n\n        if (table.contains(s + c) ) {\n\n          s = s + c;\n\n        } else {\n\n          bitOut.write(table.indexOf(s), bitLength);\n\n          if (table.size() < 0xfff) {\n\n            if (table.size() == (1 << bitLength) ) {\n              bitLength += 1;\n            }\n\n            table.add(s + c);\n          }\n\n          s = c;\n        }\n      }\n\n      bitOut.write(table.indexOf(s), bitLength);\n\n      // end code\n      bitOut.write(endCode, bitLength);\n\n      bitOut.flush();\n\n      return byteOut.toByteArray();\n    };\n\n    var lzwTable = function() {\n\n      var _map = {};\n      var _size = 0;\n\n      var _this = {};\n\n      _this.add = function(key) {\n        if (_this.contains(key) ) {\n          throw 'dup key:' + key;\n        }\n        _map[key] = _size;\n        _size += 1;\n      };\n\n      _this.size = function() {\n        return _size;\n      };\n\n      _this.indexOf = function(key) {\n        return _map[key];\n      };\n\n      _this.contains = function(key) {\n        return typeof _map[key] != 'undefined';\n      };\n\n      return _this;\n    };\n\n    return _this;\n  };\n\n  var createDataURL = function(width, height, getPixel) {\n    var gif = gifImage(width, height);\n    for (var y = 0; y < height; y += 1) {\n      for (var x = 0; x < width; x += 1) {\n        gif.setPixel(x, y, getPixel(x, y) );\n      }\n    }\n\n    var b = byteArrayOutputStream();\n    gif.write(b);\n\n    var base64 = base64EncodeOutputStream();\n    var bytes = b.toByteArray();\n    for (var i = 0; i < bytes.length; i += 1) {\n      base64.writeByte(bytes[i]);\n    }\n    base64.flush();\n\n    return 'data:image/gif;base64,' + base64;\n  };\n\n  //---------------------------------------------------------------------\n  // returns qrcode function.\n\n  return qrcode;\n}();\n\n// multibyte support\n!function() {\n\n  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {\n    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array\n    function toUTF8Array(str) {\n      var utf8 = [];\n      for (var i=0; i < str.length; i++) {\n        var charcode = str.charCodeAt(i);\n        if (charcode < 0x80) utf8.push(charcode);\n        else if (charcode < 0x800) {\n          utf8.push(0xc0 | (charcode >> 6),\n              0x80 | (charcode & 0x3f));\n        }\n        else if (charcode < 0xd800 || charcode >= 0xe000) {\n          utf8.push(0xe0 | (charcode >> 12),\n              0x80 | ((charcode>>6) & 0x3f),\n              0x80 | (charcode & 0x3f));\n        }\n        // surrogate pair\n        else {\n          i++;\n          // UTF-16 encodes 0x10000-0x10FFFF by\n          // subtracting 0x10000 and splitting the\n          // 20 bits of 0x0-0xFFFFF into two halves\n          charcode = 0x10000 + (((charcode & 0x3ff)<<10)\n            | (str.charCodeAt(i) & 0x3ff));\n          utf8.push(0xf0 | (charcode >>18),\n              0x80 | ((charcode>>12) & 0x3f),\n              0x80 | ((charcode>>6) & 0x3f),\n              0x80 | (charcode & 0x3f));\n        }\n      }\n      return utf8;\n    }\n    return toUTF8Array(s);\n  };\n\n}();\n\n(function (factory) {\n  if (typeof define === 'function' && define.amd) {\n      define([], factory);\n  } else if (typeof exports === 'object') {\n      module.exports = factory();\n  }\n}(function () {\n    return qrcode;\n}));\n",
 "rahmen": "<!DOCTYPE html><html lang=\"de\"><head><meta charset=\"utf-8\"><base target=\"_blank\"><style>\n*{box-sizing:border-box}body{font:15px/1.5 system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;color:#111;margin:0;padding:20px}\nh3{font-size:16px;margin:26px 0 8px}h3:first-child{margin-top:0}p{margin:0 0 12px}.leise{color:#5f5f5f}\nbutton{font:inherit;font-weight:600;height:42px;padding:0 18px;border-radius:10px;border:1px solid #111;background:#111;color:#fff;cursor:pointer}\nbutton.hell{background:#fff;color:#111}button:disabled{opacity:.45;cursor:default}button:focus-visible,input:focus-visible,textarea:focus-visible,a:focus-visible{outline:2px solid #111;outline-offset:2px}\ntextarea,input[type=text]{width:100%;font:inherit;padding:10px;border:1px solid #767676;border-radius:10px}\nlabel{display:flex;gap:10px;align-items:center;padding:5px 0}input[type=checkbox]{width:18px;height:18px;accent-color:#111}\n.kasten{border:1px solid #ddd;border-radius:12px;padding:16px;margin:0 0 12px}.zeile{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.rechts{margin-left:auto}\npre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:0}.fehler{color:#b3261e;font-weight:600}.fehler:empty{display:none}code{font:13px/1.5 ui-monospace,monospace}\n</style></head><body><script>__QR__</script><script>\nvar D = __DATEN__;\nfunction $(id) { return document.getElementById(id); }\nfunction el(tag, attr, kinder) {\n  var e = document.createElement(tag);\n  Object.keys(attr || {}).forEach(function (k) { if (k === 'klick') e.addEventListener('click', attr[k]); else if (attr[k] !== undefined && attr[k] !== false) e.setAttribute(k, attr[k]); });\n  [].concat(kinder || []).forEach(function (k) { if (k) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });\n  return e;\n}\nfunction aufruf(aktion, daten, fertig) {\n  var knoepfe = Array.prototype.filter.call(document.querySelectorAll('button'), function (b) { return !b.disabled; });\n  knoepfe.forEach(function (b) { b.disabled = true; });\n  $('fehler').textContent = '';\n  function frei() { knoepfe.forEach(function (b) { b.disabled = false; }); }\n  google.script.run.withSuccessHandler(function (a) { frei(); if (a.ok) fertig(a); else $('fehler').textContent = a.meldung; })\n    .withFailureHandler(function () { frei(); $('fehler').textContent = 'Keine Verbindung. Bitte versuche es noch einmal.'; })\n    .fensterAufruf(D.schluessel, aktion, daten);\n}\nfunction laden(name, inhalt, typ) {\n  var a = el('a', { href: URL.createObjectURL(new Blob([inhalt], { type: typ })), download: name, target: '_self' });\n  document.body.appendChild(a); a.click(); a.remove();\n}\nfunction kopieren(id) { $(id).select(); document.execCommand('copy'); }\n</script>\n__INHALT__\n</body></html>\n",
 "ablehnen": "<div id=\"eingabe\"><p>Anmeldung von <strong id=\"name\"></strong></p><h3>Gründe</h3><div id=\"gruende\"></div>\n<div id=\"mehr\" hidden><h3>Grund für „Sonstiges“</h3><textarea id=\"freitext\" rows=\"3\" maxlength=\"1000\" aria-label=\"Freitext\"></textarea>\n<h3>Was soll der Spieler korrigieren?</h3><p class=\"leise\">Ohne Auswahl enthält die Mail für „Sonstiges“ keinen Korrektur-Link.</p><div id=\"felder\"></div></div>\n<p></p><button id=\"weiter\">Mail ansehen</button></div>\n<div id=\"vorschau\" hidden><h3 id=\"betreff\"></h3><div class=\"kasten\"><pre id=\"text\"></pre></div>\n<div class=\"zeile\"><button class=\"hell\" id=\"zurueck\">Zurück</button><button id=\"senden\">Ablehnen und Mail senden</button></div></div>\n<p id=\"fehler\" class=\"fehler\" role=\"alert\"></p>\n<script>\n$('name').textContent = D.name;\nfunction liste(ziel, werte) { werte.forEach(function (w) { $(ziel).appendChild(el('label', {}, [el('input', { type: 'checkbox', value: w.key }), w.label])); }); }\nliste('gruende', D.gruende); liste('felder', D.felder);\nfunction gewaehlt(id) { return Array.prototype.map.call($(id).querySelectorAll(':checked'), function (x) { return x.value; }); }\n$('gruende').addEventListener('change', function () { $('mehr').hidden = gewaehlt('gruende').indexOf('sonstiges') < 0; });\nfunction daten() { return { id: D.id, gruende: gewaehlt('gruende'), freitext: $('freitext').value, felder: gewaehlt('felder') }; }\n$('weiter').onclick = function () { aufruf('vorschau', daten(), function (a) { $('betreff').textContent = a.daten.betreff; $('text').textContent = a.daten.text; $('eingabe').hidden = true; $('vorschau').hidden = false; }); };\n$('zurueck').onclick = function () { $('eingabe').hidden = false; $('vorschau').hidden = true; };\n$('senden').onclick = function () { aufruf('ablehnen', daten(), function () { google.script.host.close(); }); };\n</script>\n",
 "export": "<div class=\"kasten\"><div class=\"zeile\"><span><strong id=\"bereit\"></strong> bereit zum Export</span><button class=\"rechts\" id=\"neu\">CSV-Datei erstellen</button></div></div>\n<div class=\"kasten\" id=\"anleitung\" hidden><strong>So geht es weiter</strong><ol><li>Playtomic Manager öffnen</li><li>Customers &gt; Imports &gt; Import new customers</li><li>Die heruntergeladene Datei hochladen</li><li>Hier auf „In Playtomic eingetragen“ klicken</li></ol>\n<p class=\"leise\">Fehlerhafte Zeilen vorher in der Tabelle auswählen und ablehnen oder einen Schritt zurücksetzen.</p></div>\n<p id=\"fehler\" class=\"fehler\" role=\"alert\"></p><p id=\"info\" role=\"status\"></p><div id=\"liste\"></div>\n<script>\nfunction csv(a) { laden(a.csv.name, a.csv.inhalt, 'text/csv;charset=utf-8'); $('anleitung').hidden = false; }\nfunction zeigen(d) {\n  $('bereit').textContent = d.bereit; $('neu').disabled = !d.bereit;\n  $('anleitung').hidden = !d.exporte.some(function (x) { return x.offen; });\n  $('liste').replaceChildren.apply($('liste'), d.exporte.length ? d.exporte.map(function (x) {\n    var fertig = el('button', { klick: function () {\n      if (fertig.dataset.sicher) return aufruf('exportFertig', { nr: x.nr }, function (a) { zeigen(a.daten); $('info').textContent = a.anzahl + ' Anmeldung(en) eingetragen. Die Mails gehen jetzt raus.'; });\n      fertig.dataset.sicher = '1'; fertig.textContent = 'Sicher? ' + x.offen + ' Mail(s) senden';\n    } }, 'In Playtomic eingetragen');\n    return el('div', { 'class': 'kasten' }, [el('p', {}, [el('strong', {}, 'Export ' + x.nr), ' vom ' + x.datum + ' · ' + x.vorhanden + ' Anmeldung(en)' + (x.offen ? '' : ' · bestätigt')]), el('p', { 'class': 'leise' }, x.bearbeiter),\n      el('div', { 'class': 'zeile' }, [el('button', { 'class': 'hell', klick: function () { aufruf('exportCsv', { nr: x.nr }, csv); } }, 'Erneut herunterladen'), x.offen ? fertig : null])]);\n  }) : [el('p', { 'class': 'leise' }, 'Noch keine Exporte vorhanden.')]);\n}\n$('neu').onclick = function () { aufruf('exportNeu', {}, function (a) { zeigen(a.daten); csv(a); }); };\nzeigen(D);\n</script>\n",
 "einbau": "<h3>Ist alles eingerichtet?</h3><div id=\"punkte\" class=\"kasten\"></div><p id=\"status\"></p>\n<div id=\"einbau\" hidden><h3>Code-Schnipsel für die Website</h3><p class=\"leise\">In einen HTML-Block der Website einfügen.</p><textarea id=\"code\" rows=\"4\" readonly aria-label=\"Code-Schnipsel\"></textarea>\n<p></p><button class=\"hell\" onclick=\"kopieren('code')\">Code kopieren</button>\n<h3>Link</h3><input type=\"text\" id=\"link\" readonly aria-label=\"Link\"><p></p><button class=\"hell\" onclick=\"kopieren('link')\">Link kopieren</button>\n<h3>QR-Code</h3><div id=\"qr\" style=\"width:180px\"></div><p></p><div class=\"zeile\"><button class=\"hell\" id=\"png\">PNG laden</button><button class=\"hell\" id=\"svg\">SVG laden</button></div></div>\n<p id=\"fehler\" class=\"fehler\"></p>\n<script>\nD.punkte.forEach(function (p) { $('punkte').appendChild(el('p', { style: 'margin:0 0 6px' }, (p.ok ? '✓ ' : p.warnung ? '⚠ ' : '✕ ') + p.text + (p.ok || p.warnung ? '' : ' fehlt oder ist ungültig'))); });\n$('status').textContent = D.offen ? 'Das Formular ist veröffentlicht.' : 'Das Formular ist noch geschlossen, bis alle Pflichtangaben da sind.';\nif (D.link) {\n  $('einbau').hidden = false; $('code').value = D.code; $('link').value = D.link;\n  var q = qrcode(0, 'M'); q.addData(D.link); q.make();\n  var svg = q.createSvgTag({ cellSize: 8, margin: 32, scalable: true });\n  $('qr').innerHTML = svg;\n  $('svg').onclick = function () { laden('qr-code.svg', svg, 'image/svg+xml'); };\n  $('png').onclick = function () {\n    var n = q.getModuleCount(), g = 20, r = 4, c = el('canvas', { width: (n + 2 * r) * g, height: (n + 2 * r) * g }), x = c.getContext('2d');\n    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';\n    for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + r) * g, (i + r) * g, g, g);\n    c.toBlob(function (b) { laden('qr-code.png', b, 'image/png'); });\n  };\n}\n</script>\n",
 "text": "<p id=\"hinweis\"></p><textarea id=\"inhalt\" readonly rows=\"6\" aria-label=\"Inhalt\"></textarea><p></p><button onclick=\"kopieren('inhalt')\">Kopieren</button><p id=\"fehler\" class=\"fehler\"></p>\n<script>$('hinweis').textContent = D.hinweis; $('inhalt').value = D.text; $('inhalt').rows = Math.min(16, D.text.split('\\n').length + 2);</script>\n"
};
