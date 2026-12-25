// ---------- Zentrale Angaben ----------
// Der Name der Software steht nur hier.
const APP = { name: 'Automa', version: '0.1.0' };

// Spalten der Playtomic-Importdatei: genau diese Namen, genau diese Reihenfolge.
// Vor dem Livegang mit der Beispieldatei aus dem Playtomic Manager abgleichen.
const CSV_SPALTEN = [
  ['name', (a) => a.vorname + ' ' + a.nachname],
  ['email', (a) => a.email],
  ['phone_number', () => ''],
  ['gender', () => ''],
  ['birthdate', (a) => datumIso_(a.geburtsdatum)],
  ['category_name', (a, exp) => exp.kategorie],
  ['category_expires', (a, exp) => datumIso_(exp.ablauf)],
  ['benefit_price_id', () => ''],
  ['next_due_date', () => ''],
];

const S = {
  NEU: 'Neu',
  KORRIGIERT: 'Korrektur eingereicht',
  GEPRUEFT: 'Geprüft',
  EXPORTIERT: 'Exportiert',
  EINGETRAGEN: 'In Playtomic eingetragen',
  ABGELEHNT: 'Abgelehnt',
};

// Erlaubte Statuswechsel. Alles andere wird abgewiesen.
const WECHSEL = {
  [S.NEU]: [S.GEPRUEFT, S.ABGELEHNT],
  [S.KORRIGIERT]: [S.GEPRUEFT, S.ABGELEHNT],
  [S.GEPRUEFT]: [S.NEU, S.EXPORTIERT, S.ABGELEHNT],
  [S.EXPORTIERT]: [S.GEPRUEFT, S.EINGETRAGEN, S.ABGELEHNT],
  [S.ABGELEHNT]: [S.KORRIGIERT],
  [S.EINGETRAGEN]: [],
};

const M = {
  WARTET: 'wartet',
  SENDET: 'wird gesendet',
  VERSENDET: 'versendet',
  TEST: 'Test: an Hallen-Konto gesendet',
  FEHLER: 'Fehler',
  UNKLAR: 'unklar',
  ENTFAELLT: 'entfällt',
};

// Tabellenblätter. t = Text, d = Zeitpunkt, z = Zahl, h = ausgeblendet
const BLATT = {
  ANMELDUNGEN: {
    name: 'Anmeldungen',
    spalten: {
      status: ['Status', 't', 170], eingang: ['Eingang', 'd', 130],
      vorname: ['Vorname', 't', 120], nachname: ['Nachname', 't', 130],
      email: ['Playtomic-Mail', 't', 220], mitgliedsId: ['Mitglieds-ID', 't', 130],
      geburtsdatum: ['Geburtsdatum', 't', 110], anbieter: ['Anbieter', 't', 140],
      zusatz: ['Zusatzangaben', 't', 180], hinweis: ['Hinweis', 't', 180],
      gruende: ['Ablehnungsgründe', 't', 220], freitext: ['Freitext', 't', 180],
      exportNr: ['Export-Nr.', 't', 90], mail: ['Mail', 't', 180],
      geaendert: ['Geändert', 'd', 130], bearbeiter: ['Bearbeiter', 't', 180],
      id: ['ID', 't', 120], grundKeys: ['Grund-Codes', 't', 90, 'h'],
      felder: ['Korrekturfelder', 't', 90, 'h'], linkHash: ['Link-Prüfwert', 't', 90, 'h'],
      linkBis: ['Link gültig bis', 'd', 130, 'h'], runde: ['Ablehnung Nr.', 't', 90, 'h'],
    },
  },
  EXPORTE: {
    name: 'Exporte',
    spalten: {
      nr: ['Export-Nr.', 't', 90], datum: ['Datum', 'd', 130], anzahl: ['Anzahl', 'z', 80],
      bearbeiter: ['Bearbeiter', 't', 200], kategorie: ['Kategorie', 't', 180],
      ablauf: ['Gültig bis', 't', 110], bestaetigt: ['Bestätigt am', 'd', 130],
      bestaetigtVon: ['Bestätigt von', 't', 200],
    },
  },
  POST: {
    name: 'Postausgang',
    spalten: {
      schluessel: ['Vorgang', 't', 220], anmeldung: ['ID', 't', 120], art: ['Art', 't', 120],
      status: ['Status', 't', 210], versuche: ['Versuche', 'z', 80], zeit: ['Zeitpunkt', 'd', 130],
    },
  },
  PROTOKOLL: {
    name: 'Protokoll',
    spalten: {
      zeit: ['Zeitpunkt', 'd', 130], anmeldung: ['ID', 't', 120], von: ['Von', 't', 180],
      nach: ['Nach', 't', 180], bearbeiter: ['Bearbeiter', 't', 220],
    },
  },
  FELDER: {
    name: 'Zusatzfelder',
    spalten: { name: ['Bezeichnung', 't', 260], pflicht: ['Pflicht (ja/nein)', 't', 130] },
  },
  ANBIETER: {
    name: 'Anbieter',
    spalten: {
      name: ['Name', 't', 220], regel: ['Prüfregel Mitglieds-ID (leer = nur ausgefüllt)', 't', 320],
      hilfe: ['Hilfetext im Formular', 't', 320],
    },
  },
};
const BLATT_START = 'Start';
const BLATT_EINSTELLUNGEN = 'Einstellungen';
const BLATT_MAILTEXTE = 'Mailtexte';

