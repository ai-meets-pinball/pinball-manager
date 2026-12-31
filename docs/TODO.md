# TODO / Backlog

Zurückgestellte und offene Bausteine. Der Kern des Datenmodell-Redesigns
(Generation → Modell → Flipper, `knowledge` + Sichtbarkeit, Generation-Resolver,
`repair_faults`, Community-Signale/Ausblenden/Melde-Warnung) ist umgesetzt und
auf `main`. Ebenfalls umgesetzt (08/2026): **Kuratoren-Moderation** (globale
Rolle `kurator`, Verbergen mit Pflicht-Begründung, Seite `/kuratierung`;
Melde-Warnung bleibt rein anzeigend) und **In-Place-Editor + Bearbeitungs-
Verlauf** (`knowledge_revisions`; Neu-Generierung/Import aktualisiert in place —
id und Signale bleiben erhalten).

## Offen: Handbuch-Bestand umwandeln (Stand 2026-11-22)

Franks Handbuch-Sammlung liegt in `input/manuals/` (gitignored — **nie
committen**, urheberrechtlich geschützt). Am 2026-11-22 geordnet, noch nichts
umgewandelt:

- **Ordnung:** `Hersteller/Titel (Jahr)/Art - Variante - Sprache.pdf`, 29
  Hersteller, 401 Spiele; Jahr = erstes Jahr der Spielfamilie (AC/DC LUCI liegt
  bei AC-DC (2012)). Dazu `_duplikate/` (89 SHA-1-gleiche Kopien, alter Pfad
  erhalten), `_defekt/` (21 abgeschnittene/leere PDFs), `_Allgemein/`,
  `_Sonstiges/`. Nichts gelöscht.
- **`_katalog.csv`** (`;`): je Datei neuer + alter Pfad, SHA-1, Hersteller,
  Titel, Art, Seiten, Text/Scan, `model_id` (Abgleich gegen `machine_models`),
  Besitzerzahl, **Charge**, **Umwandlung** (`offen`/`übersprungen`), Datum,
  Kosten — die letzten drei beim Umwandeln nachführen.
  **`_umbenennung-2026-11-22.csv`** ist der Rückweg (alt → neu, SHA-1).
