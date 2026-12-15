# Messprotokoll vom 14. Dezember 2026

## Drei durchgehende Sequenzen

Zwei Läufe pro Ausschnitt mit denselben Parametern auf derselben CPU. result.json und poses.json wurden paarweise per SHA-256 verglichen. Alle drei Paare identisch. Verglichen wurde die Messung vor der Eingrenzung auf aktive Spielzeit. Keine Eingabemedien in diesem Repository.

| Quelle | Dauer | Frames mit allen vier Fußpunkten | Fußpunkte beobachtet | Torso sichtbar | Innerhalb 5 px |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Mailand, rally.mp4](https://github.com/AmjadAbu-Arish/PadelSense/tree/main/datasets/sample_videos) | 12,95 s | 51/52 | 207/208 | 203/208 | 11/12 |
| [Katar, rally2.mp4](https://github.com/AmjadAbu-Arish/PadelSense/tree/main/datasets/sample_videos) | 18,375 s | 71/74 | 293/296 | 288/296 | 12/12 |
| [Vereinsaufnahme, padel_exemplo.mp4](https://github.com/gabriel-dvc/Padel-Vision-Analytics/blob/main/padel_exemplo.mp4) | erste 20 s | 64/80 | 303/320 | 187/320 | 10/11 |

Die Dateien lokal unter private/ als rally.mp4, rally2.mp4 und br.mp4 ablegen. Nach `node tools/models.mjs` mit `sh tools/repeat.sh private` reproduzieren. Testkalibrierungen in tests/courts sind manuell geschätzt, die Vereinsaufnahme hat keine metrische Kalibrierung. Referenzen in tests/footpoints.json sind manuell geschätzte Fußmitten im 320 × 180 Referenzbild, jeweils nach Spurnummer. Mailand bei 1, 8, 11 Sekunden, Katar bei 1, 10, 17 und Verein bei 1, 9, 16. Ein abgeschnittener Fuß ist ausgenommen. 33 von 35 lagen innerhalb 5 px und 35 von 35 innerhalb 10 px. Torso bedeutet beide Schultern und Hüften mit Mindestkonfidenz 76/100. Diese Abdeckung misst weder die Identität über einen Seitenwechsel noch die Winkelgenauigkeit.

**Prüfung der Szenenvorschläge am Original**

- Mailand, P4 bei 8,08 s. Sichtbare Überkopfbewegung um 7,96–8,04 s. P1 bei 2,42 und 2,73 s. Nur eine Schlagbewegung um 2,60–2,68 s erkennbar. Doppelmeldung.
- Katar, P4 bei 1,40 s. Bereitschaft ohne erkennbaren Treffer. P2 bei 10,77 s zeigt um 10,6–10,8 s eine passende Aushol- und Schlagbewegung.
- Verein bei 17,25 s. Bereitschaft ohne belegbaren Schlag. Fehlalarm.

Die ausgewählten Szenen sind keine zufällige Stichprobe. Kein belastbarer Prozentwert für die Schlagklassifikation, UE, MVP oder Balltempo. Deshalb bestätigen Menschen oder eine Sichtprüfung am Original das Punktprotokoll vor Abschluss.

## Drei YouTube-Spiele

Volle Streams waren für die Analyse nicht erreichbar. Pro Video 27 Vorschaubilder im Abstand von 10 s zweimal durch die Personenerkennung geschickt. Alle Ergebnisse wiederholbar. Keine Zeitreihen aus den Einzelbildern berechnet. In je drei Bildern vier Fußpunkte von Hand geschätzt und höchstens einmal innerhalb 10 px bei 320 × 180 zugeordnet.

| Quelle | geprüfte Sekunden | Treffer | weitere Detektionen |
| --- | --- | ---: | ---: |
| [Club](https://www.youtube.com/watch?v=-s3-1A43UYg&t=360s) | 360, 370, 400 | 5/12 | 3 |
| [Paris](https://www.youtube.com/watch?v=rZiCw3NHmhA&t=190s) | 190, 200, 210 | 11/12 | 0 |
| [Barcelona](https://www.youtube.com/watch?v=oHkT5eQfdgY&t=180s) | 180, 190, 210 | 6/12 | 2 |

tests/youtube.json enthält IDs, Startzeiten und Referenzen. Je Quelle 27 RGBA-Rohbilder in zeitlicher Reihenfolge als club.rgba, paris.rgba, bcn.rgba unter private/ bereitstellen. Zweimal `node tools/stills.mjs private private/yt1.json` mit unterschiedlichem Ausgabepfad (yt1.json, yt2.json) ausführen. `node tools/compare.mjs private` prüft zusammen mit den Videoläufen beide Ergebnisse. Komprimierte Vorschaubilder sind für eine Matchwertung ungeeignet.

## Nächste Validierung

Ein längeres Doppel mit fester Kamera, mehreren Seitenwechseln, Pausen und zweiten Aufschlägen unabhängig annotieren. Punktgrenzen, Identitätswechsel und Verwechslungen zwischen Winner, UE und erzwungenem Fehler getrennt auswerten. Vor einer Aussage zur Güte der xP-Prognose spätere Spiele strikt als Testdaten zurückhalten. Die Softwaretests mit `npm test` prüfen Rechenregeln und Speicherverhalten unabhängig von der Bilderkennung.

## Nachprüfung von Punktbilanz und Vollständigkeit

- 100 deterministische Testspiele mit jeweils 100 synthetischen Punkten aus allen fünf Ursachen. Eine unabhängige Zählung überprüft Teamgewinne, individuelle Nettobilanz und aktive Sekunden. Die Tests simulieren Protokolle und erlauben keine Aussage zur Trefferquote der Videoerkennung.
- Im Browser wurde ein Testspiel mit 12 zu 12 Punkten bei eingegebenen 13 zu 11 blockiert und nach korrekter Kontrolle freigegeben. Bei zwei gegenläufigen Fehlzuordnungen kann der Endstand gleich bleiben. Eine separate A/B-Folge prüft auch die Reihenfolge.
- Die archivierten Ausgaben der drei kurzen Testclips wurden erneut geprüft. Aus 13, 18 und 1 Vorschlägen wurden 12, 14 und 1 Prüfstellen. Dazu gehören die beiden Hinweise in Mailand bei 2,42 und 2,73 s, die jetzt zusammen angezeigt werden. Das betrifft nur benachbarte Hinweise desselben Spielers innerhalb von 400 ms in einer Lücke. Bestätigte Punkte werden nie zusammengefasst. Auch Abschnitte ohne Vorschlag bleiben anwählbar.
- Serverseitige Tests prüfen abweichende Videolänge beim Speichern, zwischenzeitlich geänderte Aufstellungen und falsche Kontrollstände. Die Längenangabe stammt vom Analysegerät und wird für neue Aufnahmen gespeichert. Älteren Aufnahmen kann diese Angabe fehlen.
- 3D-Kamera auf vier Fensterformaten mit 101 Scrollpositionen und zwölf Drehwinkeln auf sichtbare Spielfeldecken getestet. Browserprüfung auf Desktop und bei 375, 390 und 520 px Breite.

## Spielervergleich

Die Tests in `tests/comparison.test.mjs` prüfen unter anderem die Trennung von Winner und Druckpunkt, Doppelfehler, fehlende Kontakte, fehlende Aufschläger, Schwellenwerte, Gleichstände und die Gewichtung von Matches unterschiedlicher Länge. Visuell wurden Desktop und mobile Fenster mit 320, 375 und 390 Pixeln Breite geprüft. Die isolierten Browser-Testansichten verwendeten synthetische Spiele und sind kein Bestandteil der Website oder der Spielerhistorie.

## PadelTracker100

Quelle für die abgeleiteten Messwerte und die Parameterauswahl ist [Bada-Nerín et al., PadelTracker100 v2](https://doi.org/10.5281/zenodo.17020011), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Methodik der Autoren](https://doi.org/10.1016/j.dib.2026.112546). Die Originaldateien bleiben außerhalb des Projekts.

```sh
mkdir -p private/pt100
curl -fL 'https://zenodo.org/records/17020011/files/labels.zip?download=1' -o private/pt100/labels.zip
echo '8f8e6ab3fd520c7bbeae9eff9b396265  private/pt100/labels.zip' | md5sum -c -
unzip -o private/pt100/labels.zip -d private/pt100
node tools/tracker100.mjs private/pt100 M
node tools/tracker100.mjs private/pt100 F
```

Der Test nutzt die mit Schlagklassen versehenen 40.135 Bilder. Zuordnung über Dateinamen, einschließlich der 65 fehlenden Bildnummern in FinalM. Als Ereignis gilt ein zusammenhängender Bereich identischer positiver Schlagklasse. Fehlende Zeilen unterbrechen den Bereich. Jede Phase erhält höchstens einen Treffer. Weitere Hinweise innerhalb derselben Phase zählen als Fehlvorschläge. Außerhalb beschrifteter Bilder findet keine Wertung statt.

Wir verwenden die annotierten Ballzentren und sichtbaren Gelenke mit vier Stichproben pro Sekunde aus 30 Bildern pro Sekunde. Eine einfache Zuordnung verbindet benachbarte Hüftpositionen. Die Klasse geht ausschließlich in die Referenz ein. Verglichen wird die bisherige Logik mit der neuen, jeweils ohne Ton. Für die Parameterauswahl in FinalM wurden die Schwellen für Handbewegung und Überkopfbewegung variiert. FinalF blieb bis nach der Auswahl separat.

| Ausschnitt | Methode | Treffer | Fehlvorschläge | Übersehen | Präzision | Erkennungsrate | F1 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Herren, Abstimmung | Bisher | 226 | 151 | 249 | 59,95 % | 47,58 % | 53,05 % |
| Herren, Abstimmung | pt100-v1 | 261 | 100 | 214 | 72,30 % | 54,95 % | 62,44 % |
| Damen, Test | Bisher | 213 | 83 | 249 | 71,96 % | 46,10 % | 56,20 % |
| Damen, Test | pt100-v1 | 222 | 69 | 240 | 76,29 % | 48,05 % | 58,96 % |

Gemessen wird die zeitliche Übereinstimmung mit markierten Schlagphasen aus zwei Profifinals bei vorgegebenen Eingabepositionen. Die Ergebnisse belegen keine Genauigkeit der Bilderkennung, Identität, Schlagklasse, des Kontaktframes, der Fehlerursache oder des MVP. Fehlende Kontakte bleiben ein wesentlicher Unsicherheitsfaktor. Das Programm verwendet eine abgeleitete Regel, keine neu trainierten Modellgewichte.

## Kurzer Test mit Bilddaten

Die ersten 14 Sekunden der [PadelVic-Hauptkamera](https://github.com/UPC-ViRVIG/PadelVic) wurden für einen separaten Forschungstest auf 1280 × 692 und 25 Bilder pro Sekunde verkleinert. Bei manueller Kalibrierung mit den normierten Linienenden [[0.333,0.389],[0.669,0.387],[0.171,0.755],[0.832,0.759]] lieferten zwei Durchgänge identische JSON-Dateien. Die vier Spuren lieferten in 40, 31, 54 und 49 von 56 Messbildern verwertbare Fußpositionen. In 13 Messbildern lagen alle vier gleichzeitig vor. Der Algorithmus markierte eine Prüfstelle bei 5 s. Das ist eine Kontrolle der Wiederholbarkeit und Abdeckung. Fehlerklassen und richtige Identität über das ganze Spiel wurden damit nicht geprüft.
