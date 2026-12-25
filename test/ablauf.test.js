const test = require('node:test');
const assert = require('node:assert/strict');
const google = require('./fake-google');

const ok = { aktion: 'anmelden', dauer: 9000, bestaetigung: true, werte: { vorname: 'Mara', nachname: 'Beispiel', email: 'Mara@Example.com', mitgliedsId: '0012345', geburtsdatum: '24.03.1990' } };
const mit = (werte, rest) => ({ ...ok, ...rest, werte: { ...ok.werte, ...werte } });
const neu = () => google().einrichten();
const plain = (x) => JSON.parse(JSON.stringify(x));
const tag = 86400000;

test('kompletter Ablauf: anmelden, ablehnen, korrigieren, prüfen, exportieren, eintragen', () => {
  const w = neu();
  w.setze('Testmodus', 'nein');
  assert.deepEqual(w.post(ok), { ok: true });
  let a = w.zeilen()[0];
  assert.equal(a.status, 'Neu'); assert.equal(a.mitgliedsId, '0012345'); assert.equal(a.email, 'mara@example.com');

  w.waehle(a.id); w.g.menuAblehnen();
  const d = { id: a.id, gruende: ['mitgliedsId', 'like'], freitext: '', felder: [] };
  const v = w.fensterRuf('vorschau', d);
  assert.match(v.daten.text, /Falsche Mitglieds-ID[\s\S]*Gefällt mir[\s\S]*persönlicher Link/);
  assert.equal(w.mails.length, 0);
  assert.equal(w.fensterRuf('ablehnen', d).ok, true);
  assert.equal(w.mails.length, 1); assert.equal(w.mails[0].to, 'mara@example.com'); assert.equal(w.mails[0].replyTo, 'info@halle.example');
  assert.doesNotMatch(w.mails[0].body, /\{\{/);
  const token = /\?k=([a-f0-9]{64})/.exec(w.mails[0].body)[1];
  assert.ok(!JSON.stringify(w.zeilen()).includes(token), 'Link darf nicht im Klartext in der Tabelle stehen');

  assert.deepEqual(w.post({ aktion: 'korrekturLesen', token }).felder, ['mitgliedsId', 'bestaetigung']);
  assert.ok(w.post({ aktion: 'korrigieren', token, werte: { mitgliedsId: '' } }).fehler.mitgliedsId);
  assert.deepEqual(w.post({ aktion: 'korrigieren', token, bestaetigung: true, werte: { mitgliedsId: '0099', email: 'boese@example.com' } }), { ok: true });
  a = w.zeilen()[0];
  assert.equal(a.status, 'Korrektur eingereicht'); assert.equal(a.mitgliedsId, '0099');
  assert.equal(a.email, 'mara@example.com', 'nur freigegebene Felder sind änderbar');
  assert.equal(w.post({ aktion: 'korrigieren', token, bestaetigung: true, werte: { mitgliedsId: '1' } }).ok, false, 'Link nur einmal nutzbar');

  w.waehle(a.id); w.g.menuGeprueft();
  assert.equal(w.mails.length, 1, 'keine Mail bei Geprüft');
  w.g.menuExport();
  const x = w.fensterRuf('exportNeu', {});
  assert.equal(x.ok, true);
  const jahr = Number(w.js('datumIso_(new Date())').slice(0, 4)) + 1;
  const [kopf, zeile, rest] = x.csv.inhalt.split('\r\n');
  assert.equal(kopf, 'name,email,phone_number,gender,birthdate,category_name,category_expires,benefit_price_id,next_due_date');
  assert.match(zeile, new RegExp(`^Mara Beispiel,mara@example\\.com,,,1990-03-24,Firmenfitness,${jahr}-\\d\\d-\\d\\d,,$`));
  assert.equal(rest, ''); assert.ok(!x.csv.inhalt.includes('0099'));
  assert.equal(w.fensterRuf('exportCsv', { nr: '1' }).csv.inhalt, x.csv.inhalt);
  assert.equal(w.mails.length, 1, 'keine Mail beim Export');

  assert.equal(w.fensterRuf('exportFertig', { nr: '1' }).anzahl, 1);
  assert.equal(w.fensterRuf('exportFertig', { nr: '1' }).ok, false);
  w.g.postausgangSenden(); w.g.postausgangSenden();
  assert.equal(w.mails.length, 2, 'Freischaltung genau einmal');
  assert.equal(w.zeilen()[0].status, 'In Playtomic eingetragen'); assert.equal(w.zeilen()[0].mail, 'versendet');
  assert.deepEqual(plain(w.zeilen('PROTOKOLL').map((p) => p.nach)), ['Neu', 'Abgelehnt', 'Korrektur eingereicht', 'Geprüft', 'Exportiert', 'In Playtomic eingetragen']);
  assert.equal(w.logs.length, 0);
});

test('Besucher können keine internen Funktionen ausführen', () => {
  const w = neu(); w.g.menuTestdaten();
  const alle = w.js('Object.getOwnPropertyNames(globalThis)').filter((n) => typeof w.g[n] === 'function' && /^[a-z]/.test(n) && !n.endsWith('_'))
    .filter((n) => w.js(`${n}.toString()`).indexOf('[native code]') < 0);
  assert.deepEqual([...alle].filter((n) => !/^menu/.test(n)).sort(), ['aufraeumen', 'doGet', 'doPost', 'fensterAufruf', 'onOpen', 'postausgangSenden']);
  const vorher = JSON.stringify(w.zeilen());
  w.imWeb = true;
  for (const n of [...alle].filter((n) => /^menu|^onOpen/.test(n))) assert.throws(() => w.g[n](), /getUi/, n);
  for (const s of [undefined, '', 'x', 'a'.repeat(64), {}, ['a']]) assert.equal(w.g.fensterAufruf(s, 'exportCsv', { nr: '1' }).ok, false);
  assert.equal(w.g.postausgangSenden(), undefined); assert.equal(w.g.aufraeumen(), undefined);
  assert.equal(JSON.stringify(w.zeilen()), vorher);
  const seite = w.g.doGet({ parameter: {} }).html + w.g.doGet({ parameter: { teil: 'js' } }).inhalt;
  for (const geheim of ['mara.beispiel', '0012345', 'halle@example.com']) assert.ok(!seite.includes(geheim), geheim);
});

test('ohne Datenschutzangaben bleibt das Formular geschlossen', () => {
  const w = neu();
  w.setze('Link zur Datenschutzerklärung', '');
  assert.equal(w.post(ok).ok, false); assert.equal(w.zeilen().length, 0);
  assert.match(w.g.doGet({ parameter: { teil: 'js' } }).inhalt, /"offen":false/);
});

test('Server prüft alle Eingaben', () => {
  const w = neu();
  const faelle = [['vorname', ''], ['vorname', '=1+1'], ['vorname', 'a\nb'], ['nachname', 'x'.repeat(61)], ['nachname', 5], ['email', 'abc'], ['email', '+a@b.de'], ['email', 'a@b'],
    ['email', 'a@b.de,c@d.de'], ['mitgliedsId', ''], ['mitgliedsId', '@SUM(1)'], ['geburtsdatum', '31.02.1990'], ['geburtsdatum', '01.01.2999'], ['geburtsdatum', '1.1.90']];
  for (const [k, v] of faelle) assert.ok(w.post(mit({ [k]: v })).fehler?.[k], `${k}=${v}`);
  assert.ok(w.post(mit({}, { bestaetigung: 'true' })).fehler.bestaetigung);
  for (const s of ['', 'kein json', 'null', '{}', 'x'.repeat(30000)]) assert.equal(w.post(s).ok, false);
  assert.equal(w.zeilen().length, 0);
  assert.ok(!w.logs.join().includes('Mara'));
});

test('Spamschutz: Roboterfalle, Tempo, Mengengrenze, doppeltes Absenden', () => {
  const w = neu();
  assert.equal(w.post(mit({}, { webseite: 'x' })).ok, true);
  assert.equal(w.post(mit({}, { dauer: 100 })).ok, true);
  assert.equal(w.zeilen().length, 0);
  const v = { vorgang: 'ab'.repeat(16) };
  w.post(mit({}, v)); w.post(mit({}, v));
  assert.equal(w.zeilen().length, 1);
  for (let i = 0; i < 8; i++) w.post(ok);
  assert.equal(w.zeilen().length, 5);
});

test('doppelte Angaben nur intern markieren', () => {
  const w = neu();
  w.post(ok);
  assert.deepEqual(w.post(mit({ email: 'anders@example.com' })), { ok: true });
  assert.equal(w.zeilen()[1].hinweis, 'Doppelt: Mitglieds-ID'); assert.equal(w.zeilen()[0].hinweis, '');
});

test('Zusatzfelder und Prüfregel pro Anbieter', () => {
  const w = neu();
  w.js("anhaengen_(BLATT.FELDER, { name: 'Firma', pflicht: 'ja' }); anhaengen_(BLATT.FELDER, { name: 'Notiz', pflicht: 'nein' }); anhaengen_(BLATT.ANBIETER, { name: 'Zweiter', regel: '\\\\d{4}' })");
  assert.ok(w.post(ok).fehler['z:Firma']); assert.ok(w.post(ok).fehler.anbieter);
  const f = (id, a) => w.post(mit({ 'z:Firma': 'Muster GmbH', mitgliedsId: id }, { anbieter: a }));
  assert.ok(f('12', 'Zweiter').fehler.mitgliedsId);
  assert.equal(f('1234', 'Zweiter').ok, true); assert.equal(f('12', 'Epassi (Hansefit)').ok, true);
  assert.equal(w.zeilen()[0].zusatz, 'Firma: Muster GmbH');
});

test('Korrektur-Link läuft ab und wird durch neuen Link ersetzt', () => {
  const w = neu(); w.setze('Seite mit dem Formular', 'https://halle.example/firmenfitness#oben');
  w.post(ok); const id = w.zeilen()[0].id;
  w.waehle(id); w.g.menuAblehnen(); w.fensterRuf('ablehnen', { id, gruende: ['email'] });
  const alt = /https:\/\/halle\.example\/firmenfitness#ff-k=([a-f0-9]{64})/.exec(w.mails[0].body)[1];
  w.g.menuLink();
  const frisch = /#ff-k=([a-f0-9]{64})/.exec(w.fenster.at(-1).html)[1];
  assert.equal(w.post({ aktion: 'korrekturLesen', token: alt }).ok, false);
  assert.equal(w.post({ aktion: 'korrekturLesen', token: frisch }).ok, true);
  w.jetzt = Date.now() + 15 * tag;
  assert.equal(w.post({ aktion: 'korrekturLesen', token: frisch }).ok, false);
});

test('Sonstiges braucht Freitext und geht auch ohne Korrektur-Link', () => {
  const w = neu(); w.post(ok); const id = w.zeilen()[0].id;
  w.waehle(id); w.g.menuAblehnen();
  assert.equal(w.fensterRuf('ablehnen', { id, gruende: [] }).ok, false);
  assert.equal(w.fensterRuf('ablehnen', { id, gruende: ['sonstiges'], freitext: ' ' }).ok, false);
  assert.equal(w.fensterRuf('ablehnen', { id, gruende: ['sonstiges'], freitext: '=1+1 {{korrekturlink}}' }).ok, true);
  assert.doesNotMatch(w.mails[0].body, /https:/); assert.match(w.mails[0].body, /=1\+1/);
});

test('Mails: Testmodus, Fehlversuche, Abbruch, Mitarbeiterkonto', () => {
  const w = neu();
  w.post(ok); w.post(mit({ email: 'zwei@example.com' }));
  const [a, b] = w.zeilen().map((x) => x.id);
  w.ich = 'mitarbeiter@example.com';
  w.waehle(a); w.g.menuAblehnen(); w.fensterRuf('ablehnen', { id: a, gruende: ['email'] });
  assert.equal(w.mails.length, 0, 'Mitarbeiter senden nie vom eigenen Konto');
  w.ich = 'halle@example.com'; w.mailFehler = 1;
  w.g.postausgangSenden(); assert.equal(w.mails.length, 0); assert.equal(w.zeilen()[0].mail, 'wartet');
  assert.ok(!w.logs.join().includes('@'), 'keine Mailadresse im Log');
  w.g.postausgangSenden(); assert.equal(w.mails.length, 1);
  assert.equal(w.mails[0].to, 'halle@example.com'); assert.match(w.mails[0].subject, /^\[TEST\]/);

  w.quote = 0; w.waehle(b); w.g.menuAblehnen(); w.fensterRuf('ablehnen', { id: b, gruende: ['email'] });
  assert.equal(w.zeilen()[1].mail, 'wartet');
  w.quote = 100; w.js('naechsteMail_()'); // Absturz direkt nach dem Reservieren
  w.jetzt = Date.now() + 20 * 60000;
  w.g.postausgangSenden();
  assert.equal(w.zeilen()[1].mail, 'unklar'); assert.equal(w.mails.length, 1);
});

test('Variante mit eigener Absenderadresse', () => {
  const w = google('Code-eigene-Absenderadresse.gs').einrichten(); w.aliase = ['info@halle.example'];
  w.post(ok); const id = w.zeilen()[0].id;
  w.waehle(id); w.g.menuAblehnen(); w.fensterRuf('ablehnen', { id, gruende: ['email'] });
  assert.equal(w.mails[0].from, 'info@halle.example');
});

test('Export: Zeile herausnehmen, ungültige Daten, weggefilterte Zeilen', () => {
  const w = neu(); w.g.menuTestdaten();
  assert.equal(w.zeilen().length, 15);
  const g = w.zeilen().filter((a) => a.status === 'Geprüft');
  const t = w.g.SpreadsheetApp.getActive().getSheetByName('Anmeldungen');
  t.getRange(g[0]._zeile, 5).setValue('kaputt');
  w.g.menuExport(); assert.match(w.fensterRuf('exportNeu', {}).meldung, new RegExp('Zeile ' + g[0]._zeile));
  t.getRange(g[0]._zeile, 5).setValue('gut@example.com');
  assert.equal(w.fensterRuf('exportNeu', {}).csv.anzahl, 3);
  w.waehle(g[0].id); w.g.menuZurueck();
  assert.equal(w.fensterRuf('exportCsv', { nr: '1' }).csv.anzahl, 2);
  assert.equal(w.fensterRuf('exportFertig', { nr: '1' }).anzahl, 2);
  assert.equal(w.zeilen().find((a) => a.id === g[0].id).status, 'Geprüft');
  const n = w.zeilen().filter((a) => a.status === 'Neu');
  w.auswahl = [[n[0]._zeile, 3]]; w.versteckt.add(n[1]._zeile); w.g.menuGeprueft();
  assert.equal(w.zeilen().find((a) => a.id === n[1].id).status, 'Neu');
  assert.equal(w.zeilen().find((a) => a.id === n[2].id).status, 'Geprüft');
});

test('CSV: Maskierung, Formelschutz, Monatsende', () => {
  const w = neu();
  assert.equal(w.js(`csvZelle_('a,"b"')`), '"a,""b"""');
  for (const s of ['=1', '+1', '-1', '@x']) assert.equal(w.js(`csvZelle_('${s}')`), "'" + s);
  assert.equal(w.js(`plusMonate_('29.02.2028', 12)`), '28.02.2029');
  assert.equal(w.js(`plusMonate_('31.12.2026', 12)`), '31.12.2027');
});

test('Löschfristen und Löschung einer Person', () => {
  const w = neu(); w.g.menuTestdaten(); w.g.menuExport(); w.fensterRuf('exportNeu', {}); w.fensterRuf('exportFertig', { nr: '1' });
  w.waehle('TEST-01'); w.g.menuAuskunft(); assert.match(w.fenster.at(-1).html, /mara\.beispiel/);
  w.ja = false; w.g.menuLoeschen(); assert.equal(w.zeilen().length, 15);
  w.ja = true; w.g.menuLoeschen(); assert.equal(w.zeilen().length, 14);
  assert.ok(!w.zeilen('PROTOKOLL').some((p) => p.anmeldung === 'TEST-01'));
  const t0 = Date.now();
  w.jetzt = t0 + 6 * tag; w.g.aufraeumen(); assert.equal(w.zeilen().length, 14);
  w.jetzt = t0 + 8 * tag; w.g.aufraeumen(); assert.equal(w.zeilen().length, 11);
  w.g.menuExport(); assert.equal(w.fensterRuf('exportCsv', { nr: '1' }).ok, false);
  w.jetzt = t0 + 31 * tag; w.g.aufraeumen(); assert.equal(w.zeilen().length, 9);
  assert.equal(w.zeilen('POST').length, 0);
});

test('unerlaubte Statuswechsel und fremdes Konto bei der Einrichtung', () => {
  const w = neu(); w.g.menuTestdaten();
  w.waehle('TEST-01'); w.g.menuZurueck(); assert.equal(w.zeilen()[0].status, 'Neu');
  assert.throws(() => w.js(`(() => { const t = lesen_(BLATT.ANMELDUNGEN); statusSetzen_(t, t.zeilen[0], S.EINGETRAGEN, 'x'); })()`), /kann nicht/);
  w.g.menuEinrichten(); assert.deepEqual(w.trigger.length, 2); assert.equal(w.zeilen().length, 15);
  w.ich = 'fremd@example.com'; w.g.menuEinrichten();
  assert.match(w.meldungen.at(-1), /schon mit dem Konto/); assert.equal(w.props.HALLENKONTO, 'halle@example.com');
});