// key: [Bezeichnung, Startwert, Erklärung]
const EINSTELLUNGEN = {
  club: ['Name der Halle', '', 'Erscheint im Formular und als Absendername der Mails.'],
  antwortAn: ['Mailadresse der Halle', '', 'Antworten der Spieler gehen hierhin.'],
  testmodus: ['Testmodus', 'ja', 'ja = alle Mails gehen nur an das Hallen-Konto. Zum Start auf nein stellen.'],
  webapp: ['Web-App-Adresse', '', 'Aus "Bereitstellen" kopieren. Endet auf /exec.'],
  formularseite: ['Seite mit dem Formular', '', 'Adresse der Unterseite eurer Website, auf der das Formular eingebaut ist. Leer = direkter Link.'],
  kategorie: ['Kategorie in Playtomic', '', 'Muss exakt so heißen wie im Playtomic Manager.'],
  laufzeit: ['Laufzeit in Monaten', '12', 'So lange gilt der Vorteil ab Exportdatum.'],
  datenschutzText: ['Datenschutzhinweis', '', 'Pflicht. Kurzer Text unter dem Formular.'],
  datenschutzLink: ['Link zur Datenschutzerklärung', '', 'Pflicht. Beginnt mit https://'],
  titel: ['Überschrift', 'Firmenfitness anmelden', 'Überschrift des Formulars.'],
  einleitung: ['Einleitung', 'Trag deine Daten ein. Wir prüfen sie und schalten deinen Vorteil in Playtomic frei.', 'Text unter der Überschrift.'],
  hinweisText: ['Playtomic-Hinweis', 'Markiere unseren Club in Playtomic zuerst mit „Gefällt mir“. Verwende hier dieselbe Mailadresse wie in Playtomic.', 'Gut sichtbarer Kasten im Formular.'],
  hinweisLink: ['Link zum Club in Playtomic', '', 'Optional. Beginnt mit https://'],
  hinweisHaken: ['Text der Bestätigung', 'Ich habe den Club mit „Gefällt mir“ markiert und verwende meine Playtomic-Mailadresse.', 'Text neben dem Kästchen.'],
  logo: ['Logo-Adresse', '', 'Optional. Adresse des Logos auf eurer Website, beginnt mit https://'],
  farbeAkzent: ['Akzentfarbe', '#111111', 'Farbe des Buttons, zum Beispiel #111111.'],
  farbeText: ['Textfarbe', '#111111', ''],
  farbeGrund: ['Hintergrundfarbe', '#ffffff', ''],
  rundung: ['Rundung in Pixel', '12', '0 = eckig, 24 = sehr rund.'],
  linkTage: ['Korrektur-Link gültig (Tage)', '14', ''],
  loeschEingetragen: ['Löschen nach Eintragung (Tage)', '7', 'Danach wird die Anmeldung automatisch gelöscht.'],
  loeschAbgelehnt: ['Löschen nach Ablehnung (Tage)', '30', 'Frühestens, wenn der Korrektur-Link abgelaufen ist.'],
};

const FELDER = {
  vorname: { label: 'Vorname', auto: 'given-name', max: 60 },
  nachname: { label: 'Nachname', auto: 'family-name', max: 60 },
  email: { label: 'Playtomic-Mailadresse', auto: 'email', typ: 'email', max: 120 },
  mitgliedsId: { label: 'Mitglieds-ID', auto: 'off', max: 60 },
  geburtsdatum: { label: 'Geburtsdatum', auto: 'bday', typ: 'datum', max: 10, hilfe: 'TT.MM.JJJJ' },
};

const GRUENDE = {
  mitgliedsId: { label: 'Falsche Mitglieds-ID', felder: ['mitgliedsId'] },
  email: { label: 'Playtomic-Mail nicht gefunden', felder: ['email'] },
  like: { label: 'Club nicht mit „Gefällt mir“ markiert', felder: ['bestaetigung'] },
  daten: { label: 'Falsche persönliche Daten', felder: ['vorname', 'nachname', 'geburtsdatum'] },
  sonstiges: { label: 'Sonstiges', felder: [] },
};
