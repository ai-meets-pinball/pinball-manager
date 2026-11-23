# Handbuch-Lauf: Charge 1a per Skript umwandeln — Plan

Stand 2026-11-22. Status: **abgelöst** durch
[2026-11-22-handbuch-lauf-admin-design.md](2026-11-22-handbuch-lauf-admin-design.md)
— das Skript (1.92) ist in 1.93 durch die Admin-Seite ersetzt und entfernt.
Stufe 1 und die E2E-Probe (Stufe 2) liefen wie unten beschrieben.

## Ziel

Die 96 Handbücher aus `input/manuals/_lauf-1.csv` nacheinander in öffentliche
Faktentabellen am Modell umwandeln — mit Claude genau (Sonnet), **höchstens
$50**, ohne 96-mal durch das Formular zu klicken.

## Befund (nur gelesen)

- **Die App-Route bricht auf Vercel nach 300 s ab** (`maxDuration = 300` in
  `api/modelle/[modelId]/extract-manual`). Sonnet brauchte für Twilight Zone
  348 s und für LOTR 596 s — größere Handbücher scheitern in Production also
  auch beim Klicken. (Eigener offener Punkt, siehe unten.)
- **Die Extraktion läuft ohne Next.js:** `extractManualFactsStream` hat keine
  `server-only`-/`next/*`-Importe; die Integrationstests rufen sie schon aus
  Vitest auf.
- **Kein Token-Verbrauch nach außen:** der Anthropic-Adapter schreibt `in=… out=…`
  nur ins Log; `generateJson` gibt ihn nicht zurück. Ohne diese Zahl gibt es
  keine echte Kostenbremse.
- **Familien:** `upsertModelKnowledge` aktualisiert Franks Eintrag, wenn er an
  einer baugleichen Edition (gleiche `opdb_machine_ref`) hängt. Geprüft: im
  ersten Lauf teilt sich keine Familie zwei Dokumente, und keine hat schon einen
  Eintrag. Das Skript prüft es trotzdem vor jedem Dokument.
- **Preise** (Claude-API-Referenz): Sonnet 5 $2 / $10 je Million Tokens ein /
  aus. Gemessen: ≈ $0,0098/Seite mit Text-Layer, ≈ $0,006/Seite beim Scan.

## Entscheidung: lokal statt über die App

Ein Skript auf Franks Rechner ruft **dieselbe Pipeline** auf wie die Route
(`extractManualFactsStream` → Pakete → Sonnet → Dubletten-Regel →
`upsertModelKnowledge`) und schreibt in die produktive DB. Vorteile: kein
300-s-Limit, kein Umweg über den privaten Blob-Store (das PDF bleibt nur im
Speicher, wie beim kleinen Upload), eine echte Kostenbremse. Nachteil: es
umgeht die Route — also auch `darfKi`. Das ist hier gewollt (Betreiber-Werkzeug,
läuft nur mit Franks Schlüssel und DB-Zugang), muss aber sichtbar sein.

Die Copyright-Leitplanken bleiben: Bestätigung der Rechte als ausdrücklicher
Schalter (`--rechte-bestaetigt`), das PDF wird nicht hochgeladen oder
gespeichert, nur die Fakten landen in der DB.

## Änderungen im Repo

1. **Verbrauch durch die KI-Schnittstelle reichen** (`lib/ai/generate.ts`,
   `lib/ai/anthropic.ts`): das Ergebnis von `generateJson` bekommt
   `nutzung?: { eingabe: number; ausgabe: number }` aus `response.usage`.
   Ollama/MLX lassen es leer. Test über den Skript-Adapter.
