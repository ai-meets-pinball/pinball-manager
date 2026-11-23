# Handbuch-Lauf in der Admin-Oberfläche (nur localhost)

Stand 2026-11-22. Baut auf [2026-11-22-handbuch-lauf-design.md](2026-11-22-handbuch-lauf-design.md)
(Lauf-Skript, Version 1.92) auf und ersetzt dessen Bedienung über die Kommandozeile.

## Absicht

Frank will den Bestand seiner Handbuch-Sammlung (`input/manuals/`, 431 umwandelbare
Dokumente laut `_katalog.csv`) nach und nach in Faktentabellen am Modell umwandeln —
und das **aus der Admin-Oberfläche heraus** steuern statt mit Terminal-Befehlen:
auswählen, Kosten sehen, starten, zusehen, anhalten, später weitermachen.

Die Umwandlung kostet echtes Geld (Claude Sonnet). **Den bezahlten Lauf startet nur
Frank** — der Klick auf der Seite ist dieser Auslöser. Claude baut und probt, löst
aber nie selbst einen bezahlten Lauf gegen Production aus.

## Ziele

- Eine Admin-Seite **„Handbuch-Lauf"**, die es **nur gibt, wenn die App lokal mit
  `npm run dev` läuft** (Frank, 2026-11-22). Auf Vercel existiert sie nicht.
