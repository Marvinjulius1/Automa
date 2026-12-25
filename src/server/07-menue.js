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
