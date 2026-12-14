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
