# Jarvis Padel

Matchanalyse für vier Spieler. Die Web-App erkennt Personen und Körperpunkte, schlägt Szenen vor und wertet bestätigte Ballwechsel aus. Alle Matchdaten bleiben außerhalb dieses Repositorys. Steven, JB, Lennart und Elia sind auswählbare Namen.

## Start

Node.js 24 und curl installieren. Für die Kommandozeile sind zusätzlich FFmpeg und FFprobe erforderlich.

```sh
node tools/models.mjs
npm test
npm run dev
```

Öffne http://127.0.0.1:5173. Der lokale Testserver simuliert einen einzelnen Benutzer und speichert ausschließlich im Arbeitsspeicher. Nur auf localhost betreiben. Ein Neustart löscht die Testdaten. Die gehostete Version benötigt private Authentifizierung über einen vertrauenswürdigen Proxy, statische ASSETS und einen R2-Bucket BUCKET. Der Proxy muss den Benutzer-Header selbst setzen. Die öffentliche Fassung enthält keine persönliche Hosting-Konfiguration und keine Beispielvideos. Das Installationsskript prüft alle drei Downloads per SHA-256. Lizenzen liegen in dist/client/licenses.

## Vom Video zur Scorecard

- Feste Kamera hinter der Grundlinie, beide Aufschlaglinien und alle Spieler im Bild. Für Meter die vier Linienenden markieren. Erst mit einem kurzen Clip testen.
- Nach dem Scan im Standbild auf eine Person und ihren Namen tippen. Paarung und Datum prüfen. Nach Kreuzungen und Seitenwechseln die Spur im Video kontrollieren.
- Gültigen Aufschlag und Punktende bestätigen. Winner, Druckpunkt, UE und Doppelfehler trennen. Bei unklarer Ursache nur das Team werten. Vollständige Schlagfolgen ermöglichen UE pro Kontakt.
- Unter „Teams, Szenen und Protokoll“ lassen sich Entwürfe austauschen. Erst der Abschluss übernimmt ausreichend belegte Spiele in die Profile. Ein Matchwert beschreibt die Bilanz entscheidender Aktionen. Er ist kein Turnierlevel.

[Arbeitsanleitung für die KI](docs/AI.md) | [Testprotokoll](docs/TESTS.md) | [Methoden, Fachquellen und Videovergleich](dist/client/konzept.html)

## Spielervergleich

Der Matchbericht und die Spielerprofile vergleichen die vier Spieler in einer Tabelle. Die fünf Zeilen zeigen Winner, Druckpunkte, UE je eigenem Kontakt, gewonnene Teampunkte bei eigenem Aufschlag und die Streuung der Scores. Unter „Gesamt“ zählen Winner und Druckpunkte je 100 geklärte Punkte. „Letztes Match“ zeigt die absoluten Werte des jüngsten gewerteten Spiels. Die Namen öffnen die jeweilige Detailansicht. Über „Zahlenbasis“ sind die Stichproben einsehbar.

Die Vergleichswerte sind beschreibend. Sie verändern weder MVP noch Profilrang. Details und Mindestmengen stehen in [der Methodik](dist/client/konzept.html#vergleichswerte). Die Kommandozeile exportiert dieselbe Matchmatrix unter `comparison`.

## Court und Schlusskontrolle

Der Startbildschirm zeigt ein interaktives 3D-Modell, das sich durch Scrollen, horizontales Ziehen oder über die Ansichtsbuttons steuern lässt. Die Beispielspuren stammen aus sechs Sekunden einer [öffentlichen Vereinsaufnahme](https://github.com/sabin74/Padel-Game-Analytics/blob/main/input_sample_video.mp4). Die gestrichelte Ballbahn ist illustrativ. Bei reduzierter Bewegung erfolgt der Wechsel manuell.

Vor dem Abschluss prüft Jarvis den Kontrollstand oder verlangt eine vollständige Sichtprüfung. Die optional eingegebene Punktfolge A/B erkennt auch gleich viele falsch zugeteilte Punkte auf beiden Seiten. Die Oberfläche hebt Lücken im Zeitverlauf hervor. Weitere Informationen in [docs/AI.md](docs/AI.md).

## Code

| Modul | Aufgabe |
| --- | --- |
| dist/client/vision.mjs, tracking.mjs, court.mjs | YOLOX, MediaPipe, Identität und Court-Projektion |
| dist/client/signals.mjs, ball.mjs | Bewegung, Winkel, Audio und mögliche Ballkontakte |
| dist/client/live.mjs | Zeitfilter für Heatmap, Laufweg und Pose |
| dist/client/match.mjs | Validierung, Zurechnung, Rang, Historie und xP |
| dist/client/protocol.mjs, quality.mjs | Import, Replay, Scorecard und Profile |
| dist/server/index.js | Private Videos und versionierte Punktprotokolle |

Die Dateien in dist sind direkt ausführbarer Quellcode. Bei Änderungen am Validator zuerst `node tools/worker.mjs` und dann `npm test` ausführen. Die Tests prüfen, dass der Server denselben Validator nutzt. Keine Videos, Aufnahmen, Exporte, Namenserweiterungen, Zugangsdaten oder Trainingsdaten committen.

## YouTube und Videoanalyse

Unter **Analyse** zwischen **Video auswählen** und **YouTube-Link** wählen. Das Linkfeld akzeptiert einzelne Videos, Kurzlinks, Shorts und Aufzeichnungen von Livestreams. Beim Öffnen lädt der YouTube-Player. Ohne Zugriff auf Videobilder ist eine manuelle, getrennte Gastwertung samt JSON-Export möglich. Die Gastwertung vor dem Schließen sichern.

Für freigegebene Inhalte am Desktop den Link in einem eigenen Tab öffnen, das Video im Vollbild pausieren und in Jarvis genau diesen Tab freigeben. Die Vorschau prüfen, Aufnahme starten und in Echtzeit abspielen. Die Aufnahme umfasst das gesamte Tab-Bild ohne Ton. Nach dem Stoppen lässt sich die MP4 lokal sichern oder in der regulären Analyse prüfen. Die Aufnahme stoppt bei etwa 1,8 GB oder knapp drei Stunden. Je nach Browser und Gerätespeicher können kürzere Grenzen gelten. Auf dem Handy oder bei blockierter Einbettung die Originaldatei verwenden. Es gibt keinen serverseitigen YouTube-Downloader.

Die Bildmodelle laufen auf dem Gerät mit ONNX Runtime und WebAssembly. Für die Analyse wird kein Sprachmodell aufgerufen. Vor der Verarbeitung speichert die gehostete Version das Video privat. Siehe [Prüfung der zeitlichen Schlagerkennung](docs/TESTS.md#padeltracker100).
