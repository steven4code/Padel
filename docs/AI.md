# Ein Match für Jarvis auswerten

## Auftrag und Grenzen

Nutze das Originalvideo oder den Export desselben Spiels. Ein Website-Link allein enthält keinen Videostream. Ohne zugängliche Datei oder bestätigtes Protokoll gezielt danach fragen. Bei Lücken immer das geprüfte Intervall angeben. Ohne vollständiges Spiel keine Matchaussagen hochrechnen. Alle Ausgaben unter out/ oder private/ halten. Eine Auswertung ist kein Anlass, Medien oder Protokolle an Git zu übertragen.

## Aufnahme und Zuordnung

```sh
node tools/models.mjs
npm test
node tools/scan.mjs private/match.mp4 out private/court.json
node tools/seed.mjs private/match.mp4 out
```

Vorab Auflösung, Bildrate, Schnitte und Rotation mit ffprobe prüfen. Das CLI erwartet aufrecht gespeicherte Bilder. Court ist ein Array aus vier normierten [x,y]-Paaren der Aufschlaglinienenden, Ursprung links oben. Reihenfolge fern links, fern rechts, nah links, nah rechts. Ohne verlässliche Kalibrierung das letzte Argument weglassen. `- 30` an dessen Stelle prüft nur die ersten 30 Sekunden, ohne Import für das ganze Video. Die nummerierte Ansicht braucht FFmpeg mit drawtext.

Zeige out/seed.jpg privat. Frage bei fehlender Zuordnung in einer Nachricht nach den Nummern für Steven, JB, Lennart und Elia, wer mit wem spielt und ggf. dem Spieldatum. Die Zahl im Bild minus eins ist der Spielerindex. Die Namen stammen vom Nutzer. Keine Gesichtserkennung. Bei fehlenden Spielern, Schnitten, Identitätstausch oder langen Verdeckungen Originalstellen kontrollieren, keine unsicheren Individualwerte freigeben. Die Website ordnet auf dem eigenen Standbild per Klick oder Touch zu. Browser und CLI können anders sortieren.

## Sichtung

Prüfe out/result.json (Spuren, Vorschläge in signals.hints) und out/poses.json am Original. Kontrolliere gegnerischen Kontakt, Richtung, Wände und Rückschlag bis zum toten Ball. Prüfe jede vorgeschlagene Szene und auch Abschnitte ohne Vorschlag. Ab pt100-v1 werden Ballnähe und Körperpunkte auch bei langen Aufnahmen viermal pro Sekunde geprüft. Bei kurzen Clips kann der Ton zusätzliche Hinweise liefern. Eine Ausholbewegung ist kein Kontaktbeweis. Stelle Anfang, Mitte, Ende, Seitenwechsel, strittige Fehler und Erstaufschlagfehler nochmals in Zeitlupe gegenüber. Prüfe die Reihenfolge gegen das sichtbare Scoreboard. Eine Szene mit ungeklärtem Punktgewinner bleibt separat offen. Nicht abschließen.

- Beginn ist der gültige Aufschlag. Beim zweiten Versuch beginnt die Uhr erst an dessen gültigem Kontakt. Keine Pausen, Lets, Wiederholungen, Erstfehler oder Ballholwege erfassen. Ende exklusiv beim toten Ball.
- Winner entscheidet sofort. Bei erzwungenem Fehler muss der vorige Schlag sichtbar Zeit oder Raum nehmen. Der Druckspieler bekommt genau einen erspielten Punkt. Die Gegenseite erhält einen Forced Error. UE nur bei kontrollierbarer Alternative mit ausreichender Zeit. Weder Verlierer noch letzter Kontakt allein belegen UE.
- Schlagwahl anhand der verfügbaren Optionen vor Kontakt bewerten, Ausführung anhand von Balance, Treffpunkt und Flugbahn. Befund kurz mit Zeit und Evidenz begründen. Liegt nur das Ergebnis vor, offen lassen. Keine Radargeschwindigkeit aus einer 2D-Bodenprojektion ableiten.

## Protokoll und Berechnung

Den Website-Export als Basis verwenden oder lokal erzeugen. Schemabeispiel mit fiktiven Daten für einen gültigen zweiten Versuch, kein Messergebnis. Dauer und videoKey aus result.json übernehmen. Für die Historie eindeutige id sowie played als Unix-Millisekunden setzen. roster in Spur-Reihenfolge mit den IDs steven, jb, lennart, elia befüllen.

```json
{
  "version":1,"id":"example","duration":12,"videoKey":"replace-me","final":false,
  "roster":["steven","jb","lennart","elia"],"teams":["A","A","B","B"],
  "points":[{"start":5,"t":8,"fault":2,"serve":2,"server":0,"confirmed":true,
    "win":"A","kind":"forced","actor":2,"by":0,"stroke":"Return",
    "shots":[{"t":5,"i":0,"stroke":"Aufschlag"},{"t":7,"i":2,"stroke":"Return"}]}]
}
```

| kind | actor | Besonderheit |
| --- | --- | --- |
| winner | Punktmacher | Team gewinnt |
| forced | Fehlerverursacher | by ist der Gegner, der Druck erzeugt |
| unforced | Fehlerverursacher | Kein Druckpunkt |
| double | Aufschläger | server gleich actor, serve 2, start null, keine shots |
| unknown | null | Nur bestätigter Teamgewinn |

