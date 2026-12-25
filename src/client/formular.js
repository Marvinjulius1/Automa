(function () {
  'use strict';
  var C = __CONFIG__;
  var T = C.texte;
  var ziel = document.getElementById('firmenfitness-formular');
  if (!ziel || ziel.shadowRoot) return;
  // Shadow DOM: Das Design der Website und des Formulars stören sich nicht.
  var wurzel = ziel.attachShadow({ mode: 'open' });
  var start = Date.now();
  var vorgang = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');

  var token = C.token || '';
  var m = /[#&]ff-k=([a-f0-9]{64})/.exec(location.hash);
  if (m) {
    token = m[1];
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ohne Folgen */ }
  }

  // Baut Elemente nur aus Text, nie aus HTML.
  function el(tag, attr, kinder) {
    var e = document.createElement(tag);
    Object.keys(attr || {}).forEach(function (k) { if (attr[k] !== undefined && attr[k] !== false) e.setAttribute(k, attr[k] === true ? '' : attr[k]); });
    [].concat(kinder || []).forEach(function (k) { if (k) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });
    return e;
  }

  var d = C.design;
  var stil = el('style', {}, [
    ':host{all:initial;display:block;--akzent:' + d.akzent + ';--auf:' + d.aufAkzent + ';--text:' + d.text + ';--grund:' + d.grund + ';--rund:' + d.rundung + 'px;--fehler:#b3261e}' +
    '*{box-sizing:border-box}' +
    '.k{font:400 16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--text);background:var(--grund);padding:28px 20px;border-radius:var(--rund);-webkit-font-smoothing:antialiased}' +
    '@media(min-width:520px){.k{padding:40px}}' +
    'img{display:block;max-height:44px;max-width:200px;margin:0 0 28px}' +
    'h2{font-size:28px;line-height:1.15;letter-spacing:-.02em;font-weight:650;margin:0 0 10px}' +
    'h2:focus{outline:none}p{margin:0 0 16px;white-space:pre-line}.leise{opacity:.75}' +
    '.kasten{border:1.5px solid var(--text);border-radius:var(--rund);padding:18px;margin:24px 0}.kasten p{font-weight:550}' +
    '.feld{margin:0 0 18px}label{display:block;font-weight:550;font-size:15px;margin:0 0 6px}.opt{font-weight:400;opacity:.7}' +
    'input:not([type=checkbox]),select{width:100%;height:52px;padding:0 14px;font:inherit;color:inherit;background:transparent;border:1px solid color-mix(in srgb,var(--text) 55%,transparent);border-radius:min(var(--rund),16px);transition:border-color .15s,box-shadow .15s}' +
    'select option{color:#111;background:#fff}' +
    'input:focus-visible,select:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid var(--text);outline-offset:2px}' +
    '[aria-invalid=true]{border-color:var(--fehler)!important;border-width:2px!important}' +
    '.hilfe{font-size:14px;opacity:.75;margin:6px 0 0}.fehler{font-size:14px;font-weight:550;margin:6px 0 0;color:var(--text)}.fehler:before{content:"! ";color:var(--fehler);font-weight:700}' +
    '.haken{display:flex;gap:12px;align-items:flex-start;font-weight:450;margin:0;cursor:pointer}.haken input{width:22px;height:22px;flex:none;margin:1px 0 0;accent-color:var(--akzent)}' +
    'button{width:100%;height:54px;border:0;border-radius:min(var(--rund),27px);background:var(--akzent);color:var(--auf);font:inherit;font-weight:600;cursor:pointer;transition:opacity .15s,transform .15s}button:hover{opacity:.88}button:active{transform:scale(.99)}button[disabled]{opacity:.6;cursor:default}' +
    'a{color:inherit;text-underline-offset:3px}.klein{font-size:14px;margin:18px 0 0}.falle{position:absolute;left:-9999px}' +
    '.meldung{border-left:4px solid var(--fehler);padding:4px 0 4px 14px;margin:0 0 18px;font-weight:550}.meldung:empty{display:none}ul{margin:0 0 20px;padding-left:20px}' +
    '@media(prefers-reduced-motion:reduce){*{transition:none!important}}',
  ]);
  var karte = el('div', { 'class': 'k', lang: 'de' });
  wurzel.appendChild(stil);
  wurzel.appendChild(karte);

  function zeigen(teile) { karte.replaceChildren.apply(karte, teile.filter(Boolean)); }
  function text(titel, inhalt, fokus) {
    var h = el('h2', { tabindex: '-1' }, titel);
    zeigen([logo(), h, inhalt && el('p', { role: 'status' }, inhalt)]);
    if (fokus) { h.focus(); ziel.scrollIntoView({ block: 'nearest' }); }
  }
  function logo() { return C.logo ? el('img', { src: C.logo, alt: C.club, referrerpolicy: 'no-referrer' }) : null; }
  function senden(daten) {
    if (C.vorschau) return new Promise(function (ok) { setTimeout(function () { ok({ ok: false, meldung: T.vorschau }); }, 300); });
    return fetch(C.url, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(daten) })
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .catch(function () { return { ok: false, meldung: T.netz }; });
  }

  function feld(f) {
    var hilfe = f.hilfe ? el('p', { 'class': 'hilfe', id: 'h-' + f.nr }, f.hilfe) : null;
    var ein = el('input', {
      id: 'f-' + f.nr, name: f.key, type: f.typ === 'email' ? 'email' : 'text', maxlength: f.max, autocomplete: f.auto || 'off',
      inputmode: f.typ === 'datum' ? 'numeric' : undefined, 'aria-required': f.pflicht ? 'true' : undefined,
      'aria-describedby': hilfe ? 'h-' + f.nr : undefined, spellcheck: 'false', autocapitalize: f.typ === 'email' ? 'none' : undefined,
    });
    if (f.typ === 'datum') {
      // Setzt die Punkte beim Tippen, stört aber nicht beim Löschen.
      ein.addEventListener('input', function (ev) {
        if ((ev.inputType || '').indexOf('delete') === 0 || /[^\d.]/.test(ein.value) || ein.selectionStart !== ein.value.length) return;
        if (/^\d{2}$/.test(ein.value) || /^\d{1,2}\.\d{2}$/.test(ein.value)) ein.value += '.';
      });
    }
    return el('div', { 'class': 'feld', 'data-key': f.key }, [el('label', { 'for': 'f-' + f.nr }, [f.label, f.pflicht ? '' : el('span', { 'class': 'opt' }, ' (' + T.optional + ')')]), ein, hilfe]);
  }
  function haken() {
    return el('div', { 'class': 'feld', 'data-key': 'bestaetigung', style: 'margin:0' }, [
      el('label', { 'class': 'haken' }, [el('input', { type: 'checkbox', name: 'bestaetigung', 'aria-required': 'true' }), el('span', {}, C.hinweisHaken)])]);
  }
  function hinweis() {
    return el('div', { 'class': 'kasten' }, [el('p', {}, C.hinweisText),
      C.hinweisLink && el('p', {}, el('a', { href: C.hinweisLink, target: '_blank', rel: 'noopener noreferrer' }, T.playtomicLink)), haken()]);
  }

  function fehlerZeigen(form, antwort) {
    form.querySelectorAll('.fehler').forEach(function (x) { x.remove(); });
    form.querySelectorAll('[aria-invalid]').forEach(function (x) { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-errormessage'); });
    var erstes = null, fehler = antwort.fehler || {};
    form.querySelectorAll('[data-key]').forEach(function (box, i) {
      var t = fehler[box.getAttribute('data-key')];
      if (!t) return;
      var ein = box.querySelector('input,select');
      ein.setAttribute('aria-invalid', 'true');
      ein.setAttribute('aria-errormessage', 'e-' + i);
      box.appendChild(el('p', { 'class': 'fehler', id: 'e-' + i }, t));
      erstes = erstes || ein;
    });
    form.querySelector('.meldung').textContent = antwort.meldung || (erstes ? T.fehlerTitel : '');
    if (erstes) erstes.focus();
  }

  function formular(felder, mitHinweis, knopf, aktion, danke, dankeText, oben, unten) {
    var button = el('button', { type: 'submit' }, knopf);
    var falle = el('input', { name: 'webseite', tabindex: '-1', autocomplete: 'off' });
    var form = el('form', { novalidate: true }, [
      el('div', { 'class': 'meldung', role: 'alert' }), mitHinweis && hinweis(),
    ].concat(felder, [el('div', { 'class': 'falle', 'aria-hidden': 'true' }, el('label', {}, ['Webseite', falle])), button, unten]));
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (button.disabled) return;
      var daten = { aktion: aktion, werte: {}, vorgang: vorgang, dauer: Date.now() - start, webseite: falle.value, token: token };
      form.querySelectorAll('input[name],select[name]').forEach(function (x) {
        if (x.name === 'bestaetigung') daten.bestaetigung = x.checked;
        else if (x.name === 'anbieter') daten.anbieter = x.value;
        else if (x.name !== 'webseite') daten.werte[x.name] = x.value;
      });
      button.disabled = true;
      button.textContent = T.sendet;
      senden(daten).then(function (a) {
        if (a.ok) return text(danke, dankeText, true);
        button.disabled = false;
        button.textContent = knopf;
        fehlerZeigen(form, a);
      });
    });
    zeigen(oben.concat(form));
  }

  function anmeldung() {
    var felder = C.felder.map(function (f, i) { f.nr = i; return feld(f); });
    if (C.anbieter.length > 1) {
      felder.unshift(el('div', { 'class': 'feld', 'data-key': 'anbieter' }, [el('label', { 'for': 'f-anb' }, T.anbieter),
        el('select', { id: 'f-anb', name: 'anbieter' }, [el('option', { value: '' }, T.bitteWaehlen)].concat(C.anbieter.map(function (a) { return el('option', { value: a.name }, a.name); })))]));
    }
    var a = C.anbieter[0];
    if (C.anbieter.length === 1 && a.hilfe) C.felder.forEach(function (f, i) { if (f.key === 'mitgliedsId') { f.hilfe = a.hilfe; felder[i] = feld(f); } });
    var unten = el('p', { 'class': 'klein' }, [C.datenschutzText + ' ', C.datenschutzLink && el('a', { href: C.datenschutzLink, target: '_blank', rel: 'noopener noreferrer' }, T.datenschutzLink)]);
    formular(felder, true, T.absenden, 'anmelden', T.dankeTitel, T.dankeText,
      [logo(), el('h2', {}, C.titel), C.einleitung && el('p', { 'class': 'leise' }, C.einleitung), C.anbieter.length === 1 && el('p', { 'class': 'leise' }, T.anbieter + ': ' + a.name)], unten);
  }
  function korrektur() {
    text(T.laedt);
    senden({ aktion: 'korrekturLesen', token: token }).then(function (a) {
      if (!a.ok) return text(T.korrekturTitel, a.meldung);
      var felder = C.felder.filter(function (f) { return a.felder.indexOf(f.key) >= 0; }).map(function (f, i) { f.nr = i; return feld(f); });
      formular(felder, a.felder.indexOf('bestaetigung') >= 0, T.korrekturAbsenden, 'korrigieren', T.korrekturDanke, T.dankeText,
        [logo(), el('h2', {}, T.korrekturTitel), el('p', {}, T.korrekturText), el('ul', {}, a.gruende.map(function (g) { return el('li', {}, g); }))]);
    });
  }

  if (token) korrektur();
  else if (!C.offen) text(C.titel || '', T.geschlossen);
  else anmeldung();
})();
