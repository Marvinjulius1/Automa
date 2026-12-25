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
