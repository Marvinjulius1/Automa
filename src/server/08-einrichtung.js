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
