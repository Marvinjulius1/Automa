# Einrichtung für eine Halle

Arbeite am PC und melde dich mit dem **Google-Konto der Halle** an. Von diesem Konto kommen später alle Mails. Melde andere Google-Konten am besten vorher ab oder nutze ein eigenes Browserprofil.

## 1. Tabelle und Code

1. Öffne [sheets.new](https://sheets.new) und gib der Tabelle einen Namen.
2. Klicke auf **Erweiterungen > Apps Script**.
3. Lösche den vorhandenen Text und füge den ganzen Inhalt von `dist/Code.gs` ein.
4. Klicke auf das Speichern-Symbol und schließe den Tab.
5. Lade die Tabelle neu. Nach ein paar Sekunden erscheint oben das Menü **Automa**.

## 2. Einrichten

1. Klicke auf **Automa > Einrichtung > 1. Einrichten**.
2. Google fragt nach Berechtigungen. Wähle das Konto der Halle.
3. Bei „Google hat diese App nicht überprüft“ klicke auf **Erweitert** und dann auf **Öffnen**. Der Hinweis erscheint, weil der Code direkt in deiner Tabelle liegt.
4. Erlaube den Zugriff. Klicke danach **noch einmal** auf **1. Einrichten**.

## 3. Formular ins Internet stellen

1. Öffne wieder **Erweiterungen > Apps Script**.
2. Klicke auf **Bereitstellen > Neue Bereitstellung**.
3. Wähle beim Zahnrad **Web-App**.
4. Ausführen als: **Ich**. Zugriff: **Jeder** (nicht „Jeder mit Google-Konto“).
5. Klicke auf **Bereitstellen** und kopiere die Web-App-Adresse. Sie endet auf `/exec`.

## 4. Einstellungen

1. Fülle im Blatt **Einstellungen** Name, Mailadresse, Web-App-Adresse, Kategorie und beide Datenschutzfelder aus.
2. Lass den **Testmodus** auf „ja“. Dann gehen alle Mails nur an das Konto der Halle.
3. Öffne **Automa > Einrichtung > 2. Prüfen**. Dort findest du Code-Schnipsel, Link und QR-Code.
4. Füge den Schnipsel in einen HTML-Block der Website ein. Trage die Adresse dieser Seite unter **Seite mit dem Formular** ein.

Zum Probieren ohne Website: Öffne `docs/testseite.html` in einem Texteditor, füge den Schnipsel an der markierten Stelle ein, speichere und öffne die Datei im Browser.

## 5. Einmal komplett testen

- [ ] Anmeldung mit erfundenen Daten absenden. Sie erscheint im Blatt **Anmeldungen**.
- [ ] Zeile auswählen, **Ausgewählte ablehnen**, Vorschau ansehen, senden.
- [ ] Mail im Postfach der Halle öffnen, Link anklicken und Angaben korrigieren.
- [ ] Derselbe Link funktioniert kein zweites Mal.
- [ ] Zeile auswählen, **Geprüft**.
- [ ] **Export und Bestätigung** öffnen und CSV-Datei erstellen.
- [ ] CSV mit der Beispieldatei aus dem Playtomic Manager vergleichen: gleiche Spalten, gleiche Reihenfolge.
- [ ] **In Playtomic eingetragen** klicken. Die Freischaltungs-Mail kommt genau einmal an.
- [ ] Alles auch einmal am Handy ausprobieren.

15 erfundene Anmeldungen legst du über **Einrichtung > Testdaten anlegen** an.

## 6. Echter Start

1. Kläre zuerst die Punkte in [RECHTLICHES.md](RECHTLICHES.md).
2. Lösche Testdaten und deine Probe-Anmeldungen.
3. Stelle den **Testmodus** auf „nein“.
4. Gib die Tabelle nur den Mitarbeitern frei, die sie brauchen (Recht „Bearbeiter“). Schalte für das Konto der Halle und für jeden Mitarbeiter die Bestätigung in zwei Schritten ein.

Jeder Mitarbeiter muss beim ersten Klick im Menü einmal die Berechtigung bestätigen. Seine Mails verschickt trotzdem das Hallen-Konto, spätestens nach etwa 5 Minuten.

**Wichtig:** Wer die Tabelle bearbeiten darf, kann auch den Code und alle Daten darin verändern. Gib sie nur Personen, denen du vertraust.

## Mailadresse der Halle liegt nicht bei Google

Nutze `dist/Code-eigene-Absenderadresse.gs` statt `Code.gs`:

1. Im Gmail-Konto der Halle: **Einstellungen > Alle Einstellungen aufrufen > Konten und Import > Senden als > Weitere E-Mail-Adresse hinzufügen**.
2. Zugangsdaten des bisherigen Postfachs eingeben und die Adresse bestätigen.
3. Dieselbe Adresse unter **Mailadresse der Halle** eintragen.

Diese Variante braucht Zugriff auf das ganze Gmail-Konto. Nutze dafür ein eigenes Konto, das nur für Automa da ist.

## Neue Version einspielen

1. Neuen Code in Apps Script einfügen und speichern.
2. **Bereitstellen > Bereitstellungen verwalten**, Stift anklicken, Version **Neue Version**, **Bereitstellen**.

Nicht „Neue Bereitstellung“ wählen, sonst ändert sich die Adresse.

## Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| Menü fehlt | Tabelle neu laden und 10 Sekunden warten |
| Formular ist geschlossen | **Einrichtung > 2. Prüfen** zeigt, was fehlt |
| Formular lädt nicht auf der Website | Zugriff muss auf „Jeder“ stehen. Erlaubt der Website-Baukasten keine Skripte, nutze den direkten Link |
| Web-App meldet fehlende Berechtigung | In Apps Script oben die Zeile mit `@OnlyCurrentDoc` löschen, speichern, **1. Einrichten** erneut ausführen und eine neue Version bereitstellen |
| Mail steht auf „wartet“ | 5 Minuten warten. Kostenlose Konten schaffen 100 Empfänger pro Tag |
| Mail steht auf „unklar“ | Im Ordner „Gesendet“ nachsehen. Automa sendet absichtlich nicht doppelt |
| Mail kam als unzustellbar zurück | Zeile auswählen, **Mail unzustellbar markieren**, dann **Neuen Korrektur-Link erzeugen** und selbst weitergeben |
