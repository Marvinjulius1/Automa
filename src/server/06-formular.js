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