Zeitangaben in Sekunden. Optional set, stroke, flaw und note gemäß dist/client/match.mjs. speed in km/h erfordert method radar oder 3d und unabhängige Messung. shots nur vollständig und in Reihenfolge, sonst weglassen. Je Punkt wird genau ein Ausgang gewertet. Ein geschätzter Sieger oder eine unbekannte Zeitgrenze ist kein bestätigter Punkt.

```sh
node tools/score.mjs out private/review.json
# optional mit einem JSON-Array früherer abgeschlossener Protokolle
node tools/score.mjs out private/review.json private/history.json
```

Prüfe out/report.json. Teamgewinne müssen zusammen die bestätigten Punkte ergeben. UE pro Kontakt nur für vollständig dokumentierte, geklärte Schlagfolgen, sonst den Nenner explizit als geklärte Ballwechsel kennzeichnen. Rating = 100 × (Winner + Druckpunkte + 4) / (Winner + Druckpunkte + UE + Doppelfehler + 8). Ränge ab 20 geklärten Punkten, mindestens 80 % Ursachenabdeckung und drei gewerteten Aktionen pro Person. Bei Gleichstand kein alleiniger MVP. Form nach dem ersten Wert zu 80 % bisherige Form und 20 % neuer Wert. xP nutzt nur frühere gleiche Paarungen mit mindestens zwei Spielen und 15 Aufschlagpunkten je eingesetztem Aufschläger. Diese Heuristiken sind nicht extern kalibriert.

Gib Stand, Abdeckung, offene Szenen, Spielerrang mit Gründen und Teamvergleich kurz aus. Liefere private/review.json für „Teams, Szenen und Protokoll“ im selben Video. Der Import prüft Zuordnung, Video-ID oder Stichprobenhash und Dauer. Er startet als Entwurf. Das Originalvideo muss separat vorhanden sein. Abschluss erst nach vollständiger Kontrolle. Niemals eine Speicherung behaupten, die nicht überprüft wurde.

## Vollständigkeit vor dem Abschluss

Für Entwürfe bleibt final=false. Ein neuer Abschluss erfordert zusätzlich die Mindestmenge zur Rangberechnung und eine Abschlussprüfung im Feld audit. Bei eigener unabhängiger Zählung beispielsweise `{"mode":"counts","A":12,"B":12,"order":"AABBAABBAABBAABBAABBAABB"}`. order ist optional, ein Buchstabe je Einzelpunkt, einschließlich Doppelfehlern und bekannter Gewinner bei ungeklärter Ursache. A und B sind Rohpunkte, keine Spiele oder Sätze. Eine identische Summe schließt zwei kompensierende Fehler nicht aus.

Fehlt eine unabhängige Zählung, ist `{"mode":"review","checked":true}` nur nach tatsächlich durchgängiger Sichtung zulässig. Keine automatisierte Bestätigung. Bei unklaren oder abgeschnittenen Punkten Entwurf belassen. reviewGaps im Bericht enthält die Bereiche außerhalb bestätigter Ballwechsel. Anfang, Ende, Pausen und stille Abschnitte gehören zur Kontrolle. Neue Importe starten wieder als Entwurf. Die Website fragt die Kontrolle vor dem Abschluss erneut ab.

## Kompakte Viererübersicht

Zeige die vier Spieler als Spalten und die fünf Kategorien als Zeilen. Ordne Score und Rang oberhalb der Kategorien ein. Die Elemente in `comparison.columns` beziehen sich über `index` auf die Spielerposition in `roster`. Verwende die Liste `leaders` der jeweiligen Zeile statt eigener Rangregeln.

- Winner und Druckpunkte im Match als Anzahl ausgeben, im Profil je 100 geklärte Punkte.
- UE-Quote und gewonnene Punkte bei eigenem Aufschlag sind bereits in Prozent angegeben. Bei `partial` die unvollständige Erfassung kenntlich machen und den Nenner nennen. Bei fehlenden Kontakten keine Quote schätzen.
- Bei Konstanz bedeutet eine kleinere Streuung in Scorepunkten gleichmäßigere Leistung. Im Match die drei Abschnitte nach geklärten Punkten unterscheiden, im Profil die letzten drei bis fünf Matchscores. Fehlende Werte offenlassen. Null ist ein Messwert.
- Keinen zusätzlichen Gesamtindex aus den fünf Zeilen bilden. Die Wertung des Matchberichts bleibt maßgeblich.

## Videoquelle und Nachvollziehbarkeit

- Bei YouTube die Verfügbarkeit des Videos prüfen. Der Link öffnet den Player und eine separate manuelle Gastwertung. Diese enthält nur Punktursachen und keine Zeitmarken. Nutze sie weder als vollständiges Matchprotokoll noch zur Berechnung von Laufwegen.
- Für eine Bildanalyse braucht Jarvis eine zugängliche Videodatei. Bei einer erlaubten Tabaufnahme erst die Bilder, die Wiedergabegeschwindigkeit, eingeblendete Werbung, Schnitte und fehlende Abschnitte prüfen. Tabaufnahmen enthalten keinen Ton. Für eigene Matches die Originaldatei bevorzugen.
- Bei Gastspielen niemals die vier Stammspieler zuweisen. Nur bestätigte eigene Matches für das Profil abschließen. Für einen Chat-Bericht möglichst das exportierte Punktprotokoll mit dem geteilten Auswertungscode prüfen. Beschreibe ohne Video keine Technikbefunde aus bloßen Punktzählungen.
- Berichte die Version aus `signals.detector`, falls vorhanden, den untersuchten Zeitraum und den Anteil verwertbarer Messungen. Die Referenzwerte aus `docs/TESTS.md` gelten nur für die dort beschriebenen Annotationen.
