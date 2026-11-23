# Umfragen — Nutzer-Feedback mit persönlichem Link

Stand 2026-11-23 · Entscheidungen Frank im Gespräch 2026-11-23 · Prototyp:
`scratchpad/umfrage-prototyp.html` (Sitzung 2026-11-23, nicht im Repo — die
Fragen der ersten Umfrage stehen unten vollständig).

## Absicht

Frank will von den Nutzern wissen, was hilft, was nervt, was fehlt — und ob sie
sich an KI-Kosten beteiligen oder selbst hosten würden. Jede eingeladene Person
bekommt einen **persönlichen Link**, beantwortet die Umfrage **Frage für Frage**
am Handy, ohne sich anzumelden. Frank sieht die Auswertung im Admin, erinnert
Säumige per Knopf und macht aus Freitext-Antworten mit einem Klick
Feedback-Einträge.

Das ist **keine Einmal-Aktion**: „we might do reviews later again". Umfragen
werden deshalb im Admin **angelegt und bearbeitet** (Fragen-Editor), nicht im
Code definiert.

## Begriffe (Glossar-Ergänzung für CONTEXT.md)

- **Umfrage** — eine Befragungsrunde mit Titel, Fragen, Einladungstext und
  Laufzeit. Eine spätere Runde ist eine neue Umfrage (Kopie der alten).
  _Avoid_: Review, Survey, Fragebogen (als Entitätsname)
- **Frage** — ein Schritt der Umfrage, mit Typ (siehe unten).
- **Teilnahme** — eine eingeladene Person in einer Umfrage: persönlicher Link,
  Status (offen / angefangen / fertig), Einladungs- und Erinnerungsdatum.
- **Antwort** — der Wert einer Teilnahme zu einer Frage.

## Ziele

1. Umfrage im Admin anlegen, Fragen bearbeiten, Vorschau als Teilnehmer.
2. Einladen: Frank wählt Personen aus der Nutzerliste (**leer vorausgewählt**,
   Suche, Häkchen), Mail mit persönlichem Link — Versand per Knopf mit Rückfrage.
3. Teilnehmer-Ansicht: Startseite (Dauer, „nichts ist Pflicht"), **eine Frage je
   Bildschirm**, Zurück/Weiter, „Überspringen" bei unbeantworteter Frage,
   Einzelauswahl springt nach kurzem Zeigen von selbst weiter, **jede Antwort
   sofort gespeichert**, Fertig-Seite mit „Du hast N von M beantwortet" und
   „Antworten durchsehen". Änderbar bis zum Ende der Laufzeit.
4. **Erinnerung**: Knopf „Erinnerung senden …" mit Vorschau und Rückfrage, geht
   an alle Teilnahmen, die nicht „fertig" sind. Nichts geht automatisch.
5. Auswertung je Frage-Typ (siehe unten), Teilnahme-Liste, Freitext gesammelt
   mit „→ Feedback".
6. **Meinungen anonym**: in der Auswertung erscheinen Antworten ohne Namen. Nur
   Fragen mit dem Schalter **„mit Namen auswerten"** (z. B. Beitrag,
   Selbst-hosten, Stammtisch-Info) zeigen den Namen — sonst könnte Frank nicht
   nachfassen. Die Teilnahme-Liste (wer hat geantwortet) zeigt immer Namen.
7. „Als neue Umfrage kopieren" für die nächste Runde.

## Nicht-Ziele

- Kein automatischer Versand (weder Einladung noch Erinnerung) — Frank drückt
  den Knopf (wie Rundmail; siehe Memory „Rundmail: Frank verschickt selbst").
- Keine öffentlichen/anonymen Links ohne Einladung, kein Teilen per QR.
- Keine Bedingungslogik jenseits des einen Falls „Bewertung der in Frage X
  gewählten Optionen" (Typ `bewertung`, siehe unten) und des
  „Was hält dich ab?"-Freitexts an einer exklusiven Option.
- Kein Export (CSV) in dieser Runde.
- Kein Zahlungsweg: die Beitragsfrage fragt nur Bereitschaft ab.

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es technisch läuft)

