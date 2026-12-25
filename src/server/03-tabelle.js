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
