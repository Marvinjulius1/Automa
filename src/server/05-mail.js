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
