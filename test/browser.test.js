const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const starten = require('./demo-server');
let chromium;
try { ({ chromium } = require('playwright')); } catch { /* ohne Browser wird übersprungen */ }
const bild = async (s, n) => { if (process.env.BILDER) { fs.mkdirSync(process.env.BILDER, { recursive: true }); await s.screenshot({ path: `${process.env.BILDER}/${n}.png`, fullPage: true }); } };

test('im Browser: Formular, Korrektur und alle Fenster', { skip: !chromium && 'playwright fehlt' }, async (t) => {
  const { w, basis, stop } = await starten();
  const b = await chromium.launch();
  t.after(async () => { await b.close(); stop(); });
  const handy = await b.newPage({ viewport: { width: 390, height: 844 } });
  const fehler = []; handy.on('pageerror', (e) => fehler.push(e.message));

  await handy.goto(basis);
  await handy.getByLabel('Vorname').waitFor(); await bild(handy, 'formular');
  assert.equal(await handy.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'nichts ragt seitlich heraus');
  await handy.waitForTimeout(2100);
  await handy.getByRole('button').click();
  await handy.getByText('Bitte prüfe deine Angaben.').waitFor(); await bild(handy, 'formular-fehler');
  assert.equal(w.zeilen().length, 0);
  await handy.getByLabel('Vorname').fill('<b>Mara</b>'); await handy.getByLabel('Nachname').fill('Beispiel');
  await handy.getByLabel('Playtomic-Mailadresse', { exact: true }).fill('mara@example.com'); await handy.getByLabel('Mitglieds-ID').fill('0012345');
  await handy.getByLabel('Geburtsdatum').pressSequentially('24031990');
  assert.equal(await handy.getByLabel('Geburtsdatum').inputValue(), '24.03.1990');
  await handy.getByRole('checkbox').check(); await handy.getByRole('button').click();
  await handy.getByText('Danke, deine Anmeldung ist da.').waitFor(); await bild(handy, 'danke');
  const id = w.zeilen()[0].id; assert.equal(w.zeilen()[0].mitgliedsId, '0012345');

  // Fenster der Tabelle mit nachgebautem google.script.run
  const pc = await b.newPage({ viewport: { width: 680, height: 680 }, acceptDownloads: true });
  pc.on('pageerror', (e) => fehler.push(e.message));
  await pc.exposeFunction('__ruf', (...a) => JSON.parse(JSON.stringify(w.g.fensterAufruf(...a))));
  await pc.addInitScript(() => {
    const lauf = (ok) => ({ withSuccessHandler: (f) => lauf(f), withFailureHandler: () => lauf(ok), fensterAufruf: (...a) => window.__ruf(...a).then(ok) });
    window.google = { script: { run: lauf(), host: { close: () => { window.zu = true; } } } };
  });
  let html = ''; await pc.route('http://fenster.test/', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  const auf = async (menue) => { w.g[menue](); html = w.fenster.at(-1).html; await pc.goto('http://fenster.test/'); };

  w.waehle(id); await auf('menuAblehnen');
  assert.equal(await pc.locator('#name').textContent(), '<b>Mara</b> Beispiel');
  await pc.getByLabel('Falsche Mitglieds-ID').check(); await pc.getByLabel('Sonstiges', { exact: true }).check();
  await pc.getByLabel('Freitext').fill('Bitte melde dich kurz.'); await bild(pc, 'ablehnen');
  await pc.getByText('Mail ansehen').click(); await pc.locator('#vorschau').waitFor(); await bild(pc, 'ablehnen-vorschau');
  await pc.getByText('Ablehnen und Mail senden').click(); await pc.waitForFunction(() => window.zu);
  const token = /\?k=([a-f0-9]{64})/.exec(w.mails[0].body)[1];

  await handy.goto(basis + '/#ff-k=' + token); await handy.reload().catch(() => {});
  await handy.goto('about:blank'); await handy.goto(basis + '/#ff-k=' + token);
  await handy.getByText('Bitte melde dich kurz.').waitFor(); await bild(handy, 'korrektur');
  assert.ok(!handy.url().includes(token), 'Link verschwindet aus der Adresszeile');
  assert.equal(await handy.getByLabel('Vorname').count(), 0);
  await handy.getByLabel('Mitglieds-ID').fill('777'); await handy.getByRole('button').click();
  await handy.getByText('Danke, deine Korrektur ist da.').waitFor();
  await handy.goto(basis + '/exec?k=' + token); await handy.getByText('Dieser Link ist abgelaufen').waitFor();

  w.waehle(id); w.g.menuGeprueft(); await auf('menuExport');
  let [dl] = await Promise.all([pc.waitForEvent('download'), pc.getByText('CSV-Datei erstellen').click()]);
  assert.match(dl.suggestedFilename(), /^playtomic-import-\d{4}-\d\d-\d\d-nr1\.csv$/);
  assert.match(fs.readFileSync(await dl.path(), 'utf8'), /^name,email,/); await bild(pc, 'export');
  await pc.getByRole('button', { name: 'In Playtomic eingetragen' }).click(); await pc.getByText('Sicher?').click();
  await pc.getByText('1 Anmeldung(en) eingetragen').waitFor(); assert.equal(w.mails.length, 2);

  await auf('menuEinbau'); await bild(pc, 'einbau');
  assert.match(await pc.locator('#code').inputValue(), /exec\?teil=js"><\/script>$/);
  for (const f of ['PNG', 'SVG']) { [dl] = await Promise.all([pc.waitForEvent('download'), pc.getByText(f + ' laden').click()]); assert.ok(fs.statSync(await dl.path()).size > 500); }
  await auf('menuVorschau'); await pc.getByLabel('Vorname').waitFor(); await pc.getByRole('button').click(); await pc.getByText('Das ist nur eine Vorschau').waitFor();
  assert.deepEqual(fehler, []);
});