- Die Umfrage verspricht Anonymität, die es nicht gibt. Die DB verknüpft
  Antworten mit der Teilnahme (sonst wäre Ändern unmöglich). Der Text sagt
  deshalb wahrheitsgemäß: **„In der Auswertung erscheinen deine Antworten ohne
  deinen Namen"** — und bei „mit Namen"-Fragen steht an der Frage „Diese Antwort
  sieht der Admin mit deinem Namen". Nie das Wort „anonym" ohne diese
  Einschränkung.
- Eine laufende Umfrage, deren Fragen sich unter den Antworten ändern.
- Ein Link, der fremde Antworten zeigt oder erratbar ist.
- Ein Formular, das am Handy nicht bedienbar ist (Hauptnutzung).

## Lebenszyklus einer Umfrage

`entwurf` → `laufend` → `geschlossen`

- **entwurf**: Fragen, Texte, Laufzeit frei bearbeitbar; Vorschau; Testmail an
  sich selbst. Noch keine Einladungen.
- **laufend**: beginnt mit dem ersten Einladungsversand. **Fragen gesperrt**
  (ausgegraut mit Grund „Die Umfrage läuft — Fragen sind gesperrt, damit
  Antworten zu ihren Fragen passen"). Erlaubt: weitere Personen einladen,
  erinnern, Laufzeit verlängern, Mail-/Erinnerungstext ändern, schließen.
- **geschlossen**: per Knopf oder automatisch nach `endet_am` (Prüfung beim
  Aufruf — kein Cron nötig). Links zeigen „Diese Umfrage ist beendet. Danke!";
  Auswertung bleibt. **Wieder öffnen** (Claudes Entscheidung): ein neues Ende
  in der Zukunft setzen → wieder `laufend` — gilt für beide Arten des
  Schließens; typischer Fall: Laufzeit vorbei, zu wenige Antworten.

**Testlauf (Frank, 2026-11-23):** Im Entwurf erzeugt „Testlauf" eine
Test-Teilnahme für Frank selbst (`test = true`) mit echtem Link — Antworten
speichern, Fertig-Seite, Ändern: der volle Weg. Test-Teilnahmen zählen nie in
Auswertung, Erinnerung oder Zahlen, starten die Umfrage nicht und werden beim
ersten echten Einladungsversand gelöscht. Ändert Frank eine Frage, verfallen
die Testantworten zu dieser Frage. Die Teilnehmer-Seite zeigt im Testlauf ein
Band „Testlauf — zählt nicht".

Die Übergänge und Sperren sind **eine reine Regel** (`lib/umfrage.ts`), die UI
und Actions gleich prüfen (Admin-UX: Unmögliches ausgegraut mit Grund).

## Frage-Typen (deckt den Prototyp vollständig ab)

| Typ | Teilnehmer sieht | Einstellungen | Auswertung |
|---|---|---|---|
| `einzel` | Knöpfe untereinander oder nebeneinander, springt weiter | Optionen; optional **Gruppen** (z. B. „monatlich" / „oder einmalig" — EINE Auswahl über alle Gruppen); optional Option „mit Betrags-/Textfeld" (z. B. „anderer Betrag") | Balken je Option |
| `mehrfach` | Chips | Optionen; optional **max. N**; optional **exklusive Option** („kaum/gar nicht" — wählt alle anderen ab) mit eigenem Folge-Freitext („Was hält dich davon ab?"); optional Freitextfeld „Etwas anderes?" | Balken je Option + Freitexte |
| `skala` | 0–10 (Grenzen einstellbar) mit Beschriftung der Enden, springt weiter | von/bis, Beschriftungen | Durchschnitt + Verteilung |
| `bewertung` | je Option, die in einer **früheren `mehrfach`-Frage** gewählt wurde: gut / geht so / schlecht (Lucide-Daumen, **keine Farb-Emojis**) + optionaler Satz; Frage entfällt, wenn dort nichts gewählt | Bezugsfrage | gestapelter Balken je Option + Sätze |
| `freitext` | mehrzeiliges Feld | Platzhalter | Liste mit „→ Feedback" |

