// Lokale Probe-Website mit eingebautem Formular. Nur erfundene Daten.
const http = require('http');
const google = require('./fake-google');

module.exports = function starten(port = 0) {
  const w = google();
  const server = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    const raus = (typ, t) => { r.writeHead(200, { 'Content-Type': typ + '; charset=utf-8', 'Access-Control-Allow-Origin': '*' }); r.end(t); };
    if (u.pathname === '/exec' && q.method === 'POST') {
      let b = ''; q.on('data', (x) => { b += x; }); q.on('end', () => raus('application/json', JSON.stringify(w.post(b))));
    } else if (u.pathname === '/exec') {
      const p = Object.fromEntries(u.searchParams), a = w.g.doGet({ parameter: p });
      const t = (a.inhalt || a.html).replaceAll('https://script.google.com/macros/s/TEST/exec', basis + '/exec');
      raus(p.teil ? 'text/javascript' : 'text/html', t);
    } else raus('text/html', `<!DOCTYPE html><html lang="de"><meta name="viewport" content="width=device-width"><title>Probe</title><style>input{border:9px solid red!important}body{background:#eee;margin:0;padding:16px}main{max-width:560px;margin:auto}</style><main><h1>Padel Musterstadt</h1><div id="firmenfitness-formular"></div><script async crossorigin="anonymous" src="${basis}/exec?teil=js"></script></main></html>`);
  });
  let basis;
  return new Promise((f) => server.listen(port, '127.0.0.1', () => {
    basis = 'http://127.0.0.1:' + server.address().port;
    w.einrichten();
    f({ w, basis, stop: () => { server.closeAllConnections(); server.close(); } });
  }));
};
if (require.main === module) module.exports(3000).then((s) => console.log('Probe-Website: ' + s.basis));