- **Auswahl aus dem ganzen Katalog** mit Filtern (Hersteller, Generation, Jahr, Art,
  Scan/Text, Status, „nur Modelle mit Maschinen in der App", Titelsuche) und
  **Mehrfachauswahl** (Häkchen je Zeile, „alle gefilterten auswählen"). Die
  Chargen 1a/1b/2/3 sind nur noch voreingestellte Filter (Frank, 2026-11-22).
- Vor dem Start sichtbar: Anzahl, Seiten, geschätzte Kosten der Auswahl und die
  **Kostengrenze als Gesamtsumme** (siehe „Entschieden").
- Während des Laufs: was gerade läuft (Handbuch, Paket, Dauer), was ausgegeben ist,
  was wartet; **„Nach diesem Handbuch anhalten"**.
- **Während eines Laufs weitere Handbücher dazunehmen** — sie hängen sich hinten an
  (Frank, 2026-11-22).
- Ergebnis je Zeile (Tabellen und Zeilenzahlen, echte Kosten) mit Link zur
  Modellseite; Fehler je Zeile mit Grund und **einzeln wiederholbar**.

## Nicht-Ziele

- Bedienung über die Live-Seite auf Vercel (dort fehlen die PDFs, und eine Funktion
  bricht nach 300 s ab — große Handbücher brauchen 6–10 min).
- Hochladen von PDFs über den Browser; die Seite liest direkt aus `input/manuals/`.
- Anthropic Batch API, Parallelbetrieb (es läuft immer genau ein Handbuch), mehrere
  Dokumente je Modell, PDFs über 50 MB, Bearbeiten der Katalogdaten in der Seite,
  Löschen oder Zurückdrehen erzeugter Einträge.

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)

- Eine Grenze, die stillschweigend gerissen wird, oder Kosten, die nur geschätzt
  statt gemessen gebucht werden, obwohl Claude den Verbrauch gemeldet hat.
- Ein PDF, das irgendwo abgelegt wird (Copyright-Pipeline, CLAUDE.md §3): das PDF
  wird von der Platte gelesen, geht in den Speicher, nur Fakten werden gespeichert.
- Die Seite oder ihre Server-Aktionen sind auf Vercel erreichbar.
- Ein Modell bekommt einen zweiten Eintrag, obwohl seine Familie schon Fakten hat,
  oder Averells private Einträge werden überschrieben.

## Randbedingungen

- **Nur Super-Admin** (Guard im Admin-Layout) **und nur `NODE_ENV === "development"`**:
  Seite, Route und Aktionen antworten sonst mit `notFound()`; der Menüpunkt in
  `admin-nav.tsx` erscheint nur im Dev-Betrieb.
- **Ziel-DB** ist, worauf `.env.local` zeigt — heute Production. Die Seite zeigt den
  DB-Host gut sichtbar oben an (ohne Zugangsdaten).
- **Dieselbe Pipeline** wie Route und Skript: `extractManualFactsStream` mit
  `provider: "anthropic"`, `visibility: "oeffentlich"`, Ziel
  `{ machineId: null, modelId, hersteller, modell }`, `userId` = angemeldeter
  Super-Admin. Die Rechtebestätigung ist ein Pflicht-Häkchen auf der Seite vor dem
  Start (wie „Handbuch auswerten" in der App).
- **Regeln in reine Module, I/O ruft sie** (CLAUDE.md): Kostenbremse, „ist diese
  Zeile wählbar und warum nicht", Katalog lesen/schreiben als reine Funktionen mit
  Vitest; der Runner und die Seite rufen sie.
- Next.js 16 — vor dem Bau die passenden Guides in `node_modules/next/dist/docs/` lesen.
- Eine Abfrage-Salve gegen den Supabase-Pooler hängt (Memory „DB-Pool"): Generationen
  und Familien-Treffer in wenigen Sammelabfragen laden, nicht 431 parallel.

## Entschieden

- **Quelle der Auswahl ist `input/manuals/_katalog.csv`** (Frank: aus dem ganzen
  Katalog wählen). Generation kommt aus der App (`model_id` → `machine_models` →
  `generations.name`), alles andere aus dem Katalog.
- **Wählbar** ist eine Zeile mit Charge (1a/1b/2/3), Umwandlung `offen` und ohne
  Familien-Eintrag in der DB. Alles andere bleibt sichtbar, aber ausgegraut, mit
  Grund: „hat schon Fakten (Familie)", „über 50 MB", „übersprungen: Schaltplan" usw.
  Der Familien-Treffer wird live aus der DB geprüft, nicht aus dem Katalog — er kann
  sich seit dem Katalog geändert haben.
- **Fortschritt wird nach jedem Handbuch in den Katalog geschrieben**: `umwandlung`
  (`erledigt` oder `Fehler: …`), `datum_umwandlung`, `kosten_usd`; atomar (Kopie,
  dann umbenennen). Der Katalog ist damit der Stand, an dem ein späterer Lauf
  weitermacht.
- **Die Grenze gilt für die Gesamtsumme, nicht je Start** (Frank, 2026-11-22):
  „ausgegeben" = Summe aller `kosten_usd` im Katalog. Anhalten, neu starten oder
  ein Neustart von `npm run dev` setzen nichts zurück. Die Grenze (Vorgabe $50)
  lässt sich auf der Seite anheben; sie wird mit dem Katalog gespeichert (z. B. in
  einer kleinen Datei daneben), damit sie einen Neustart übersteht.
- **Das Kommandozeilen-Skript entfällt** (Frank, 2026-11-22):
  `scripts/handbuch-lauf.mts`, das npm-Skript `handbuch:lauf` und
  `input/manuals/_lauf-1.csv` werden entfernt; Charge 1a ist der Filter „Charge 1a".
  Es gibt danach genau einen Weg, einen bezahlten Lauf zu starten: die Seite.

## Meine Entscheidungen (Claude — bitte prüfen)

- **Der Runner läuft im Dev-Server-Prozess**, eine Instanz auf `globalThis` (übersteht
  Hot-Reload). Die Warteschlange liegt im Speicher. Endet `npm run dev`, endet der
  Lauf nach dem laufenden Paket nicht sauber — Erledigtes steht aber schon im
  Katalog; neu starten heißt: Filter „offen", auswählen, starten. Der Lauf läuft
  weiter, wenn der Browser-Tab zu ist.
- **Die Seite fragt den Stand alle ~2 s ab** (Polling), statt einen Event-Stream zu
  halten — einfacher und robust gegen Tab-Wechsel.
- **Familien-Eintrag zählt von jedem Nutzer, jeder Sichtbarkeit** — nicht nur
  Franks eigene (so prüfen Skript und `upsertModelKnowledge` heute). Sonst bekäme
  z. B. T2 neben Averells privatem Eintrag einen zweiten, öffentlichen. Grund in
  der Zeile: „hat schon Fakten (Averell Lee, privat)". Averells sechs Modelle
  stehen im Katalog ohnehin auf `vorhanden in der App (privat)`.
- **Die Kostenbremse kalibriert sich**: Schätzung des nächsten Handbuchs ×
  max(1, Σ Ist ÷ Σ Schätzung) × 1,25 — gerechnet über **alle Katalogzeilen mit
  echten Kosten**, nicht nur den laufenden Lauf; damit stimmen auch die Summe der
  Auswahl und „reicht für ≈ N" schon vor dem Start. Solange noch keine Zeile echte
  Kosten hat, Faktor 1 und ein Hinweis an der Summe: „bei kleinen
  Operator-Handbüchern bisher 2–4× höher" (E2E-Probe: Fireball $0,13 statt $0,06,
  Gorgar $0,26 statt $0,07).
- **Zeilen mit `Fehler: …` sind wieder wählbar**, auch nach einem Neustart.
- Die **E2E-Probe** schreibt in eine Kopie des Katalogs (Pfad per Umgebungsvariable,
  Vorgabe `input/manuals/_katalog.csv`).
- **Wartende Zeilen lassen sich aus der Warteschlange nehmen**; die laufende nicht.
- **Fehler** werden gebucht (der gemeldete Verbrauch zählt) und stoppen den Lauf nach
  zwei in Folge, wie im Skript.

## Dem Bauenden überlassen

- Komponentenschnitt, Namen (Glossar CONTEXT.md beachten), Layout im Stil der
  bestehenden Admin-Seiten (Memory „Admin-UX": Zeilen mit Icon-Aktionen, Gesperrtes
  ausgegraut mit Grund).
- Ob Server-Aktionen oder ein Route-Handler den Stand liefern.
- Wie die Seite mit einer Katalogdatei umgeht, die Frank währenddessen in einem
  anderen Programm offen hat (mindestens: beim Schreiben nicht Zeilen verlieren).

## Prüfung

- Vitest für die reinen Teile: Wählbarkeit mit Grund, Katalog lesen/schreiben
  (Semikolon, CRLF, unverändert durchgereichte Spalten), Kalibrierung der Bremse.
- Probe gegen die E2E-DB (zwei kleine Handbücher, < $0,50, **erst nach Franks go**):
  auswählen, starten, ein drittes während des Laufs dazunehmen, anhalten, Budget-Halt,
  Fehler wiederholen, Katalog danach richtig fortgeschrieben, Einträge öffentlich am
  Modell, kein PDF irgendwo abgelegt.
- `npm run build`: die Seite ist im Production-Build nicht erreichbar.