2. **Verbrauch je Lauf summieren** (`lib/manual-extract.ts`): das `done`-Event
   trägt `nutzung` (Summe über alle Pakete, auch den Sonnet-Nachlauf bei
   „auto"). Der Browser ignoriert das Feld. Integrationstest: zwei Pakete →
   Summe im `done`.
3. **Reine Regel `lib/lauf-budget.ts`** (Vitest): `kostenUsd(nutzung)` aus der
   Preistabelle (Quelle im Kommentar) und `darfWeiter({ bisher, schaetzung,
   grenze })` — weiter nur, wenn `bisher + 1,25 × schaetzung ≤ grenze`
   (25 % Luft, weil die Schätzung je Seite aus nur zwei Handbüchern stammt).
4. **Skript `scripts/handbuch-lauf.mts`** (`npm run handbuch:lauf`), Muster wie
   `storage-umzug.mts`:
   - liest `_lauf-1.csv` (Reihenfolge) und `_katalog.csv` (`model_id`);
   - **ohne `--apply`: Vorschau** — Ziel-DB (nur Host), Nutzer, je Zeile Modell,
     Familien-Prüfung, Schätzung, Summe; keine KI, kein Schreiben;
   - **mit `--apply --rechte-bestaetigt --nutzer <E-Mail> [--max-usd 50]`:**
     nacheinander (eine KI-Anfrage zur Zeit, keine parallelen DB-Salven):
     Familien-Prüfung → Budget-Prüfung → PDF lesen → Extraktion mit
     `provider: "anthropic"`, `visibility: "oeffentlich"` → **sofort** in
     `_lauf-1.csv` `erledigt` (Datum), `echte_kosten_usd` und bei Bedarf
     `fehler` schreiben. Neu starten setzt dort fort, wo `erledigt` leer ist;
   - hält an bei: Budget erreicht, Abbruch (Strg-C nach dem laufenden
     Dokument), zwei Fehlern in Folge (z. B. Schlüssel/Guthaben);
   - druckt zu Beginn die Ziel-DB (Host) und am Ende eine Bilanz (Dokumente,
     Tabellen, echte Kosten gegen Schätzung).

Kein neues Paket (`tsx`, `dotenv`, `postgres` sind da).

## Probe auf der E2E-DB (Stufe 2)

Mit `DATABASE_URL=$E2E_DATABASE_URL`, zwei kleinen Dokumenten aus der Liste,
an einem Test-Modell. Geprüft wird:
- Einträge entstehen öffentlich, am Modell, mit Tabellen; keine Dubletten;
- `_lauf-1.csv` (Kopie im Scratchpad, nicht das Original) wird nachgeführt;
- echte Kosten stimmen mit der Konsole (`[ai:anthropic] in=… out=…`) überein;
- `--max-usd 0.3` hält vor dem zweiten Dokument an; Neustart setzt fort;
- die Familien-Prüfung überspringt ein Dokument, dessen Familie schon einen
  Eintrag hat.
Kosten der Probe: unter $1.

## Vorschau in Production (Stufe 3) und go (Stufe 4)

Vorschau ohne `--apply` gegen die produktive DB → Frank sieht Liste, Summe,
Familien-Treffer → **go** → Lauf mit `--max-usd 50`. **Den bezahlten Lauf
gegen Production startet nur Frank selbst** (Frank, 2026-11-22) — Claude
bereitet Vorschau und Befehl vor, führt `--apply` gegen Production aber nie
aus. Voraussetzung: 1.91 ist
deployt (sonst sieht die App die neuen Einträge, aber Neu-Auswertungen aus dem
Browser hätten keine Dubletten-Regel). Laufzeit grob 96 × 3–10 min ≈ 6–12 h;
der Lauf kann jederzeit angehalten und fortgesetzt werden.

## Nicht im Umfang

- Charge 1b/2/3 (gleiches Skript, eigene Liste, eigene Freigabe).
- **Batch-API** (halber Preis, $1 / $5): würde $50 etwa doppelt so weit tragen,
  braucht aber einen asynchronen Weg durch die KI-Schnittstelle (Antwort bis
  zu 24 h später). Lohnt sich ab Charge 2/3 — eigene Entscheidung.
- Das 300-s-Limit der Route (Vercel erlaubt mehr; eigene Entscheidung, weil es
  Kosten und Timeouts der Funktion betrifft).
- PDFs über 50 MB, die 4 unklaren Handbücher, Averells private Einträge.

## Rückweg

Jeder Eintrag ist ein normaler Wissenseintrag von Frank mit Revision
„Neu extrahiert/importiert" — einzeln in der App löschbar oder auf privat
stellbar. Für den ganzen Lauf: die Modell-IDs stehen in `_lauf-1.csv`; ein
`DELETE … WHERE created_by = Frank AND typ = 'handbuch_fakten' AND model_id IN
(…) AND created_at >= Laufbeginn` wäre der Sammel-Rückweg (nur nach Vorschau).
