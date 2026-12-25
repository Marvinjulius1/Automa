// ---------- Alle sichtbaren Texte ----------
const T = {
  formular: {
    absenden: 'Anmeldung absenden', sendet: 'Wird gesendet …', pflicht: 'Pflichtfeld', optional: 'optional',
    anbieter: 'Anbieter', playtomicLink: 'Club in Playtomic öffnen', datenschutzLink: 'Datenschutzerklärung',
    bitteWaehlen: 'Bitte wählen', fehlerTitel: 'Bitte prüfe deine Angaben.',
    dankeTitel: 'Danke, deine Anmeldung ist da.', dankeText: 'Wir prüfen deine Angaben. Sobald dein Vorteil freigeschaltet ist, bekommst du eine Mail.',
    korrekturTitel: 'Angaben korrigieren', korrekturText: 'Bitte korrigiere nur die folgenden Angaben.',
    korrekturAbsenden: 'Korrektur absenden', korrekturDanke: 'Danke, deine Korrektur ist da.',
    linkUngueltig: 'Dieser Link ist abgelaufen oder wurde schon verwendet. Bitte melde dich bei der Halle.',
    laedt: 'Wird geladen …', netz: 'Das hat nicht geklappt. Prüfe deine Internetverbindung und versuche es noch einmal.',
    vorschau: 'Das ist nur eine Vorschau. Es wurde nichts gesendet.',
    geschlossen: 'Das Formular ist noch nicht verfügbar. Bitte schau später noch einmal vorbei.',
  },
  fehler: {
    leer: 'Bitte ausfüllen.', lang: 'Diese Angabe ist zu lang.', zeichen: 'Diese Angabe enthält Zeichen, die nicht erlaubt sind.',
    email: 'Bitte gib eine gültige Mailadresse ein.', datum: 'Bitte gib ein gültiges Datum ein, zum Beispiel 24.03.1990.',
    regel: 'Diese Mitglieds-ID hat nicht das erwartete Format.', haken: 'Bitte bestätige diesen Punkt.',
    anbieter: 'Bitte wähle deinen Anbieter.', viele: 'Gerade gehen sehr viele Anmeldungen ein. Bitte versuche es in ein paar Minuten noch einmal.',
    allgemein: 'Das hat leider nicht geklappt. Bitte versuche es später noch einmal.',
  },
};

// Startwerte der Mailtexte: Name: [Betreff, Text]
const MAILTEXTE = {
  'Freischaltung': ['Dein Firmenfitness-Vorteil bei {{club}} ist aktiv',
    'Hallo {{vorname}},\n\ndein Firmenfitness-Vorteil bei {{club}} ist jetzt in Playtomic freigeschaltet. Du kannst ab sofort buchen.\n\nViel Spaß auf dem Court!\n{{club}}'],
  'Ablehnung': ['Bitte prüfe deine Anmeldung bei {{club}}',
    'Hallo {{vorname}},\n\nwir konnten deine Firmenfitness-Anmeldung noch nicht freischalten.\n\n{{gruende}}\n\n{{korrektur}}\n\nBei Fragen antworte einfach auf diese Mail.\n{{club}}'],
  'Baustein: Korrektur-Link': ['',
    'Hier kannst du deine Angaben korrigieren:\n{{korrekturlink}}\n\nDer Link gilt bis {{gueltig_bis}} und funktioniert einmal.'],
  'Grund: Falsche Mitglieds-ID': ['', '1. Öffne die App deines Firmenfitness-Anbieters.\n2. Suche dort deine Mitglieds-ID.\n3. Übertrage sie genau so in das Korrektur-Formular.'],
  'Grund: Playtomic-Mail nicht gefunden': ['', '1. Öffne Playtomic und gehe zu deinem Profil.\n2. Schau nach, mit welcher Mailadresse du angemeldet bist.\n3. Trage genau diese Adresse im Korrektur-Formular ein.'],
  'Grund: Club nicht mit „Gefällt mir“ markiert': ['', '1. Öffne Playtomic und suche nach {{club}}.\n2. Markiere den Club mit „Gefällt mir“.\n3. Bestätige das danach im Korrektur-Formular.'],
  'Grund: Falsche persönliche Daten': ['', '1. Vergleiche Name und Geburtsdatum mit den Angaben bei deinem Firmenfitness-Anbieter.\n2. Trage sie im Korrektur-Formular richtig ein.'],
  'Grund: Sonstiges': ['', '{{freitext}}'],
};
