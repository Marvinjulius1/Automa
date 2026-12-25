// Fügt alle Quelldateien zu je einer Datei zusammen, die man in Apps Script einfügt.
const fs = require('fs');
const path = require('path');
const lies = (...p) => fs.readFileSync(path.join(__dirname, ...p), 'utf8');

const assets = { formular: lies('src/client/formular.js'), qr: lies('node_modules/qrcode-generator/dist/qrcode.js').replace(/<\/script/gi, '<\\/script') };
for (const n of ['rahmen', 'ablehnen', 'export', 'einbau', 'text']) assets[n] = lies('src/dialoge', n + '.html');

const server = fs.readdirSync(path.join(__dirname, 'src/server')).filter((f) => /^\d/.test(f)).sort().map((f) => lies('src/server', f));
const name = /name: '([^']+)'/.exec(server[0])[1];
for (const [variante, datei] of [['mail-standard.js', 'Code.gs'], ['mail-alias.js', 'Code-eigene-Absenderadresse.gs']]) {
  const kopf = `/**\n * ${name}: Firmenfitness-Anmeldungen für Padelhallen.\n * Automatisch erzeugt. Änderungen bitte in src/ machen.\n * Enthält "QR Code Generator for JavaScript", (c) Kazuhiko Arase, MIT-Lizenz.\n *\n * Zugriff nur auf diese eine Tabelle:\n * @OnlyCurrentDoc\n */\n`;
  const code = kopf + server.join('\n') + '\n' + lies('src/server', variante) + '\n// ---------- Oberfläche ----------\nconst ASSETS = ' + JSON.stringify(assets, null, 1) + ';\n';
  new Function(code); // bricht bei Syntaxfehlern ab
  fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'dist', datei), code);
}
console.log('Fertig: dist/');
