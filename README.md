# Automa

Automa erspart Padelhallen das Abtippen von Firmenfitness-Anmeldungen.

Spieler tragen sich über ein Formular auf der Website der Halle ein. Das Team prüft die Angaben in einer Google-Tabelle, exportiert sie als CSV-Datei und lädt sie im Playtomic Manager hoch. Bei Freischaltung oder Ablehnung bekommt der Spieler automatisch eine Mail vom Google-Konto der Halle.

Jede Halle hat ihre eigene, vollständig getrennte Tabelle. Es gibt keinen Server und keine gemeinsame Datenbank.

## Loslegen

- [Einrichtung Klick für Klick](docs/EINRICHTUNG.md)
- [Rechtliche Punkte vor echten Kundendaten](docs/RECHTLICHES.md)

## Dateien

| Ort | Inhalt |
|---|---|
| `dist/Code.gs` | Fertige Datei zum Einfügen in Google Apps Script |
| `dist/Code-eigene-Absenderadresse.gs` | Variante für Hallen, deren Mailadresse nicht bei Google liegt |
| `src/server/00-config.js` | Name der Software, CSV-Spalten, Einstellungen |
| `src/server/01-texte.js` | Alle Formular- und Mailtexte |

Änderungen immer in `src/` machen, danach:

```bash
npm install && npm test
```

Die Tests bauen `dist/` neu und spielen den ganzen Ablauf mit nachgebauten Google-Diensten durch.

## Status

In Entwicklung. Automa ist ein unabhängiges Projekt und steht in keiner Verbindung zu Playtomic, Epassi oder Hansefit.