Jede Frage hat zusätzlich: Titel, optionalen Hinweis, optionalen **Ausklapptext**
(Überschrift + Text, eingeklappt — z. B. „Was du dafür brauchst"), Abschnitts-
Überschrift (z. B. „Wie du ihn nutzt"), Schalter **„mit Namen auswerten"**.

Keine Frage ist Pflicht.

## Die erste Umfrage (als Vorlage mitliefern)

„Neue Umfrage" bietet **leer** oder **„Vorlage: Wie läuft's? (11/2026)"**. Die
Vorlage ist eine Konstante im Code (`lib/umfrage-vorlagen.ts`) und erzeugt
einen Entwurf, den Frank im Editor weiter anpasst:

1. *Wie du ihn nutzt* · `mehrfach` — Wofür nutzt du den Pinball Manager?
   Maschinen verwalten · Fehler melden/verfolgen · Reparaturen dokumentieren ·
   Wartungspläne & Termine · Handbuch-Fakten nachschlagen · QR-Codes/Scorecards
   drucken · Club organisieren · **kaum/gar nicht** (exklusiv, Folge-Freitext
   „Was hält dich davon ab?"). (KI-Reparaturvorschlag bewusst NICHT — offen, ob
   er in Production läuft.)
2. `einzel` — Wie oft nutzt du ihn? jede Woche · jeden Monat · seltener · nur
   ausprobiert
3. `einzel` — Wo nutzt du ihn meistens? Handy an der Maschine · am Rechner · beides
4. *Wie gut er ist* · `skala` 0–10 — Würdest du ihn einem Flipper-Freund
   empfehlen? (0 · auf keinen Fall / 10 · auf jeden Fall)
5. `bewertung` zu Frage 1 — Wie gut klappen deine Funktionen?
6. `freitext` — Was hat zuletzt genervt oder nicht geklappt?
7. `freitext` — Was gefällt dir am meisten?
8. *Was als Nächstes kommt* · `mehrfach` max. 2 + „Etwas anderes?" — Was soll
   als Nächstes kommen? Handbuch-Fakten für mehr Modelle · Fehlerdiagnose per
   Foto · Ersatzteile/Lager · mehr Club-Funktionen · Export/Druck · offline an
   der Maschine
9. `einzel` mit Gruppen, **mit Namen** — Würdest du dich an den KI-Kosten
   beteiligen? Hinweis: „KI-Fehlersuche, Handbücher umwandeln und andere
   KI-Hilfe in der App kosten bei jedem Durchlauf Geld — deshalb sind sie
   bisher dem Admin vorbehalten. Mit Beiträgen könnten wir sie für alle
   freischalten. Unverbindlich: es geht nur darum, ob sich das lohnt."
   monatlich: 0 € · 2 € · 5 € · 10 € — oder einmalig: 10 € · 20 € · 50 € ·
   anderer Betrag (Betragsfeld)
10. `einzel`, **mit Namen** — Hättest du Interesse an einer eigenen, selbst
    betriebenen Version? Hinweis + Ausklapptext „Was du dafür brauchst"
    (Rechner/Server mit Node.js 20+ oder eigenes Vercel-Konto · Postgres, z. B.
    Supabase · Vercel-Blob-Speicher · optional Resend für Mails · optional KI:
    eigener Anthropic-Schlüssel oder lokales Modell über Ollama · etwas Übung
    mit git/npm, Schritte im README · Updates selbst einspielen). ja, würde ich
    machen · vielleicht, mit Hilfe · nein, gehostet reicht mir
11. *Zum Schluss* · `einzel`, **mit Namen** — Der AI-Stammtisch geht bald
    weiter — möchtest du darüber informiert werden? ja, gerne · nein danke

Einladungsmail (Vorlage, editierbar): Betreff „Wie läuft's mit dem Pinball
Manager? 5 Minuten für deine Meinung"; Text sinngemäß wie im Prototyp, Dauer
„etwa 2 Minuten, mit ein paar Sätzen etwa 5". Der Knopf „Zur Umfrage" und der
Hinweis „persönlicher Link, nicht weiterleiten, läuft am … ab" kommen fest aus
dem Code (wie bei den E-Mail-Vorlagen — ein bearbeiteter Text kann den Link
nicht entfernen).

## Wie es gebaut wird (entschieden)

- **Muster der Repo**: Entscheidungen in reine Module, I/O ruft sie
  (CLAUDE.md). `lib/umfrage.ts`: Frage-Definitionen validieren (zod),
  Antwort gegen Frage prüfen, relevante Fragen (Bewertung entfällt ohne
  Bezugswahl), Fortschritt/„fertig", Status-Übergänge und Sperr-Gründe,
  Auswertung je Typ, Anonymisierung der Auswertung. Vitest.
- **Datenmodell** (Drizzle, neue Migration, **jede Tabelle
  `ENABLE ROW LEVEL SECURITY`**):
  - `umfragen` — titel, einleitung, status, endet_am, mail_betreff, mail_text,
    erinnerung_betreff, erinnerung_text, created_by, Zeitstempel.
  - `umfrage_fragen` — umfrage_id, position, typ, abschnitt, titel, hinweis,
    ausklapp_titel, ausklapp_text, einstellungen (jsonb, je Typ per zod
    geprüft), mit_namen.
  - `umfrage_teilnahmen` — umfrage_id, user_id, token (unique, unerratbar),
    test (boolean), eingeladen_am, erinnert_am, begonnen_am, fertig_am;
    unique (umfrage_id, user_id, test). `user_id` **cascade** beim Löschen des
    Kontos (Claudes Entscheidung): passt zum Versprechen der Datenschutzseite
    „Konto löschen … samt zugehöriger Daten"; frühere Auswertungen werden
    dadurch kleiner.
  - `umfrage_antworten` — teilnahme_id, frage_id, wert (jsonb), updated_at;
    unique (teilnahme_id, frage_id) → Upsert je Antwort.
- **Persönlicher Link** `/u/<token>` (öffentliche Route, kein Login; `/u` liegt
  nicht in den geschützten Präfixen von `src/proxy.ts` — dort ist nichts zu ändern). Speichern je Antwort über eine Route/Action, die
  NUR den Token prüft — Token passt, Umfrage `laufend`, Frage gehört zur
  Umfrage, Wert passt zur Frage. Geschlossen/unbekannt → freundliche Seite,
  kein Hinweis, ob ein Token existiert.
- **Admin** unter `/admin/umfragen` (Super-Admin, Reiter in admin-nav):
  Liste (Titel, Status, x/y geantwortet) → Detail mit Reitern **Fragen** (Editor),
  **Einladen**, **Auswertung**. Editor nach Franks Admin-Muster: eine Zeile je
  Frage mit Icons (bearbeiten, nach oben/unten, löschen), Bearbeiten im nativen
  `<dialog>`, gesperrt ausgegraut mit Grund.
- **Mails** über `lib/email.ts` (`sendeMail` → `mail_log`), Renderer wie die
  Plattform-Einladung, Vorschau = derselbe Renderer, Testmail an sich selbst.
- **→ Feedback** legt einen `feedback`-Eintrag an (typ `verbesserung`,
  created_by = Frank, Beschreibung = Antworttext + „aus Umfrage ‚…', Frage ‚…'"),
  merkt sich das an der Antwort, damit der Knopf danach „✓ angelegt" zeigt.
- **Look**: App-Theme (Tokens aus globals.css, hell/dunkel), mobil zuerst,
  Lucide-Icons, keine Farb-Emojis.

## Dem Bauenden überlassen

Komponenten-Schnitt, ob Speichern als Server Action oder Route Handler (Polling
gibt es nicht — eine Antwort je Request), genaue Texte der Admin-Oberfläche,
Darstellung der Auswertung (Balken wie im Prototyp genügen).

## Randbedingungen

- Produktive DB: Migration nur nach Plan → E2E-Probe → Franks „go";
  `db:status` vor/nach `db:migrate`.
- Kein Versand aus der Sitzung heraus; Adressen nicht ins Repo.
- Keine neuen Abhängigkeiten.
- In-App-Hilfe: Admin-Hilfe um „Umfragen" ergänzen; CONTEXT.md um die Begriffe.
- **Datenschutzseite** (Frank, 2026-11-23): Claude entwirft einen kurzen
  Absatz „Umfragen" für `src/app/datenschutz/page.tsx` (was gespeichert wird,
  wer es sieht, welche Antworten mit Namen, Löschung mit dem Konto). Er geht
  erst mit Franks Freigabe des Wortlauts in einen Commit.
- APP_VERSION je Commit.