- **Ungeklärt, bewusst liegen gelassen** (Frank): `legacy/Freefall_Manual.pdf`
  (Gottlieb 1974 oder Stern 1981?), `sip_stern/MTLAB1-compressed.pdf`
  (Metallica LE?), `sip_stern/WWE-LE-Manual.pdf` und `WWE-PRO-MAN-1.pdf` (kein
  „WWE Wrestlemania" im Katalog). Ohne Modell, in keiner Charge.

**Umwandeln:** je Modell EIN Dokument (Handbuch vor Operator-Handbuch, Text vor
Scan, mehr Seiten zuerst); Schaltpläne, Regeln, Teilekataloge, Duplikate und
zweite Fassungen nicht. Weg: in der App, Modellseite → „Handbuch auswerten" →
**Claude genau (Sonnet)** — bester Stand aus dem LOTR-Vergleich oben. Gemessen
≈ $0,0098 je Seite mit Text-Layer (LOTR), ≈ $0,006 je Seite beim Scan
(Twilight Zone); die Schätzung je Dokument steht in `_katalog.csv`
(`kosten_schaetzung`).

**Stand Katalog 2026-12-06:** 92 erledigt (5.968 Seiten, $56,27 echt gegen
$46,75 geschätzt, also etwa 20 % darüber), 315 offen plus 11 über 50 MB, 2
Fehler (Bally BMX, Paragon 35 S.). Grenze in `_lauf-grenze.json` steht bei $60
und ist mit $56,97 fast erreicht.

**Wo die Kosten entstehen** (Token-Zählung 2026-12-06, kostenlose
Zähl-Schnittstelle, acht schon umgewandelte Handbücher, `claude-sonnet-5`):

| Art | Eingabe heute | nur Textebene | Eingabe-Anteil an den echten Kosten |
|---|---|---|---|
| Text-PDF (D&D, Transformers, King Kong, LOTR) | 2.760–3.140 Tokens/Seite | 1.360–1.890 Tokens/Seite | 50–64 % |
| Scan (Frontier, Hotdoggin', Medieval Madness, Twilight Zone) | 1.560–1.600 Tokens/Seite | entfällt | 37–60 % |

- *Text-PDFs:* Claude bekommt Text UND Seitenbild. Nur die Textebene zu
  schicken (Weg der lokalen Modelle, `preparePdfForLocalModel` + `textPakete`)
  spart 40–50 % der Eingabe, etwa $0,0027 je Seite, also 24–32 % der
  Gesamtkosten — für die 78 offenen Text-PDFs (10.094 Seiten) rund $27.
  NICHT gemessen: ob die Tabellen ohne Seitenbild gleich gut herauskommen und
  ob mehr Pakete (LOTR 9 statt 2) mehr Ausgabe erzeugen. Das bräuchte einen
  bezahlten Vergleichslauf gegen die E2E-DB.
- *OCR vorab für Scans* (Frage zu baidu/Unlimited-OCR): die Eingabe aller
  offenen Scans (16.413 Seiten) kostet zusammen rund $52 — das ist die
  Obergrenze jeder Ersparnis, denn auch OCR-Text kostet Tokens. Das Werkzeug
  braucht eine NVIDIA-GPU, und Tabellen/Matrizen gingen durch einen
  Zwischenschritt, dessen Fehler Claude nicht mehr sieht. Nicht verfolgt.

| Charge | Was | Dokumente | Seiten | ≈ Kosten |
|---|---|---|---|---|
| **1a** | **Erster Lauf** — Modelle mit Maschinen in der App, die meisten Besitzer zuerst | 96 | 6.587 | **$44** |
| 1b | Rest der Modelle mit Maschinen | 25 | 4.414 | $36 |
| 2 | Weitere mit Text-Layer (moderne Stern/JJP) | 87 | 9.281 | $91 |
| 3 | Legacy-Scans | 212 | 12.287 | $74 |

**Erster Lauf höchstens $50** (Frank, 2026-11-22). Weg seit 1.93: **Admin →
Handbuch-Lauf**, nur lokal mit `npm run dev` (siehe unten) — Filter „Charge 1a",
alle auswählen, umwandeln. Die Grenze gilt für die Gesamtsumme aller
`kosten_usd` im Katalog; Erreichen = Halt. 1a deckt 156 der 180 Besitzer-Zuordnungen in Charge 1.
Nicht in 1a:
- **Modelle, die schon Faktentabellen haben** — nicht neu umwandeln. Im
  Katalog `vorhanden in der App (privat)` (die Spalte heißt so, auch wenn ein
  Teil schon öffentlich ist). Stand Prod 2026-11-22: 18 Einträge, 6 davon
  öffentlich (u. a. LOTR, King Kong Pro); 6 private von Frank → am 2026-11-22
  per SQL auf öffentlich gestellt (nach Vorschau + go); 6 private von Averell Lee (Alien LE/Std,
  Ghostbusters Premium, F-14, Indiana Jones, T2) → seine Entscheidung.
- **11 PDFs über 50 MB** (Grenze der App), z. B. JJP The Hobbit 74 MB — bleiben
  vorerst liegen (Frank). Im Katalog `offen (über 50 MB, erst teilen)`.

**Entschieden (Frank, 2026-11-22):**
- **Sichtbarkeit öffentlich** — beim Auswerten unter „Erweiterte Optionen"
  „öffentlich — alle angemeldeten Nutzer" wählen (Standard ist privat).
- **Spider-Man zusammengefügt:** die 19 englischen Kapitel in Handbuch-
  Reihenfolge zu `Stern/Spider-Man (2007)/Handbuch.pdf` (162 S., 44,5 MB —
  knapp unter der 50-MB-Grenze der App; ohne die deutsche Sec3 und ohne die
  Find-It-In-Front-Fassung mit Umschlag). Die Kapitel bleiben liegen; Rückweg
  = die neue Datei löschen.
- **Dubletten-Regel** (`lib/fakten-dubletten.ts`, Vitest): das Problem war
  größer als gedacht — Sonnet lieferte bei LOTR Spulen, Lampen und Schalter
  aus beiden Paketen fast vollständig doppelt (Spulen 70 Zeilen für 35
  Nummern). Zwei Zeilen sind dieselbe, wenn Schlüsselspalten UND Bezeichnung
  dieselben Wörter tragen (Groß/klein, Satzzeichen, führende Nullen egal, eine
  Fassung darf in der anderen stecken). Auf das gespeicherte LOTR-Ergebnis
  angewandt: Spulen 70 → 35, Schalter 144 → 88, Lampen 153 → 84. Was übrig
  bleibt, sind echte Widersprüche zwischen den Paketen (Schalter 8 einmal
  „Shooter Lane", einmal „Rt. Button"; „POTD" vs. „Paths of the Dead") — die
  bleiben bewusst stehen.
- **Probe Legacy-Scan bestanden** (2026-11-22, E2E-DB, durch die echte Route):
  Bally Twilight Zone, 164 gescannte Seiten, 12,8 MB, Claude genau,
  Sichtbarkeit öffentlich. **348 s, 1 Paket, 257k Tokens ein / 41k aus
  ≈ $0,92** (≈ $0,006 je Seite — Scans sind billiger als das digitale LOTR).
  Spulen 49 (01–28, 37–44, GI 1–5, 8 Flipper-Spulen), Schalter 88 (Matrix +
  D1–D8 + F1–F8), Lampen 64, Sicherungen 26, Regeln 109 (mit Gruppe „A.1 01"),
  Teile 127. Spulentabelle Zeile für Zeile gegen Seite 2 des Scans geprüft:
  Nummer, Funktion, Typ, Treiber-Transistor und Drahtfarbe stimmen alle;
  es fehlen nur die Teilenummern (AE-24-900 …), weil die vorgegebenen
  Spalten keine haben. Keine Dubletten; Eintrag öffentlich; privater Store
  danach leer. → Charge 3 kann wie geplant laufen.

**Noch offen:**
- ~~**Art bei Legacy-Scans** vor Charge 3 per Seite 2–3 prüfen~~ — erledigt
  2026-12-27 für die 111 offenen Zeilen der Charge 3 (99 waren schon
  umgewandelt): Seiten 1–3 angesehen, nur Zaccaria Time Machine ist
  Schaltplan (→ `übersprungen`). 7 PDFs liest pdf-lib nicht (Aladdin's
  Castle, Little Joe, Skill Flight, Family Fun!, Super Nova, Aqualand,
  Chance) — wie Bally BMX und Paragon jetzt `defekt (PDF nicht lesbar …)`,
  auf der Admin-Seite ausgegraut. Sicherung:
  `_katalog-vor-art-pruefung-2026-12-27.csv`.
- **Handbuch-Lauf in der Admin-Oberfläche** (1.93, Design:
  docs/superpowers/specs/2026-11-22-handbuch-lauf-admin-design.md): Seite
  `/admin/handbuch-lauf`, nur im Dev-Betrieb und nur Super-Admin. Auswahl aus
  dem ganzen Katalog (Filter Hersteller, Generation, Jahr, Art, Scan/Text,
  Status, Charge, „nur mit Maschinen"; Kopf-Häkchen = alle gefilterten),
  Kostenbremse auf die Gesamtsumme (Grenze in `_lauf-grenze.json` neben dem
  Katalog, auf der Seite anhebbar), Kalibrierung aus allen erledigten Zeilen,
  Dazunehmen während des Laufs, Anhalten nach dem laufenden Handbuch, Fehler
  einzeln wiederholbar. Fortschritt nach jedem Handbuch in `_katalog.csv`
  (`umwandlung`, `datum_umwandlung`, `kosten_usd`). Den bezahlten Lauf gegen
  Production startet nur Frank. Das Kommandozeilen-Skript aus 1.92 ist
  entfernt. **E2E-Probe der Seite bestanden** (2026-11-22, $0,27, ein KI-Aufruf,
  Katalog-Kopie im Scratchpad): Blackout (12 S.) umgewandelt — $0,27 statt
  geschätzter $0,07, Faktor danach 3,86; Black Knight während des Laufs
  dazugenommen, „Nach diesem Handbuch anhalten" hielt danach, Black Knight aus
  der Warteschlange genommen; fehlende Datei → „Fehler: Datei fehlt", $0,00,
  Knopf „nochmal"; Grenze $0,32 → Budget-Halt ohne KI-Aufruf. In der Kopie
  änderten sich genau die zwei Zeilen; Eintrag öffentlich am Modell; kein PDF
  abgelegt. Danach kann Frank auf der Seite gegen Production selbst starten.
  Hintergrund der Kalibrierung: E2E-Probe des Skripts (2026-11-22, $0,39) —
  Fireball (10 S.) $0,13 statt $0,06, Gorgar (12 S.) $0,26 statt $0,07; kleine
  Operator-Handbücher sind fast nur Tabellen, die Ausgabe-Tokens dominieren.

## Umgesetzt 12/2026 (Stand 2026-12-09)

- **Sicherheits-Updates der Abhängigkeiten** (claudmin-Bericht 2026-12-09, 2.08).
  - *Angehoben:* next + eslint-config-next 16.3.5 → 16.5.1, zod 4.4.3 → 4.6.7,
    vitest 4.1.10 → 4.1.12, @vercel/blob 2.8.2 → 2.9.0, better-auth 1.6.23 →
    1.6.35 (2.08); dazu `npm audit fix` für mittelbare Pakete. `npm audit`: 30 → 11,
    mit better-auth 1.7 → 8.
  - *better-auth 1.6.35 → 1.7.30 (2.09):* ohne Schema-Änderung. Die Spalte
    `account.issuer` gab es nur in 1.7.0–1.7.2; seit 1.7.3 ist das
    account-Schema wieder das von 1.6 (Upgrade-Guide). Geprüft: der
    1.7-Generator liefert dieselben Tabellen und Spalten wie
    `src/db/auth-schema.ts`; auf Production keine doppelten
    `(provider_id, account_id)` (25 Konten, alle `credential`); E2E 141 grün.
    2.08 hielt 1.6 noch mit `~1.6.23` fest — die Annahme „1.7 braucht eine
    Migration" stammte aus den Release-Notes von 1.7.0 und war überholt.
  - *Bleibt offen in `npm audit` (8):* esbuild unter drizzle-kit (nur
    Entwicklung), zod 4.1.11 fest verdrahtet unter @vercel/cli-config (liest
    nur lokale Konfiguration).
  - *Neu:* `.nvmrc` (24, wie Vercel) und `.npmrc` mit `min-release-age=1`.
    Seit 2.11 (2026-12-26) zusätzlich `ignore-scripts=true` — npm 11 führt
    Installations-Skripte ohne Freigabe ohnehin nicht aus, die Zeile hält
    claudmins Sicherheitsbericht still; `npm run …` läuft unverändert.
  - *Falle Next 16.5:* die Dev-Anzeige („Rendering…") trägt `role="status"`;
    `getByRole("status")` ohne Filter trifft in der E2E-Suite zwei Elemente
    (zwei Tests angepasst). `next dev` schreibt außerdem eine `AGENTS.md`.

## Umgesetzt 12/2026 (Stand 2026-12-31)

- **Fotos am Fehler nachträglich ändern** (Feedback Averell, 2.14). Das
  Bearbeiten-Formular zeigt die vorhandenen Fotos (× entfernt sie beim
  Speichern) und nimmt neue an; vorhandene und neue zählen zusammen gegen die
  Höchstzahl 5 (`lib/fehler-fotos.ts`). Entfernte Dateien löscht der nächtliche
  Aufräum-Job. Keine Migration. Fotos an der Reparatur selbst: bewusst nicht
  gebaut (bräuchte eine eigene Tabelle).

- **„Claude günstig (Auto)" entfernt** (Frank, 2.13). Die Stufe nahm zuerst
  Haiku und schaltete nur bei leerem Ergebnis auf Sonnet — im LOTR-Vergleich
  ließ Haiku zwei von fünf Paketen praktisch leer, alle 273 Handbücher liefen
  über Sonnet. Claude heißt jetzt immer Sonnet: `AiProvider` ohne `"auto"`,
  feste Paketgröße `CLAUDE_PDF_MAX_SEITEN` (300), Websuche immer
  `web_search_20260209`, der Claude-Adapter hat dieselbe Form wie Ollama/MLX.
  `ANTHROPIC_HAIKU_MODEL` entfällt. Entschieden im selben Zug: lokale Modelle
  für Handbücher nicht weiterentwickeln; maxDuration 300 s bleibt (Hobby-Decke,
  große Handbücher nur lokal über Admin → Handbuch-Lauf).

- **Teilnehmende sehen die Ergebnisse über ihren Link** (2.11). Nach dem Ende
  einer Umfrage zeigt der persönliche Link `/u/<token>` statt „beendet" die
  anonymen Ergebnisse — dieselben wie `/ergebnisse` (`ladeAnonymeErgebnisse`,
  Regel `fuerVeroeffentlichung`), aber schon vor der Veröffentlichung, damit
  die Teilnehmenden sie zuerst sehen und widersprechen können. Regel
  `ergebnisseFuerTeilnahme` (`lib/umfrage.ts`): nur geschlossen, nur echte
  Teilnahme (begonnen, kein Testlauf), nur mit Zusammenfassung.
  - *Ablauf November-Umfrage:* Hinweis mit Link an die 11 Teilnehmenden,
    Widerspruch bis 2027-01-02, Veröffentlichung 2027-01-03, danach Mail an
    alle; KI-Beteiligung verschoben.

- **Umfrage-Ergebnisse öffentlich, Nachricht an alle Nutzer** (Frank, 2.07 —
  die Seite /ergebnisse gibt es erst, wenn die Zusammenfassung mit Datum auf
  Production geschrieben ist).
  - *Öffentliche Seite `/ergebnisse`:* zeigt die zuletzt veröffentlichte
    Umfrage ohne Anmeldung — dieselbe Komponente wie die Präsentation
    (`components/umfrage-ergebnisse.tsx`): Zählungen je Frage (`ohneNamen`),
    Kernaussagen, Themen, Maßnahmen; keine Namen, keine Zitate. Darunter,
    immer aktuell, die Modelle mit öffentlichen Handbuch-Fakten je Generation
    (`getOeffentlicheHandbuchModelle`, `lib/handbuch-uebersicht.ts`).
  - *Öffentlich erst mit Datum:* die Zusammenfassung trägt jetzt freiwillig
    `veroeffentlicht` (Datum) und je Maßnahme `stand` (erledigt / laeuft /
    offen) samt `kommentar`. Regel `juengsteVeroeffentlichte`
    (`lib/umfrage-zusammenfassung.ts`); ohne Datum antwortet die Seite mit 404.
    Keine Migration — es bleibt die Spalte `umfragen.zusammenfassung`.
    Zurückziehen = Zusammenfassung ohne das Datum neu schreiben.
  - *Datenschutz:* der Absatz „Umfragen" sagte „Die Auswertung sieht nur der
    Betreiber". Neu: einzelne Antworten sieht nur der Betreiber;
    zusammengefasste Ergebnisse ohne Namen und Zitate können veröffentlicht
    werden. Franks Entscheidung (2026-12-07): volle anonyme Ergebnisse.
  - *Nachricht an alle* (`/admin/nachricht`, Super-Admin): Mail an alle Konten
    mit bestätigter Adresse, derselbe Block wie die Nachricht an
    Umfrage-Teilnehmende (`NachrichtBlock` bekommt `senden`/`testmail` statt
    der Umfrage-id); Kategorie `nutzer_nachricht` im Mail-Protokoll.
  - *Drei Punkte aus der Umfrage umgesetzt* (Frank: „können wir eigentlich
    machen"): (1) Fehler in der Übersicht verlinkt direkt auf den Fehler —
    `?bereich=fehler&fehler=<id>#fehler-<id>`, die Zeile ist umrahmt
    (`ListRow` mit `id`/`hervorgehoben`; per Parameter statt `:target`, weil
    der Next-Router `:target` nicht auslöst). (2) Fehlertext-Umbruch am Handy:
    die Textzone einer umbrechenden `ListRow` verlangt 12rem
    (`flex-[1_1_12rem]`), Badges und Knöpfe rutschen darunter. (3) „Liste
    drucken" in der Übersicht → `/dashboard/fehler-liste?bereich=…`: offene
    Fehler je Gerät (`lib/fehler-liste.ts`), Druckdialog bzw. PDF. Kein
    CSV-Export.
  - *Öffentlich ohne Aufschlüsselung der Fragen „mit Namen":* Regel
    `fuerVeroeffentlichung` (`lib/umfrage-auswertung.ts`) — Beitrag,
    Selbst-Betrieb und Stammtisch zeigen öffentlich nur die Zahl der
    Antworten; wer dort antwortete, wusste, dass der Betreiber den Namen
    sieht, und bei 7–10 Antworten verrät eine Einer-Zählung die Person. Die
    Präsentation (Super-Admin) zeigt sie weiter.
  - *Geprüft:* tsc, eslint, 591 Unit-Tests, E2E-Suite 2026-12-07: 140 von 141
    im vollen Lauf; der eine Rote war ein falscher Beleg im neuen Test (ohne
    Resend-Schlüssel schreibt `sendeMail` kein Protokoll) — berichtigt, die
    Datei danach 2/2 grün.
  - *`/ergebnisse` wird höchstens alle fünf Minuten neu gebaut*
    (`revalidate = 300`): ohne das bäckt der Build die Seite fest — auch als
    404, wenn beim Build noch nichts veröffentlicht war (die E2E-Suite sieht
    das nicht, sie läuft im Dev-Modus; aufgefallen im Build-Protokoll).
    Veröffentlichen und Zurückziehen wirken also nach bis zu fünf Minuten.
  - *Reihenfolge beim Ausrollen:* erst deployen, dann die Zusammenfassung mit
    Datum schreiben (`npm run umfrage:zusammenfassung -- <id> <datei> --apply`)
    — vorher gibt es `/ergebnisse` nicht. Stand der Zahlen am 2026-12-07:
    Handbuch-Fakten zu 192 Modellen (21.11.: 12, 29.11.: 100).

## Umgesetzt 11/2026 (Stand 2026-11-30)

- **Offene Punkte aufgeräumt** (2.06).
  - *Änderungsprotokoll `/log`:* stand seit dem 26.08. still („letzte zwei
    Wochen"). Oben ein neuer Abschnitt September bis November 2026 (Liste
    `neu`); die August-Abschnitte bleiben darunter. Nachtragen = Punkte in
    `neu` ergänzen. Die Roadmap am Seitenende ist NICHT überarbeitet.
  - *Original erreichbar:* seit 2.04 öffnet das Antippen die mittlere Fassung;
    ein zweiter Knopf unten links an der Kachel führt jetzt zum Original
    (`FotoZoom`, Eigenschaft `original`) — nur, wo es eine mittlere Fassung gibt.
  - *Formular mit abgelaufener Sitzung:* zeigte „This page couldn't load",
    weil der Proxy den Action-POST zur Anmeldung umleitete. Der Proxy lässt
    Formulare (`next-action`) jetzt durch; `requireUser` leitet in der Action
    selbst um. Bestand schon vor dem Session-Cache.
  - *E2E „PDF über 4 MB … ist danach weg":* fiel einmal durch, weil die Route
    im `finally` löscht — NACH der Meldung, auf die der Test wartete. Der Test
    fragt jetzt nach, bis die Datei weg ist.
  - *E2E „Sammel-QR: Liste ist alphabetisch":* las die Liste, ohne auf sie zu
    warten (`allInnerTexts`), und fiel bei warmem Server zwei von drei Mal
    durch — auch auf dem Stand von 2.05. Wartet jetzt auf die sechs Zeilen.
  - *Hilfe-Layout:* lud das Profil mit eigener Abfrage; es kommt mit der
    Sitzung (eine Abfrage weniger auf jeder Hilfe-Seite).
  - *Pooler-Hänger, zweite Sonde (nur lesend):* der Hänger braucht mehrere
    PARAMETERLOSE Abfragen jenseits von `max` (12 bei `max: 5` hängen, 6
    laufen; mit Parametern oder gemischt laufen alle). Der Session-Modus
    (Port 5432) hängt nicht, deckelt aber bei 15 Verbindungen und antwortet
    darüber mit EMAXCONNSESSION — verworfen. Entscheidung: Transaction-Pooler
    mit `max: 30` und der Vierer-Regel bleibt.
  - *Indizes:* nicht angelegt. Production am 2026-11-30: die größte Tabelle
    der Maschinenseite hat 144 kB (machines, 281 Zeilen), faults 32 kB — so
    kleine Tabellen liest Postgres ohnehin am Stück. Wieder ansehen, wenn eine
    Tabelle einige tausend Zeilen erreicht.
  - Admin-Hilfe um »Fotos« ergänzt; zwei Regeln in CLAUDE.md (Session-Cache
    nur fürs Lesen, Foto-Fassungen).
- **Foto-Nachtrag trägt nur ein, was er selbst hochgeladen hat** (2.05).
  Nachzug zu 2.04 aus der Sicherheitsprüfung des Commits: alle Gäste teilen
  sich den Ordner „gast"; wer die Adresse eines alten Gast-Fotos kennt, hätte
  dort eine Datei mit dem Namen einer Fassung ablegen können, und der Nachtrag
  hätte sie eingetragen, wenn sein eigener Lauf diese Fassung nicht erzeugt
  (Bild zu klein). Jetzt meldet der Browser des Super-Admins, welche Fassungen
  er hochgeladen hat, und `fassungenNachtragen` trägt nur diese ein (was er
  hochlädt, überschreibt). Beim normalen Speichern besteht die Lücke nicht:
  den Namen des Originals kennt vor dem Speichern nur der Browser, der es
  hochgeladen hat, und überschreiben darf niemand.
  Franks Lauf am 2026-11-30 (noch mit 2.04) per Sonde nachgeprüft: 21 von 21
  Fotos nachgetragen, 35 Fassungs-Dateien in einem Lauf (14:30:11–14:30:55
  UTC), keine davon unverzeichnet — nichts untergeschoben. Originale 1–4 MB,
  kleine Fassung 17–76 KB, mittlere 209–404 KB.
- **Hochgeladene Fotos in drei Größen** (2.04). Ein Upload (Fehlerfoto,
  Maschinenfoto, Profilbild) bleibt als Original liegen; der BROWSER erzeugt
  gleich danach zwei verkleinerte Fassungen und legt sie daneben —
  `<name>.klein.jpg` (512 px) und `<name>.mittel.jpg` (1600 px; fürs
  Profilbild nur die kleine). Beim Speichern prüft der Server sie (echtes
  JPEG, höchstens 2 MB) und trägt ihre Adressen ein (Migration 0066:
  `machines.foto_klein_url/foto_mittel_url`, `fault_images.klein_url/
  mittel_url`, `user.image_klein`). Listen, Kacheln und Kopfzeile zeigen die
  kleine, das Antippen öffnet die mittlere; fehlt eine, die nächstgrößere.
  Regeln in `lib/foto.ts` (Namen, Maße) und `lib/upload-zweck.ts` (wer darf
  welche Fassung ablegen), Verkleinern in `lib/bild-verkleinern.ts`, Prüfen
  in `lib/storage.ts` (`fassungenZu`).
  Im Browser statt auf dem Server, weil Vercels `putImage` nur OIDC annimmt
  und damit weder lokal noch in der E2E-Suite prüfbar wäre.
  Alte Fotos: **Admin → Fotos** listet alle ohne kleine Fassung; ein Knopf
  erzeugt sie im Browser des Super-Admins und trägt sie ein (Token-Zusatz
  `nachtrag`, nur Super-Admin, auch in fremden Ordnern). Bestand am
  2026-11-30: 15 Fehlerfotos (13 im Ordner „gast"), 5 Maschinenfotos,
  1 Profilbild.
  **Reihenfolge beim Ausrollen:** Migration 0066 VOR dem Deploy — der
  Aufräum-Job und die Sitzung lesen die neuen Spalten.
- **Formulare lesen die Sitzung immer aus der Datenbank** (2.03). Nachzug zum
  Session-Cache aus 2.02, angestoßen von der Sicherheitsprüfung des Commits:
  mit gültigem Cache-Cookie hätte ein gelöschtes Konto bzw. eine beendete
  Sitzung bis zu fünf Minuten weiter SCHREIBEN können. Jetzt umgeht jede
  Server Action den Cache (`istSchreibzugriff` in `lib/session-cache.ts`,
  genutzt in `getCurrentUser`) — der Cache gilt nur noch fürs Lesen. Kostet
  zwei Abfragen je Formular, keine je Seite. Die vier schreibenden API-Routen
  (Upload-Token, Handbuch-Upload, Handbuch auswerten an Maschine und Modell)
  tragen kein solches Kennzeichen und rufen deshalb `getCurrentUserFrisch`.
  Neue schreibende API-Route → ebenfalls `getCurrentUserFrisch`.
- **Session-Cache im Cookie, Katalogfotos klein in Listen** (2.02).
  Better Auth `cookieCache` (5 min): solange das signierte Cookie gilt, liest
  eine Seite Sitzung und Nutzer nicht aus der Datenbank — fester Anteil je
  Seite 3 → 1 Abfrage (gemessen auf der E2E-DB, Termine: 6 → 4). Eine Seite
  kann das Cookie nicht selbst erneuern; das tut der Browser im Hintergrund
  (`components/session-cache.tsx`): beim Laden und beim Seitenwechsel, sobald
  es vier Minuten alt ist — nie im Leerlauf. Regel in `lib/session-cache.ts`.
  Profil speichern stellt das Cookie sofort neu aus (`sessionCacheErneuern`),
  sonst zeigte die Kopfzeile den alten Namen. Preis: ein gelöschtes Konto oder
  eine auf einem anderen Gerät beendete Sitzung gilt bis zu fünf Minuten
  weiter; Rollen kommen weiter bei jedem Aufruf aus der Datenbank. Der in 2.01
  erwogene Weg über den Proxy wurde verworfen: er hätte Auth und Datenbank in
  den Proxy geholt, der vor JEDER Seite läuft.
  Listen (Maschinenliste, Sammel-QR-Seite) zeigen für OPDB-Katalogbilder die
  Fassung „-small" (≈ 15–30 KB) statt „-medium" (≈ 50–120 KB); Regel
  `listenFoto` in `lib/foto.ts`. Betrifft 282 von 287 Maschinenfotos.
  Eigene Fotos verkleinern kam mit 2.04.
- **Ursache des „Abfragen hängen für immer" gefunden, Abstand vergrößert** (2.01).
  Sonde gegen Production (nur lesend): sind alle Verbindungen des Treibers
  beschäftigt, schickt postgres-js weitere Abfragen per Pipelining auf eine
  beschäftigte Verbindung, und der Supabase-Pooler (Transaction-Mode)
  beantwortet sie nie — 12 parallel hängen mit `max` 1 bis 10; 41 parallel
  hängen mit `max: 40`, 40 laufen in 0,03 s. `max_pipeline: 0` behebt den
  Hänger, bricht aber jede Transaktion (UNSAFE_TRANSACTION — die E2E-Suite
  hat es gefangen, nie deployt); `max_pipeline: 1` hilft nicht. Deshalb in
  `src/db/index.ts`: `max: 30` (statt 10) und `connect_timeout: 10`; bewusst
  kein `idle_timeout` — ein neuer Verbindungsaufbau kostet ≈ 250 ms, eine
  warme Abfrage ≈ 25 ms, bei wenig Verkehr träfe das fast jeden Aufruf. Abstand,
  keine Heilung: mehr als 30 gleichzeitige Abfragen in EINER Instanz hingen
  weiter — die Vierer-Regel bleibt. Heilung wäre der Session-Pooler (Port
  5432) oder eine direkte Verbindung; offen.
  Der Session-Cookie-Cache blieb in 2.01 draußen (kam mit 2.02).
- **Maschinenseite lädt je Reiter, Meldungen warten nicht auf Benachrichtigungen**
  (2.00, Schnitt 2). Maschinenseite je Reiter 27 → 19–23 Abfragen (Übersicht
  20, Fehler/Termine/Handbuch/Tipps/Dokumente 19, Guide 21, Wartung 22,
  Reparaturen 23; vor Schnitt 1 waren es 38): der Lader holt erst, was jedes
  Blatt braucht (Kopf, Badge-Zähler), dann nur die Daten des aktiven Blatts
  (`blatt`, nach Namen unterschieden; Regel `aktivesBlatt` in
  lib/maschinen-blatt.ts). „Tipp hinzufügen" lädt nur noch die Generation
  statt der ganzen Detailseite. Fehler melden (Formular und QR): WhatsApp und
  Eigentümer-Mail laufen per `after()` nach der Antwort — geprüft: Meldung
  gespeichert und weitergeleitet, danach der Mail-Versuch im Log. zod aus dem
  Browser-Paket, wo es nur für Konstanten mitkam (`lib/konstanten.ts`): 21 →
  9 Routen laden den 283-KB-Chunk noch (dort wird wirklich im Browser
  geprüft: JSON-Import, Umfragen). Konventionen in CLAUDE.md. Volle
  E2E-Suite 125/125.
- **Weniger Datenbank-Abfragen je Seite** (1.99, Schnitt 1 nach der Umfrage).
  Gemessen auf der E2E-DB (`log_statement = 'all'`, je Seite ein Aufruf als
  Club-Mitglied), vorher → nachher: Übersicht 14 → 10, Maschinenliste 12 → 9,
  Maschinenseite 38 → 27 (je Reiter), Club 12 → 10, Modell 19 → 11,
  Termine 7 → 6. Wodurch: `getUserClubIds`, `getClubRole`, `getFamilie` per
  `cache()` einmal je Request; Avatar-Profil kommt mit der Session
  (`additionalFields` in `lib/auth.ts`) statt aus einer Layout-Abfrage; der
  Nutzungstag wird per `after()` nach der Antwort geschrieben; Maschinenseite
  lädt in Vierer-Paketen statt in einem `Promise.all` mit 20 Einträgen (das
  brach die Pool-Regel), Delta „seit gestern" aus der geladenen Fehlerliste
  (`neueFehlerSeitGestern`, lib/fehler-status.ts), Wartungspläne in einer
  Abfrage (`getPlaeneFuer`); Maschinenliste lädt drei Schritte parallel;
  Listenfotos mit `loading="lazy"`. Volle E2E-Suite 125/125.
  **Nicht gebaut, offen für Frank:** Session-Cookie-Cache (−2 je Seite, aber
  ein Widerruf wirkt verzögert); Maschinenseite je Reiter laden (−12–15);
  `getLoeschfolgen` (4–6 Abfragen) nur bei Bedarf — der Löschen-Knopf steht im
  Kopf jedes Reiters, also blieb es; `next/image` für Fotos (Bildkontingent);
  Indizes (Better-Auth-Standard, Fremdschlüssel der Maschinenseite; Migration);
  zod aus dem Browser-Paket (≈ 64 KB gzip auf 21 Routen); `createFault` wartet
  auf WhatsApp/Mail; Pool-Einstellungen in `db/index.ts`.
- **Funktionen laufen in Frankfurt** (Umfrage: „Seiten laden träge", 1.98):
  `vercel.json` → `"regions": ["fra1"]`. Vorher liefen die Funktionen in
  Washington (iad1, Vercel-Standard), die Datenbank liegt in Frankfurt — jede
  Abfrage ging zweimal über den Atlantik (≈ 90 ms statt ≈ 20 ms), und eine
  Seite stellt ihre Abfragen nacheinander (Pooler, siehe DB-Pool-Regel).
  Nächster Schritt nur nach Messung: Zahl der Abfragen je Seite senken.
- **Umfrage präsentieren und Teilnehmende anschreiben** (Frank, 1.97): Seite
  `/praesentation/umfragen/<id>` (Super-Admin, ohne Navigation, zum Teilen des
  Bildschirms) — anonym: nur Zählungen (`ohneNamen`), Kernaussagen, Themen,
  Maßnahmen; keine Namen, keine Zitate (die Datenschutzerklärung verspricht die
  Auswertung nur dem Betreiber). Die Zusammenfassung schreibt Claude Code aus
  den Antworten, Frank prüft sie, `npm run umfrage:zusammenfassung -- <id>
  <datei> --apply` schreibt sie in `umfragen.zusammenfassung` (Migration 0065).
  Reiter „Nachricht": zwei Gruppen nach einer Antwort „mit Namen"
  (`nachrichtGruppen`; vorgewählt Stammtisch → „ja, gerne" bzw. alle anderen
  Teilnehmenden), je Gruppe Text, Vorschau, Testmail, Versand per Knopf.
  Erste Runde: 25 eingeladen, 11 angefangen, 10 fertig; 9 × „ja, gerne".
- **Auswahlfelder und Einladen-Liste** (Frank, 1.96): alle Auswahlfelder mit
  eigenem Pfeil (Abstand zum Rand) und „…" bei langen Einträgen
  (`globals.css`, ohne Änderung an den Komponenten); Einladen-Liste mit
  „Alle auswählen" (gilt für die Suchtreffer) und dauerhaft sichtbarem
  Scrollbalken (`.scroll-sichtbar`).
- **Umfragen mit persönlichem Link** (Frank, 1.95): Admin →
  Umfragen — anlegen (leer oder Vorlage „Wie läuft's? (11/2026)", 11 Fragen),
  Fragen-Editor (5 Arten, Abschnitt, Hinweis, Ausklapptext, „mit Namen"),
  Testlauf im Entwurf, Einladen ausgewählter Personen und Erinnern nur per
  Knopf, Teilnehmer-Seite `/u/<token>` ohne Login Frage für Frage, Auswertung
  ohne Namen (außer „mit Namen"-Fragen), Freitext → Feedback, Kopieren für die
  nächste Runde, Wieder öffnen über ein neues Ende. Regeln in
  `lib/umfrage.ts` / `lib/umfrage-auswertung.ts`; Migrationen 0063+0064 (5 Tabellen,
  RLS) auf der E2E-DB geprobt. Spec/Plan:
  `docs/superpowers/specs/2026-11-23-umfragen-design.md`.
  Datenschutz-Absatz „Umfragen" von Frank freigegeben; Migrationen 0063+0064
  produktiv angewandt (2026-11-23). **Offen:** die erste Umfrage startet Frank.
- **„Nach oben"-Knopf auf allen Seiten** (Frank, 1.94): erscheint nach
  ~600 px Scrollen, unten rechts 5rem über dem Rand — mobil über der
  Bottom-Tab-Bar, im Dev-Betrieb über dem Redlining-Stift
  (`components/back-to-top.tsx`, im Root-Layout).
- **Mac-Studio-Modelle zur Wahl beim Handbuch auswerten** (Frank, 1.91):
  `OLLAMA_MODELS` (Komma-Liste) → bei „Lokal (Ollama)" ein Modell-Select; die
  Route nimmt nur konfigurierte Modelle (`resolveOllamaModell`, Vitest). Lange
  digitale PDFs gehen für Ollama jetzt in **Text-Pakete** an Seitengrenzen
  (`lib/ai/text-pakete.ts`, ~80k Zeichen, Vitest) statt in EINEN 32k-Aufruf, der
  ein 200-Seiten-Handbuch stumm abgeschnitten hätte. Scans bleiben beim
  Vision-Modell (gpt-oss liest keine Bilder).
  **Vergleich LOTR-Handbuch (211 Seiten, 24,8 MB, Text-Layer), E2E-DB, privater
  Store danach jeweils leer:**
  - *Claude günstig (Haiku):* erst **„prompt is too long: 272815 > 200000"** —
    ein 100-Seiten-Paket kostet Text + Bild, gemessen ~2.700 Tokens/Seite.
    `claudePdfMaxPages` jetzt 50 (Sonnet 300; Test pinnt das Budget). Danach
    **195 s**, Spulen 79 / Schalter 122 / Lampen 170 / Sicherungen 26 / Teile 318;
    Spulentabelle #1–#32 + AUX stimmt gegen das PDF (Teilenummern fehlen, weil
    die vorgegebenen Spalten keine haben).
  - *Claude genau (Sonnet 5):* **596 s**, 2 Pakete (die 22-MB-Grenze teilt das
    24,8-MB-PDF in ~105 Seiten; 328k + 337k Tokens ein, 73k aus). Vollständigste
    Auswertung: Spulen mit Typ UND Teilenummer, 105 Regeln, 47 Schrauben,
    33 Gummis. Aber Spulen, Lampen und Schalter kamen aus beiden Paketen fast
    vollständig doppelt, je anders geschrieben (→ Dubletten-Regel, 2026-11-22).
  - *gpt-oss:120b:* **721 s**, 9 Pakete, 2 davon unparsebar. Inhalt unbrauchbar:
    „Spulen" war eine erfundene Inbetriebnahme-Checkliste, dazu Chat-Zeilen
    („I see you've pasted …", ROT-3-Analyse der kaputten Überschriften-Fonts).
    Nicht empfohlen.
  - *nemotron-3.5-super:* der erste Volllauf lief **86 min und lieferte nichts**
    — ab Paket 5 (Teilelisten) generiert das Modell endlos Zeilen, Ollama hat
    kein Antwortlimit (`num_predict -1`) und schiebt den Kontext einfach weiter
    (>150k Tokens für EIN Paket). Daraus die **Antwort-Obergrenze im Adapter**
    (`OLLAMA_NUM_PREDICT` 12k, `done_reason: "length"` → `ende: "abgeschnitten"`,
    Vitest): die Extraktion überspringt dann nur dieses Paket. Mit Limit:
    **1.584 s (26 min)**, 4 von 9 Paketen am Limit (Seiten 89–193); Spulen
    #1–#32 + AUX richtig (ohne Teilenummern — vorgegebene Spalten), 164 Regeln
    mit Wertebereich/Default (die beste Regel-Tabelle), 219 Schalter, nur 67
    Teile (die Teile-Pakete waren die gekappten). Liegengebliebenes PDF des
    Abbruchs von Hand aus dem Store gelöscht (der Cron hätte es nach 1 h getan).
  - *qwen3.8:27b (schon auf Falcon):* **2.351 s (39 min)**, ebenfalls 4 von 9
    Paketen am Limit. Spulen richtig und als einziges lokales Modell MIT
    Teilenummer in der Typ-Spalte (wie Sonnet); 327 Teile, 240 Lampen, 200
    Schalter, 103 Regeln — aber die Spulentabelle dreifach (118 Zeilen, je
    anders geschrieben → Dedupe greift nicht). Dicht-27B war NICHT schneller
    als das 12B-aktive MoE.
  - *Fazit:* lokal liefert nur nemotron/qwen brauchbare Tabellen, bei 26–39 min
    gegen 3–10 min für Claude; die Teile-Pakete bringen beide zum Schleifen.
    Nächste Hebel, falls lokal weiterverfolgt: größere Pakete für 256K/1M-Modelle
    (num_ctx je Modell) und eine Dedupe, die Schreibvarianten erkennt.
  Offen: Haiku 5.5 (1M Kontext, laut API-Referenz günstiger als 4.5) als
  „günstig"-Modell? Dann passen wieder größere Pakete.

- **Aufräumen nach dem Blob-Umzug** (1.89):
  - **Suche im Fehler-Reiter** (Dirk): ein Feld über Symptom, Kategorie und
    Diagnose/Maßnahme ALLER verknüpften Reparaturen (`lib/fehler-suche.ts`,
    Vitest; `getMachineFaults` liefert die Reparatur-Texte mit). In-memory wie
    der Statusfilter, beide halten einander (`?q=` + `?faultStatus=`).
  - **Verwaiste Direkt-Uploads** — täglicher Cron
    `api/cron/verwaiste-uploads` (03:00): Blob in einem Direkt-Upload-Ordner,
    älter als 24 h, von keiner URL-Spalte referenziert → `del`. Regel rein in
    `lib/verwaiste-uploads.ts`, Gegenprobe `getReferenzierteDateiUrls` (eine
    UNION über alle 7 URL-Spalten — neue Datei-Spalte dort ergänzen!).
    `?probe=1` listet nur. Probe 2026-11-20: 50 Blobs, 2 verwaist (Fehlerfotos
    vom 24.10.). Cron-Secret-Prüfung in `lib/cron-auth.ts` (statt Kopie je Route).
  - **Supabase-Bucket `machine-photos` gelöscht** (2026-11-20, 67 Objekte,
    47 MB; keine DB-Zeile verwies mehr auf supabase.co) und `*.supabase.co`
    aus der CSP genommen.
  - **Body-Limits**: `serverActions.bodySizeLimit` 52 → 5 MB (nur noch das
    4-MB-Logo geht durch eine Action), `proxyClientMaxBodySize` entfernt
    (Handbuch-PDFs gehen an eine API-Route, die der Proxy nicht sieht).
  - **Sega-Raster ohne WPC-Draht-Farben**: Farben nur noch, wenn die
    Nummerierung WPC-Art ist (`nrIstSpalteReihe`); gilt für Raster UND Tabelle.

- **Handbuch auswerten am Modell** (Frank, 1.88): viele Handbücher, aber nicht
  jedes Gerät im eigenen Bestand. Wissensbasis → »Modell suchen« (ganzer
  Katalog, `ModelSearch`) → Modellseite → »Handbuch auswerten«
  (`/modelle/[modelId]/handbuch/auswerten`, Route `api/modelle/[modelId]/
  extract-manual`). Jeder Angemeldete darf (eigener Eintrag, privat);
  KI in der App weiter nur Super-Admin (`darfKi`), sonst Abo-Weg. Ebene-Regel
  rein in `lib/handbuch-ziel.ts`, Route-Kern geteilt in `lib/handbuch-route.ts`.
  Keine Migration.
- **Feedback-Runde 17.11.** (Averell, Reinhard ×2):
  - **„Neuer Fehler" in der Übersicht** (Averell): der Knopf saß nur im
    Fehler-Reiter; jetzt auch im Kopf der „Offene Fehler"-Karte (gleiche
    Rechteprüfung `darf.bearbeiten`).
  - **Lampenmatrix Space Jam: Reihe 10 fehlte** (Reinhard): `buildMatrix`
    verwarf alles über 9 — passt zu WPC (8×8), nicht zu Sega/Whitestar (8×10,
    fortlaufend 1–80). Jetzt rein in `lib/fakten-matrix.ts` (Vitest): mit
    ausdrücklicher Spalte/Reihe bis 16, aus der Nummer abgeleitet weiter bis 9.
    Der Hinweis „Nr. = Spalte×10 + Reihe" erscheint nur noch, wenn er stimmt;
    jenseits von 8 kein erfundener Draht-Farbcode mehr.
  - **Kaufdatum** (Reinhard): neue Spalte `machines.kaufdatum` (date, optional,
    Migration 0062), Feld im Maschinen-Formular, Spalte „Gekauft" neben
    „Hinzugefügt" in der Tabellenansicht (nicht sortierbar).

### Offen aus dieser Runde

- ~~Migration 0062 produktiv~~ — erledigt 2026-11-17 vor dem Deploy von 1.87
  (E2E-Probe und `db:status` vorher/nachher grün); Melder beantwortet.
- ~~Sega-Raster zeigt WPC-Draht-Farben~~ — erledigt in 1.89.
- ~~Große Handbücher auf Vercel~~ — erledigt in 1.90 (2026-11-21): PDFs über
  4 MB lädt der Browser in den PRIVATEN Store `pinball-manager-private-blob`
  (`HANDBUCH_BLOB_*`), die Route liest und löscht im `finally`, der nächtliche
  Cron räumt Reste älter als 1 h ab. Copyright-Regel jetzt „nie dauerhaft,
  große nur für die Minuten der Auswertung" (Frank hat zugestimmt). Probe:
  E2E gegen den echten Store (Upload → Lesen → Löschen, Store danach leer),
  dazu einmal echt lokal: 5-MB-PDF → privater Store → Claude → 4 Spulen
  extrahiert, Store danach leer. ~~Offen: ein echtes Handbuch auf Production~~ — entfällt (Frank, 2026-12-27): maxDuration 300 s ist die Decke des Hobby-Plans, große Handbücher (Sonnet 350–600 s) laufen nur lokal über Admin → Handbuch-Lauf.

## Umgesetzt 10/2026 (Stand 2026-10-15)

- **Feedback-Runde 15.10.** (Amu ×3, Kai, Dirk):
  - **Datei-Speicher auf Vercel Blob, alle Uploads direkt** (Kai, Frank):
    QR-Meldung mit großem Galeriefoto endete auf „Seite konnte nicht geladen
    werden" — Vercel nimmt pro Anfrage höchstens 4,5 MB an, alle Uploads liefen
    durchs Formular (kein gespeichertes Bild war größer als 4,5 MB). Jetzt:
    Supabase ist nur noch Postgres; Dateien liegen in Vercel Blob (public,
    fra1). Fehlerfotos, Maschinenfoto, Avatar, Feedback-Screenshot und
    Dokumente gehen per `upload()` direkt in den Store; `/api/upload` gibt das
    Token nur mit Berechtigung je Zweck aus (gleiche Regeln wie die Aktionen,
    Gäste nur für QR-Fehlerfotos) und begrenzt Typ/Größe. Regeln rein in
    `lib/upload-zweck.ts` (Vitest); beim Speichern prüft `uebernehmeUploads`
    eigenen Store-Host, eigenen Ordner und die echten Bytes und löscht, was
    nicht passt. **Logos** bewusst weiter durchs Formular (SVG wird VOR dem
    Speichern geprüft), Raster-Logos dafür auf 4 MB begrenzt. Bestand per
    `npm run storage:umzug` (Vorschau / `--apply`, idempotent). CSP um Blob
    erweitert; `logoAlsDataUrl` holt nur noch aus dem eigenen Store (I1).
  - **Kategorien** (Amu): Flipperfinger, Ballhänger, Targets & Spinner, Rampen
    & Ballguides, Plastics, Gummis, Gehäuse & Beine neu; Elektrik + Elektronik
    → „Elektrik/Elektronik" (Bestand per SQL). Alte Werte bleiben im
    Bearbeiten-Formular wählbar statt still gelöscht zu werden.
  - **„Speichern & nächster Fehler"** (Amu) im Neu-Formular.
  - **Werkzeuge in der Übersicht** (Dirk): `FehlerZeilenAktionen` (aus
    `fault-list.tsx` gezogen) auch in der „Offene Fehler"-Vorschau.

  - **Sicherheits-Fix 1.84** (Commit-Review zu 1.83): `uebernehmeUploads`
    löschte bei einer durchfallenden Datei ALLE URLs des Aufrufs. Da alle Gäste
    das Segment `gast` teilen, konnte ein Gast die URL eines fremden, schon
    gespeicherten Fotos neben eine kaputte Datei legen und es löschen lassen.
    Jetzt wird nur die durchfallende Datei gelöscht (per Sonde im echten Store
    belegt: alter Code löschte das fremde Foto, neuer lässt es stehen).

  - **Lösung am Fehler** (Dirk, 1.85): Ein behobener Fehler zeigte nicht, was
    gemacht wurde — die Reparatur gab es, nur sah man sie an der Fehlerzeile
    nicht. Jetzt steht unter jedem Fehler mit verknüpfter Reparatur „Lösung:
    <Maßnahme>" (sonst Diagnose; laufende als „Reparatur läuft:") mit Link zur
    Reparatur. Auswahl als reine Regel `lib/loesung.ts`; die Reparaturen kommen
    korreliert in derselben Abfrage (`getMachineFaults`). 9 von 31 behobenen
    Fehlern haben gar keine Reparatur — dort bleibt die Zeile wie bisher.

### Offen aus dieser Runde

- ~~Alten Supabase-Bucket löschen + CSP~~ — erledigt 2026-11-20 (1.89).
- ~~Verwaiste Direkt-Uploads~~ — Cron seit 1.89.
- ~~Suche nach Fehlern und Lösungen~~ (Dirk) — im Fehler-Reiter seit 1.89.
  Offen bleibt die Suche ÜBERS MODELL (baugleiche Geräte + geteilte
  Reparaturen).
- ~~Body-Limits in `next.config.ts`~~ — 1.89.

## Umgesetzt 09/2026 (Stand 2026-09-26)

- **Reparatur führt den Fehlerstatus** (Feedback Kai, 26.09.): eine Reparatur
  „in Arbeit" setzte die verknüpften Fehler NICHT nach — nur „erledigt" zog auf
  „behoben". Jetzt entscheidet die reine Regel `fehlerStatusNachReparatur`
  (`lib/fehler-status.ts`, Vitest): „in Arbeit" → „in Arbeit" für offene und
  quittierte Fehler, „erledigt" → „behoben"; ein behobener Fehler wird nie
  wieder geöffnet, „offen" ändert nichts. `actions/repairs.ts` wendet sie je
  Fehler an (create + update); Formular-Hinweis und Hilfe angepasst;
  E2E `reparatur-status.spec.ts`.
- **Sofortiges Warte-Feedback** (Frank, 26.09.): EIN `Spinner`-Baustein
  (`ui/spinner.tsx`); `Button` ist jetzt Client-Komponente und erkennt per
  `useFormStatus` selbst, wenn sein Formular läuft (Kinder unsichtbar, Spinner
  zentriert, `aria-busy`) — gilt damit auch für Server-`<form action>` und
  `ActionForm`; `pending`-Prop für Buttons außerhalb eines Formulars;
  `IconSubmit` für Icon-Submits; `ConfirmButton` zeigt den Spinner am Auslöser
  in der Zeile. Navigation: `loading.tsx` in (app), help, s, m, invite.
  `SearchToolbar` läuft über `next/form` (Client-Navigation statt Vollreload).
  Bestand aufgeräumt: 22 Inline-`Loader2` und 47 Label-Wechsel („Speichern…",
  nacktes „…") entfernt, Labels sind konstant; lange KI-Aktionen zeigen den
  Dauer-Hinweis neben statt im Knopf.

- **Feedback-Runde 26.09.** (Dirk, Kai): Listen-Vorschauen passen das Foto ins
  einheitliche Quadrat ein statt zu beschneiden; Besitzer-Katalog je Club auf
  der Club-Seite pflegbar (umbenennen, mit Mitglied verknüpfen, zusammenführen,
  löschen ohne Maschinen — Regeln in `lib/besitzer.ts`, Actions in
  `db/actions/besitzer.ts`), verknüpfte Besitzer zeigen den Live-Kontonamen,
  Picker zeigt jede Person genau einmal; „Gemeldet von" beim Fehler-Bearbeiten
  wählbar (Mitglied oder Gast, Scope-Check in `updateFault`); offene Fehler auf
  der Übersicht nach Priorität mit Umschalter „Neueste" (`lib/fehler-sortierung.ts`).

- **Nutzungsübersicht** (`/admin/nutzung`, Super-Admin): je Nutzer (Clubs,
  Maschinen, Fehler, Reparaturen, Wissen, Feedback, KI, Logins, aktive Tage,
  zuletzt gesehen), je Club, und ein Ereignis-Feed als UNION über die
  Fachtabellen (`db/queries/nutzung.ts`, rückwirkend gefüllt). Neu
  protokolliert (Migration 0061, RLS): `login_log` (Better-Auth-Hook
  `session.create.after`, Gerätetyp aus `lib/geraetetyp.ts`, keine IP) und
  `nutzung_tage` (ein Eintrag je Nutzer und UTC-Tag, gesetzt in
  `getCurrentUser`, das jetzt per `React.cache` je Request nur einmal lädt).
  Regeln in `lib/nutzung.ts`; Datenschutzerklärung und Admin-Hilfe ergänzt.

- **Feedback-Runde 23.09.** (fünf Vorschläge von Dirk): Fehler-Mail an den
  Eigentümer PRIVATER Maschinen bei Fremd-/Gast-Meldung (`lib/fehler-mail.ts`
  = Regel mit 30-Minuten-Sperre je Gerät aus `faults` berechnet,
  `db/fehler-mail-benachrichtigung.ts`, Mail-Kategorie `fehler_neu`; Clubs
  bleiben bei WhatsApp); manueller Status-Grund bleibt bei »Spielbereit« als
  Hinweis sichtbar (Status-Karte, Dashboard-Sektion »Betriebsstatus &
  Hinweise«); Dashboard-Zeilen einheitlich Gerät fett/Beschreibung darunter
  (`ListRow subtitleWrap`); Fehler-Kategorien erweitert (Beleuchtung, Elektrik,
  Elektronik, Mechanik, Baugruppe, Software; Bestand »mechanisch« → »Mechanik«
  per SQL); Initialen-Hinweis (drei Buchstaben gingen schon).

- **Heighway Alien (Dirk, 21.09.)**: `scripts/review-zu-fakten.mjs` formt sein
  angereichertes Review-JSON (Top-Level `sections`, Objekt-Records) in das
  Fakten-Import-JSON um — neu darin LED-Ketten (Board/Kette statt Matrix),
  Gummis, Schrauben, Boards/Firmware, 3D-Druckteile; Prosa-Kapitel bleiben
  draußen (gehören in den Guide, als Folgeschritt angeboten). Katalog-
  Korrekturen, die den OPDB-Import überleben: `scripts/opdb-korrekturen.json`
  (erster Eintrag: „Alien (Pro)" → „Alien (Standard)", Heighway hatte nur
  Standard und LE), angewandt nach dem Upsert in `import-opdb.mjs`.

- **Feedback-Runde 19.09.** (acht offene Meldungen, Plan
  `~/.claude/plans/wir-haben-neues-feedback-floofy-parnas.md`): Katalog-Import
  nimmt jetzt auch OPDB-Aliase (Editionen) mit — die „Kiss | Bally"-Zeile mit
  Elvira-Bild war ein Alt-Seed mit falscher OPDB-Id; Foto-Feld mit Format-/
  Größen-Hinweis und Vorab-Prüfung (`lib/bild-upload.ts`), Detail-Kopf zeigt
  das Foto ganz; Sammel-QR-Liste nach Modell sortiert + Suchfeld ab sechs
  Geräten; QR-Bogen „Alle meine Maschinen hinzufügen"; Hilfe-Suche
  (`lib/hilfe-suche.ts`, `?q=` auf /help, Treffer aus Einstieg/Admin verlinkt);
  Maschinen-Karten und -Tabelle zeigen offene Fehler mit neuester Beschreibung;
  Ausstattung alphabetisch; Guide-Import entfernt Zitier-Reste externer
  Modelle (`bereinigeZitate`), Plattform-Prompt auf ein bis zwei Sätze.

- **Einladungs-Rundmail** (2026-09-13, `/admin/rundmail`): Frank schreibt
  Onboarding-/Einladungsmails selbst in der App und verschickt sie an mehrere
  Adressen auf einmal, jede mit eigenem Registrierungslink. Der Text ist die
  Vorlage `invite_platform` (Standard = Onboarding-Text aus
  `docs/onboarding-email-friendly-users.md`, Klartext; `textToHtml` verlinkt
  jetzt http(s)-URLs, escaped bleibt alles), Vorschau über denselben Renderer
  wie der Versand (`renderPlatformInvitation`), Testmail an sich selbst,
  Adressliste über `lib/adressen.ts` (Zeile/Komma/Semikolon, dedupliziert,
  max. 50), Kern `ladePlattformNutzerEin` für Einzel- und Mehrfach-Einladung,
  Ergebnis je Adresse. Bewusst kein HTML-/Markdown-Editor und keine Rundmail
  an bestehende Nutzer (andere Empfängerquelle — bei Bedarf eigene Entscheidung).
- **Redlining-Overlay** eingerichtet (Alt+R → `/redline`); dev-only, im
  Production-Build kein `data-rl`, die Route antwortet dort mit 403. Die
  Playwright-Suite fährt `next dev`, das Overlay ist also mitgeladen — mit
  `npm run e2e` bestätigt, es stört nicht.
- **E2E-Suite wieder komplett grün** (2026-09-12, 70 Tests): sechs Specs waren
  seit der UX-Konsolidierung (562c1a3) rot — reine Test-Drift, kein App-Fehler
  („Für alle verbergen" und das Club-Select sind jetzt `disabled`, die
  Löschfrage und ein Label haben neuen Wortlaut, Club-Löschen bleibt auf
  `/admin/clubs`). Dazu `actionTimeout: 10_000` in `playwright.config.ts`,
  damit ein stale Selektor im Test selbst scheitert statt den Worker neu zu
  starten und Folgetests mitzureißen. Neu: `e2e/umbenennen.spec.ts` (Plan-
  und Generations-Umbenennung, Konfliktfall behält die Eingabe) — der Spec fand
  einen echten Fehler: `ActionDialog` warf nach einer Revalidierung
  `showModal()` „already open as a non-modal dialog" (Knoten wird umgehängt,
  `open` bleibt stehen); behoben per `removeAttribute("open")`, bewusst NICHT
  per `close()` (feuert das close-Event → Dialog unmontiert sich sofort).
- **Code-Review + Security-Audit** (2026-09-13, vier parallele Prüfer über
  den Diff seit `c68a8f3` und das ganze Repo): keine harten Standard-
  Verstöße, keine Autorisierungslücke (alle 29 Action-Dateien und Routen mit
  Gate, kein IDOR, Token 192 Bit, Sign-up per Hook zu, Cron `timingSafeEqual`,
  Uploads per Magic Bytes, SQL parametrisiert, RLS überall). Behoben:
  (1) **Rate-Limit** für den KI-Reparaturvorschlag — Tabelle `ki_aufrufe`
  (Migration 0060, RLS), Regel `lib/ki-limit.ts` (20 je 60 Min. je Nutzer,
  Super-Admin ausgenommen); (2) **Prompt-Injection**: `lib/prompt-sicher.ts`
  — kurze Felder einzeilig/gekappt (Hersteller/Modell stehen im System-Prompt
  des Guides; Validator max 80), lange Felder (Symptom, Wissen, Guide-Text)
  als gerahmte Datenblöcke mit „keine Anweisungen"-Ansage, override-fest, weil
  im Wert statt in der Vorlage; (3) **PDF-Signatur** (`%PDF`) statt
  `file.type` in der Handbuch-Pipeline; (4) `getKiZugang(user)` bündelt die
  dreifach wiederholte Regel-Auswertung. HSTS liefert Vercel bereits
  (`max-age=63072000`); `includeSubDomains/preload` bewusst nicht gesetzt.
- **PDF-Handbuch** (2026-09-13): jedes Kapitel beginnt auf einer neuen Seite,
  Fließtext 10 pt statt 11, und die Wort-Bild-Marke steht oben auf der
  Titelseite — als Vektor nachgezeichnet (`zeichneLogo` in
  `lib/manual-pdf.ts`, dieselben Formen wie `components/logo.tsx`), also ohne
  Bild-Asset und scharf in jeder Größe.
- **Standardvorlage** (2026-09-13): der Wartungs-Vorlage heißt jetzt überall
  „Standardvorlage" (Dialog, Hilfe, Einstieg) — mit dem Hinweis, dass sie
  umfassend gedacht ist (rund 20 Punkte) und als Inspiration gilt: kopieren
  und nach Geschmack kürzen, aus 20 werden 5 bis 20. Kein plattformweiter
  Plan (Pläne gehören Nutzer oder Club) — dazu gibt es eine Skizze im Chat,
  nicht umgesetzt.
- **Hilfe auf Stand + Einstiegs-Leitfaden** (2026-09-13): die Anleitung
  (`lib/help-content.ts`) beschreibt wieder die heutige App — Zugang auf
  Einladung, Sortierung im Tabellenkopf, »Verwalten«, Löschfolgen, kompakte
  Übersicht, Vorschauen, Formatierungsleiste, gestufter Tipp-Picker, KI-Regel,
  Node-Systeme, Käfer-Knopf, Verlassen-Modal, Urheberrecht (27 Textstellen,
  Anleitung + Admin-Hilfe). Neu: Reiter **Einstieg** (`/help/einstieg`,
  öffentlich) mit „Worum es geht", EINEM Weg je Zielgruppe (Solo-Sammler:in,
  Club-Mitglied, Club-Owner/-Admin — Wahl per `?ich=`), „Die KI, ehrlich
  erklärt" (inkl. der SPIKE-Rückmeldung als Beispiel), „Tiefer einsteigen"
  und „Probleme melden". Im PDF-Handbuch ist der Einstieg das erste Kapitel.
- **Node-Systeme (Stern SPIKE) im Handbuch-Import** (2026-09-13, Rückmeldung
  aus einem echten Prompt-Lauf): Schalter/Lampen hängen dort einzeln
  adressiert an Nodes („8-SW-17", Lampen bis 288) — keine 8×8-Matrix. Der
  Prompt sagt jetzt ausdrücklich „Column/Row leer lassen, nichts erfinden";
  die Prüfung erkennt Node-Adressierung (`istNodeAdressiert`), meldet dann
  keine fehlende Matrix und die Tipps verlangen keine Rasterpositionen; die
  Vorschau zeigt „Node-System (keine Matrix — so richtig)".
- **Verlassen-Warnung immer als eigenes Modal** (2026-09-13): der native
  Browser-Prompt („Leave site?", beforeunload) ist aus `ui/form-leave-guard.tsx`
  raus — er lässt sich weder übersetzen noch gestalten. Stattdessen fängt der
  Guard bei ungespeicherten Änderungen jeden In-App-Link (Top-Nav, Zurück,
  Reiter) ab und zeigt „Weiter bearbeiten / Verwerfen / Speichern"; Verwerfen
  führt zum angeklickten Ziel. Tab schließen/Neuladen bleibt bewusst ungewarnt.
- **Tipp als Seite + Basis-Formatierung** (Redlining 2026-09-13, 15:11):
  „Tipp hinzufügen" ist eine eigene Seite (`/machines/[id]/tipps/new`) statt
  eines Dialogs. Neues `ui/format-textarea.tsx`: Leiste für fett, kursiv,
  Aufzählung, Link (setzt die Markdown-Zeichen aus `lib/mini-markdown`) plus
  Vorschau mit demselben Renderer wie die Anzeige — im Tipp-Text und in der
  Dokument-Notiz; Dokument-Notizen werden jetzt auch formatiert angezeigt.
- **Tipp-Picker gestuft** (2026-09-13): erst dieses Gerät (vorausgewählt),
  dann weitere Editionen desselben Titels (gleiche OPDB-Gruppe, z. B. Pro ↔
  Premium/LE), dann — zugeklappt — andere Modelle, und getrennt davon ganze
  Generationen (eigene Generation vorn). Ordnung in `lib/tipp-ziele.ts`.
- **Urheberrechts-Hinweis an jedem Upload** (2026-09-13, `ui/urheber-hinweis.tsx`,
  ein Wortlaut): Fotos, Logos, Profilbild, Dokumente, Handbuch-PDF,
  Fehler-Fotos und beide JSON-Importe — wer hochlädt, ist für die Rechte
  verantwortlich, besonders bei »öffentlich«. Bewusst nicht am Feedback-
  Screenshot (Abbild der App selbst, geht nur an den Betreiber).
- **Redlining-Runde Wissensbasis** (Notizen vom 2026-09-13, 14:29): der
  Handbuch-Reiter erklärt gleich im Kopf, wie Handbuch-Daten funktionieren
  (Modell-Ebene, Familie, Autor + Sichtbarkeit, Prompt-Weg, PDF nie
  gespeichert); leere Handbuch- und Guide-Reiter bieten eine aufklappbare
  **Vorschau** mit erfundenen WPC-95-Beispieldaten (`lib/wissen-beispiel.ts`,
  `wissen-vorschau.tsx`) — gerendert mit DENSELBEN Komponenten wie echte
  Einträge, per Test gegen dieselbe Import-Prüfung abgesichert; der
  Ollama-Satz im Guide-Reiter ist weg (Ollama ist auf Vercel kein Weg).
  Dazu (Notiz 14:35): „Handbuch auswerten" ist eine eigene Seite
  (`/machines/[id]/handbuch/auswerten`) statt eines Dialogs — Anleitung,
  Prompt, Einfügefeld, Prüfung und Tipps brauchen Platz und eine URL.
- **KI-Zugang neu geregelt** (2026-09-13, `lib/ki-zugang.ts`): kein
  Plattform-Schlüssel für die Inhalts-Generierung (kostenunsicher — Euro je
  Durchlauf, Menge nicht planbar). Handbuch auswerten, Guide erzeugen und
  Wartungspunkte aus dem Guide per KI in der App: nur Super-Admin — UI sperrt
  Reiter/Knöpfe mit Grund, Server (Route + Actions) prüft dieselbe Regel.
  Einzige Ausnahme: der KI-Reparaturvorschlag läuft für alle über den
  Plattform-Schlüssel. Eigener Anthropic-Schlüssel (BYO) nur noch für den
  Super-Admin. Für alle anderen ist der **Prompt-Weg** der Weg: erklärt in
  `lib/ki-hinweise.ts` (Warum, Schritte, geeignete Modelle mit Stand-Datum,
  Free-Warnung → `ui/prompt-weg.tsx`), und die Import-Prüfung gibt gezielte
  Tipps plus einen kopierbaren Nachfrage-Prompt (`lib/import-tipps.ts`,
  `ui/tipps-vorschau.tsx`). Der Super-Admin kann die KI in der App für sich
  abschalten (Konto → „KI in der App“, `user_settings.ki_in_der_app`,
  Migration 0059) und sieht dann den Prompt-Weg wie alle. Hilfe-Texte
  nachgezogen. E2E `e2e/ki-zugang.spec.ts`.
- **Geteilte Reparaturen überleben das Löschen der Maschine als Tipp**
  (2026-09-13, Stufe 3 — die „Brücke" aus dem Datenmodell-Redesign, ohne
  Rückverweis-Spalte): `deleteMachine`/`deleteMachines` befördern jede
  Reparatur-Freigabe zu einem Tipp am Modell (`lib/reparatur-tipp.ts`:
  `befoerderbar`, `tippAusReparatur`), BEVOR Freigaben und Maschine fallen.
  Reichweite verlustfrei oder gar nicht: platform → öffentlich, genau ein Club
  → Club; mehrere Clubs oder einzelne Personen erlöschen — die Löschfrage
  zählt beides getrennt. Anonyme Freigaben bleiben anonym: neue Spalte
  `knowledge.anonym` (Migration 0058), die drei Wissens-Komponenten zeigen
  dann „Anonym geteilt"; /kuratierung nennt den Autor weiter. Nur beim
  Löschen der MASCHINE — `deleteRepair` löscht. Kein Formularfeld für
  `anonym` (bewusst).
- **Maschine löschen: ehrlich, ohne Waisen, mit Rettung** (2026-09-13, Franks
  Frage „geht damit alles Öffentliche verloren?"): Handbuch/Guide/Tipps hängen
  am Modell und überleben — Reparaturen nicht, und ihre FREIGABEN blieben als
  Waisen in `shares` (kein FK, `artefakt_id` ist polymorph). Jetzt: die
  Löschfrage der Detailseite nennt, was andere verlieren (`lib/loeschfolgen.ts`,
  `getLoeschfolgen`); `deleteMachine`/`deleteMachines`/`deleteRepair` räumen
  Freigaben in derselben Transaktion ab (Migration 0057 holt den Altbestand
  nach); Wissen, das noch an `machine_id` hängt (Upload vor der Modell-
  Zuordnung), wandert ans Modell — beim ersten Zuordnen und vor dem Löschen
  (`umhaengbar`: was am Modell Autor+Typ doppeln würde, bleibt und gilt als
  verloren). Sammel-Löschen bleibt bei einem generischen Satz (keine Query je
  Zeile). E2E: `e2e/loeschen.spec.ts`.
- **Next 16.2.9 → 16.3.5** (2026-09-12): `npm audit` meldete elf Advisories
  gegen 16.2.9, darunter Proxy-Bypass im App Router, DoS über Server Actions,
  RCE in der Image-Optimierung (AVIF) — alle in 16.3.5 geschlossen. Gate:
  tsc, 211 Unit-Tests, Build, E2E 70/70. Bekanntes Rauschen seitdem: der
  Dev-Server loggt einen vom Client abgebrochenen RSC-Stream als
  „⨯ Error: The destination stream closed early" (Next #96704; Fix #96715
  gemerged, erst in 16.4) — in der E2E-Suite ~1× je Test, keine Auswirkung.
  Restliche Audit-Einträge sind Dev-Ketten (`drizzle-kit → @esbuild-kit →
  esbuild`, „Fix" wäre ein Downgrade) — bleiben.
- **Redlining 0.7.8** (2026-09-12): der Absturz „id.replace is not a function"
  beim Annotieren in Formularen mit `<input name="id">` ist upstream in 0.7.6
  behoben (`cssPath` prüft jetzt `typeof id === "string"`); hier angehoben —
  Manifest und Lockdatei zusammen, nach einem versehentlichen `pnpm add`
  einmal `node_modules` neu aufgebaut.
- **Review-Reste 09/2026 abgeräumt** (2026-09-12, verhaltensneutral, Specs
  unverändert grün): `ROLE_LABEL` → `ENUM_LABEL`; `lib/sharing.FreigabeEntwurf`
  ist die eine Quelle (`queries/shares.ts` liefert `ShareScope`, zwei Casts
  weg); `createTipp`, `updateKnowledge`, `hideKnowledge` geben `{ ok: true }`
  zurück, ihre drei Dialoge schließen auf `state.ok`; `ui/rename-dialog.tsx`
  ersetzt die zwei byte-gleichen Umbenennen-Dialoge. Was bewusst blieb: siehe
  „Offen".
- **`status-steuerung.tsx` geprüft** (2026-09-12): sauber — das Formular sitzt
  hinter „Status manuell setzen" und unmontiert sich bei Erfolg, der
  Fehlerpfad lässt die Eingabe stehen. Der Form-Reset-Audit ist damit komplett
  (54 Action-Formulare, betroffen war nur `set-visibility.tsx`).
- **Sign-up-Endpunkt geschlossen** (2026-09-11): der databaseHook in
  `lib/auth.ts` lehnt jede Konto-Anlage ohne `claiming`-Einladung ab (Ausnahme:
  Bootstrap). Damit greift die Sperre auch am rohen
  `POST /api/auth/sign-up/email`, den die Server Action nicht abdeckt.
  `disableSignUp` bleibt bewusst `false` — der Schalter sitzt im selben
  Endpunkt-Handler, den der Einladungsfluss selbst aufruft. Die drei Tests in
  `e2e/registrierung.spec.ts` behaupten jetzt Einladungspflicht.
- **Sichtbarkeit wirkt sofort** (2026-09-11): zwei Ursachen — die Action
  revalidierte die Modellseite gar nicht, und React 19 setzte das Formular
  zurück. Beides behoben, Regressionstest `e2e/sichtbarkeit.spec.ts`.
- **Zugang wieder auf Einladung** (2026-09-11): Selbst-Registrierung ist nicht
  mehr möglich. Alle sechs „Konto erstellen"-Stellen auf Start, Funktionen,
  Preview, Login und /tour zeigen jetzt „Zugang anfragen" (mailto); /register
  zeigt ohne Einladungs-Token kein Formular; `registerAccount()` lehnt ohne
  Einladung ab (Ausnahme: Bootstrap auf leerer Installation). Den rohen
  Better-Auth-Endpunkt schließt der databaseHook (Eintrag oben).
- **/tour** (2026-09-11): englischer One-Pager zum Weitergeben — öffentlich,
  aber NICHT in der Navigation verlinkt und mit `robots: noindex` (Vorbild:
  /log). Zeigt Betrieb zuerst (Inventar, Fehler/Reparaturen, Wartung, QR am
  Gerät mit echtem Etikett- und Scorecard-Beispiel, Turniermodus, KI) und
  benennt in einem eigenen Abschnitt ehrlich, was fehlt. Einzige englische
  Fläche im Repo; eine englische App-Version wäre eine eigene Edition, keine
  Übersetzung.
- **Redlining-Runde 3** (Notiz vom 2026-09-10, 17:08): die Wissensbasis
  (/modelle) ist nach Modell, Baujahr und Generation sortierbar — die dichte
  Ansicht ist dafür eine echte Tabelle mit `SortKopf` geworden (Karten bleiben
  als zweite Ansicht). Die Generation stand dort vorher gar nicht zur
  Verfügung: `getKnowledgeModels` holt sie jetzt per LEFT JOIN, für eine
  Familie zählt die erste Edition, die eine trägt.
- **Redlining-Runde 2** (Notizen vom 2026-09-10, 15:24): Kacheln der Übersicht
  gleich hoch mit oben bündigen Icons; die zwei Sammel-Leisten der
  Maschinenliste zu EINER zusammengefasst, Einstieg ist ein Knopf „Verwalten"
  in der Steuerzeile (Modus lebt in der URL, `?verwalten=1`, bewusst nicht
  gemerkt); die Wissensbasis bekommt einen Karten/Listen-Umschalter (Cookie
  `wissenView`) und startet als Liste; /machines startet ebenfalls als Tabelle.
- **Redlining-Runde 1** (Notizen vom 2026-09-10): Sortierung sitzt im
  Tabellenkopf (`ui/sort-kopf.tsx`, `/machines` + `/admin/modelle`; Select nur
  noch in der Kartenansicht), neue Spalte „Hinzugefügt", einheitliche
  Club-Spalte wird ausgeblendet (`lib/tabelle.ts`), Dashboard startet als
  Liste, fünf Kacheln in einer Zeile, leere Abschnitte weg (mit
  „Alles erledigt"-Zeile), Bereichswahl gilt seitenübergreifend
  (`lib/bereich.ts`, Cookie `bereich` mit `path=/`; `/machines` jetzt
  mehrfach wählbar wie das Dashboard).

- **UX-Konsolidierung** aller Seiten auf ein Muster (kompakte Zeilen, Icon-
  Aktionen, Neu/Ändern im `<dialog>`, Unmögliches ausgegraut mit Grund, Actions
  geben `FormState` zurück statt zu werfen) — Spec mit den bewusst offenen
  Punkten: `docs/superpowers/specs/2026-09-02-ux-konsolidierung-design.md`.
  Offen dort: Prompts-Karte als Ganzes, doppeltes Anbieter-Feld in der
  Prompt-Refinery, Zurück-Link der Modellseite. (Die zwei Sammel-Leisten der
  Maschinenliste sind mit Runde 2 zu einer zusammengefasst.)
- **Modell-Familie**: baugleiche OPDB-Editionen (gleiche ersten zwei Segmente,
  `opdb_machine_ref`) teilen Wissen, Guides, Tipps, Freigaben und Generation,
  ohne dass Katalogzeilen verschmelzen (CONTEXT.md „Familie", Datenmodell §2).
- **Migrationslog** der produktiven DB mit dem Journal abgeglichen (`db:status`,
  `db:reconcile`); Regel: produktiv nur `db:migrate`, `db:push` nur E2E —
  Spec: `docs/superpowers/specs/2026-09-02-migrationslog-abgleich-design.md`.

## Offen, aber aktuell geringer Nutzen

- **Globale Suche** (Feedback 2026-09-17, „Suchfeld für die komplette Seite"):
  ein Suchfeld in der Nav über Maschinen (`maschinenFuer`) und Hilfe-Abschnitte
  (`filtereHilfe`) — beide Regeln existieren, es fehlt nur die Seite/Palette.
  Zurückgestellt, weil /machines und /help je ein eigenes Suchfeld haben.

- ~~**`npm run lint` meldet vorbestehende Fehler**~~ — erledigt 2026-10-15
  (1.86): vier deutsche Anführungszeichen schlossen mit `"` statt “ (auch ein
  sichtbarer Tippfehler); `qr-print.tsx`: Mount-Merker per
  `useSyncExternalStore`, der localStorage-Restore bleibt bewusst ein Effekt
  (erster Render muss dem Server gleichen) — begründete Lint-Ausnahme.
  `npm run lint` ist grün.

- **Review 09/2026 — was nach dem Abräumen bewusst blieb:** der Rollen-Dialog
  (`admin-user-roles.tsx` ↔ `member-actions.tsx`) bleibt zweimal gebaut — eine
  Extraktion bräuchte ≥ 8 Props, und das „Wo?"-Select koppelt `setOrt` an
  `setRolle`; netto null Zeilen bei einer Datei mehr. `add-member-form` und
  `invite-user-form` schließen weiter auf `ok || message`, weil `inviteMember`
  legitim eine lesbare `message` liefert. Die Dialog-Fußzeile (Abbrechen +
  Submit) steht in 14 Formularen gleich — Nachbarcode, eigene Entscheidung.

- **Fork** (`knowledge_overrides` `typ='fork'` + vorhandenes
  `knowledge.forked_from_id`): einen fremden Eintrag als eigenen übernehmen.
  *Bewusst zurückgestellt (Entscheidung 2026-07-31).* Mit dem vorhandenen
  Editor inzwischen günstiger zu bauen; Bedarf abwarten.
- **Revision wiederherstellen**: der Verlauf ist ansehen-only (v1). Restore wäre
  ein kleiner Folgeschritt: aktuellen Stand als Revision sichern + UPDATE mit
  den Revisionsdaten („Wiederhergestellt aus Verlauf").

## Architektur-Review 08/2026 — offene Punkte

Der Review vom 10.08.2026 hat sechs Kandidaten ergeben; alle sind umgesetzt und
auf `main` (Fälligkeit, Betriebsstatus, `getMachineDetail`, KI-Anbieter-Seam,
gemeinsame Prüfkette für KI- und Einfüge-Pfad, reine Rechte-Regeln). Nachgezogen
wurden außerdem die Autorisierung in `db/queries/`, der Status-Trichter und die
Aufteilung von `queries.ts` nach Themen.

**Noch zu tun:**

- **Lauf mit echtem Modell.** Der einzige ungeprüfte Teil: ob Claude/Ollama/MLX
  die Prompts schemakonform beantworten. Alles drumherum ist abgedeckt
  (`manual-extract.integration.test.ts` fährt die Kette mit echtem PDF und
  gefälschtem Modell). Von Hand zu prüfen: Handbuch-Upload mit `anthropic` und
  mit `auto` (Eskalation), Guide erzeugen (Websuche, `pause_turn`),
  Wartungsplan-Import — bei Bedarf zusätzlich mit `AI_PROVIDER=ollama`.

**Bewusst nicht gebaut:**

- **`formAction`-Wrapper** (`FormState` als Union mit `code`, plus ein Wrapper,
  der geworfene Gates in Werte übersetzt). *Entscheidung 2026-08-11, präzisiert
  2026-09-02:* FACHREGELN (letzter Owner, Standard-verwaltet, Platzhalter …)
  geben seit der UX-Konsolidierung `FormState` zurück und laufen über
  `ui/action-form.tsx`; nur AUTH-Gates (`darf*`, `require*`) werfen weiter —
  genau die Trennung, die hier gemeint war. Die
  Oberfläche riegelt an 15 Stellen über `darf` ab, bevor eine Aktion angeboten
  wird, und sechs E2E-Tests belegen das — ein geworfenes „darfst du nicht"
  erreicht nur, wer die UI umgeht, und dafür ist eine Error-Boundary die
  richtige Antwort. Die wertvolle Hälfte (stille Verweigerungen beseitigen) ist
  bereits umgesetzt. Wer es doch baut: `redirect()` wirft intern, ein Catch-All
  muss mit `unstable_rethrow` schützen.
- **Autorisierungs-Parameter für `getMachineFaults`, `getLetzteWartung`,
  `getNeueFehlerSeitGestern`, `getMaintenanceTasks`, `getRepairShares`.** Ihr
  einziger Aufrufer ist `getMachineDetail`, das `requireMachineAccess` schon
  ausgeführt hat und dieselbe ID weiterreicht — ein Parameter wäre dort
  Zeremonie plus eine zweite Autorisierungsabfrage je Aufruf.

## Phase-3-Rest (bewusst zurückgestellt)

- **`derived_knowledge_id`** — *in anderer Form umgesetzt (2026-09-13):* eine
  geteilte Reparatur wird beim Löschen der Maschine zum Tipp befördert
  (`lib/reparatur-tipp.ts`). Ohne Rückverweis-Spalte, weil die Reparatur
  danach nicht mehr existiert. Reparatur-Sharing bleibt in
  `shares`/`share_targets` (Kosten-Projektion + Anonymität); ein manuelles
  „Befördern" zu Lebzeiten der Maschine gibt es nicht — Bedarf abwarten.
