# Handbuch-Lauf in der Admin-Oberfläche — Implementierungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine Admin-Seite `/admin/handbuch-lauf`, nur im Dev-Betrieb, auf der Frank Handbücher aus `input/manuals/_katalog.csv` filtert, mehrfach auswählt und als bezahlten Lauf mit Kostenbremse umwandelt.

**Architecture:** Drei reine Module (Katalog lesen/schreiben + Wählbarkeit, Kostenbremse mit Kalibrierung, Runner-Logik mit injizierten Abhängigkeiten) tragen alle Entscheidungen und haben Vitest. Ein Runner-Singleton auf `globalThis` im Dev-Server führt die Warteschlange aus und ruft dieselbe Pipeline wie die App (`extractManualFactsStream`). Die Seite lädt Katalog + DB-Daten serverseitig, Befehle gehen über Server-Aktionen, der Stand kommt per Polling von einem GET-Route-Handler.

**Tech Stack:** Next.js 16 (App Router, Server Actions), React 19, Drizzle, Vitest, Tailwind v4, Lucide.

**Spec:** [docs/superpowers/specs/2026-11-22-handbuch-lauf-admin-design.md](../specs/2026-11-22-handbuch-lauf-admin-design.md)

## Global Constraints

- Seite, Route und Aktionen nur bei `process.env.NODE_ENV === "development"`, sonst `notFound()`; zusätzlich `requireUser()` + `isSuperAdmin()` in jeder Aktion und im Route-Handler (das Layout schützt nur die Seite).
- Pipeline-Aufruf exakt: `extractManualFactsStream({ userId, ziel: { machineId: null, modelId, hersteller, modell }, visibility: "oeffentlich", file, attest: true, provider: "anthropic" })`; `attest` nur nach dem Pflicht-Häkchen „Ich besitze die Handbücher bzw. die Rechte daran".
- Kein PDF wird abgelegt: `readFile` → `new File([bytes], name, { type: "application/pdf" })` → Pipeline. Nichts unter `public/`, kein Blob, keine Kopie.
- Katalog-Pfad: `process.env.HANDBUCH_KATALOG ?? "input/manuals/_katalog.csv"`; PDF-Pfad = `join(dirname(katalog), zeile.ziel)`. Grenze in `join(dirname(katalog), "_lauf-grenze.json")` als `{ "grenzeUsd": number }`, Vorgabe 50.
- „ausgegeben" = Σ `kosten_usd` aller Katalogzeilen. Grenze ist eine Gesamtsumme, nie je Start.
- Kalibrierung: `faktor = max(1, Σ kosten_usd ÷ Σ kosten_schaetzung)` über alle Zeilen mit beiden Werten; Start-Bedingung `ausgegeben + 1.25 × faktor × schaetzung ≤ grenze`.
- Familien-Treffer zählt **jeden** `knowledge`-Eintrag mit `typ = 'handbuch_fakten'` an einem Modell derselben Familie (`opdb_machine_ref`), jeder Autor, jede Sichtbarkeit.
- Nach zwei Fehlern in Folge hält der Lauf an. Es läuft immer genau ein Handbuch.
- Domain-Namen deutsch (CONTEXT.md), Infrastruktur englisch. Supabase-Pooler: Abfragen nacheinander `await`en, keine Salven.
- Vor Next-Code: `node_modules/next/dist/docs/01-app/02-guides/server-actions.md` und `forms.md` lesen.
- **Kein Commit** in diesem Plan — Frank committet nur auf ausdrücklichen Zuruf. Jede Task endet mit „Tests grün, uncommitted".
- Der bezahlte Lauf gegen Production wird nie von Claude ausgelöst. Die E2E-Probe (Task 6) braucht Franks go.

## Review Focus

1. **Wiederholte Fehlerzeile:** `kosten_usd` wird addiert, nie überschrieben — sonst „vergisst" die Bremse bezahltes Geld. → Test in Task 1 (`bucheErgebnis`).
2. **Katalog zwischendurch extern geändert** (Frank hat ihn in Numbers offen und speichert): der Runner liest die Datei vor jedem Schreiben neu und ändert nur die eine Zeile (per `ziel`), statt einen alten Stand zurückzuschreiben. → Test in Task 3.
3. **Doppelt gewählt / während des Laufs dasselbe dazugenommen:** Warteschlange ohne Dubletten, die laufende Zeile wird nicht noch einmal eingereiht. → Test in Task 3.
4. **Hot-Reload im Dev-Server:** ein zweiter Import des Moduls darf keinen zweiten Runner erzeugen (`globalThis`-Singleton). → Test in Task 3 (`holeRunner` zweimal = dasselbe Objekt).
5. **PDF fehlt auf der Platte** oder Katalogzeile ohne `model_id`: Zeilenfehler mit Grund („Datei fehlt"), kein Absturz, kein Abbruch des Laufs, keine Kosten. → Test in Task 3.

---

### Task 1: Katalog — lesen, schreiben, Wählbarkeit (rein)

**Files:**
- Create: `src/lib/handbuch-katalog.ts`
- Test: `src/lib/handbuch-katalog.test.ts`

**Interfaces:**
- Produces:
  - `type KatalogZeile = Record<string, string>` (Spalten wie in der Kopfzeile, u. a. `ziel`, `hersteller`, `titel`, `jahr`, `art`, `seiten`, `textzeichen` (Werte „Scan"/„Text"), `model_id`, `modell`, `besitzer`, `charge`, `umwandlung`, `datum_umwandlung`, `kosten_schaetzung`, `kosten_usd`)
  - `type Katalog = { spalten: string[]; zeilen: KatalogZeile[]; zeilenende: "\n" | "\r\n" }`
  - `parseKatalog(text: string): Katalog` — wirft bei `"` im Text und bei fehlenden Pflichtspalten (`ziel`, `model_id`, `charge`, `umwandlung`, `datum_umwandlung`, `kosten_schaetzung`, `kosten_usd`)
  - `serialisiereKatalog(k: Katalog): string` — gleiche Spaltenreihenfolge, gleiches Zeilenende, `;` in Werten → `,`
  - `type FamilienTreffer = { von: string; sichtbarkeit: "privat" | "club" | "oeffentlich" }`
  - `type Waehlbarkeit = { waehlbar: true } | { waehlbar: false; grund: string }`
  - `waehlbarkeit(z: KatalogZeile, treffer: FamilienTreffer | undefined): Waehlbarkeit`
  - `bucheErgebnis(z: KatalogZeile, e: { ok: true; datum: string; kosten: number } | { ok: false; fehler: string; datum: string; kosten: number }): KatalogZeile` (neue Zeile, Eingabe unverändert)
  - `ausgegeben(zeilen: KatalogZeile[]): number`

- [ ] **Step 1: Failing tests schreiben**

```ts
describe("parseKatalog / serialisiereKatalog", () => {
  it("liest Semikolon + CRLF und schreibt byte-gleich zurück", () => {
    const text = "ziel;model_id;charge;umwandlung;datum_umwandlung;kosten_schaetzung;kosten_usd;frei\r\na.pdf;m1;1a;offen;;0.07;;x\r\n";
    expect(serialisiereKatalog(parseKatalog(text))).toBe(text);
  });
  it("bricht bei Anführungszeichen ab", () => { expect(() => parseKatalog('ziel;…\r\n"a";…')).toThrow(/Anführungszeichen/); });
  it("bricht ab, wenn eine Pflichtspalte fehlt", () => { expect(() => parseKatalog("ziel;model_id\n")).toThrow(/kosten_usd/); });
});
describe("waehlbarkeit", () => {
  it("offen + Charge + kein Treffer → wählbar", …toEqual({ waehlbar: true }));
  it("Familien-Treffer → gesperrt mit Autor und Sichtbarkeit", () =>
    expect(waehlbarkeit(zeile({}), { von: "Averell Lee", sichtbarkeit: "privat" }))
      .toEqual({ waehlbar: false, grund: "hat schon Fakten (Averell Lee, privat)" }));
  it("„offen (über 50 MB, erst teilen)" → gesperrt „über 50 MB"", …);
  it("übersprungen + art Schaltplan → „übersprungen: Schaltplan"", …);
  it("ohne Charge → „keine Charge"", …);
  it("erledigt → „erledigt am 2026-11-23"", …);
  it("Fehler: … → wieder wählbar", () => expect(waehlbarkeit(zeile({ umwandlung: "Fehler: Claude überlastet" }), undefined)).toEqual({ waehlbar: true }));
});
describe("bucheErgebnis", () => {
  it("Erfolg setzt erledigt, Datum, Kosten", …);
  it("addiert Kosten bei einer wiederholten Fehlerzeile", () =>
    expect(bucheErgebnis(zeile({ umwandlung: "Fehler: x", kosten_usd: "0.04" }), { ok: true, datum: "2026-11-23", kosten: 0.13 }).kosten_usd).toBe("0.17"));
  it("Fehler schreibt „Fehler: <Text>" ohne Semikolon", …);
});
describe("ausgegeben", () => { it("summiert kosten_usd, leere Zellen = 0", …toBeCloseTo(0.39)); });
```

- [ ] **Step 2: `npx vitest run src/lib/handbuch-katalog.test.ts` — FAIL (Modul fehlt)**
- [ ] **Step 3: Modul implementieren.** Zeilenende aus der ersten Zeile erkennen; letzte Leerzeile beim Parsen ignorieren, beim Schreiben wieder anhängen. Kosten mit `toFixed(2)`. Erledigt-Wert ist genau `erledigt`.
- [ ] **Step 4: Test erneut — PASS; `npm test` gesamt grün**

---

### Task 2: Kostenbremse kalibriert sich (rein)

**Files:**
- Modify: `src/lib/lauf-budget.ts`
- Test: `src/lib/lauf-budget.test.ts`

**Interfaces:**
- Produces:
  - `kalibrierFaktor(werte: { schaetzung: number; ist: number }[]): number` — `max(1, Σist ÷ Σschaetzung)`, leer → 1
  - `darfWeiter(opts: { bisher: number; schaetzung: number; grenze: number; faktor: number }): boolean` — `bisher + LUFT × faktor × schaetzung ≤ grenze + 1e-9`
  - `reichtFuer(opts: { bisher: number; grenze: number; faktor: number; schaetzungen: number[] }): number` — wie viele der Schätzungen der Reihe nach noch durch `darfWeiter` passen, wenn jede als `faktor × schaetzung` gebucht wird
  - `preisFuer`, `kostenUsd`, `gebuchteKosten` unverändert

- [ ] **Step 1: Tests anpassen/ergänzen**

```ts
it("kalibrierFaktor aus der E2E-Probe", () =>
  expect(kalibrierFaktor([{ schaetzung: 0.06, ist: 0.13 }, { schaetzung: 0.07, ist: 0.26 }])).toBeCloseTo(3.0, 1));
it("kalibrierFaktor nie unter 1", () => expect(kalibrierFaktor([{ schaetzung: 1, ist: 0.5 }])).toBe(1));
it("kalibrierFaktor ohne Werte = 1", () => expect(kalibrierFaktor([])).toBe(1));
it("darfWeiter rechnet mit Faktor", () => {
  expect(darfWeiter({ bisher: 40, schaetzung: 2, grenze: 50, faktor: 4 })).toBe(true);   // 40 + 10 = 50
  expect(darfWeiter({ bisher: 40, schaetzung: 2.01, grenze: 50, faktor: 4 })).toBe(false);
});
it("reichtFuer zählt der Reihe nach", () =>
  expect(reichtFuer({ bisher: 0, grenze: 1, faktor: 2, schaetzungen: [0.2, 0.2, 0.2] })).toBe(2));
```
Bestehende `darfWeiter`-Tests bekommen `faktor: 1`.

- [ ] **Step 2: FAIL prüfen** — `npx vitest run src/lib/lauf-budget.test.ts`
- [ ] **Step 3: Implementieren**; Kopfkommentar um die Kalibrierung ergänzen (Anlass: Probe 2–4× über Schätzung).
- [ ] **Step 4: PASS; `npx tsc --noEmit` meldet den alten Aufrufer `scripts/handbuch-lauf.mts` nicht (liegt nicht im tsconfig) — er fällt in Task 5 weg**

---

### Task 3: Runner — Warteschlange, Bremse, Buchen (Logik mit injizierten Abhängigkeiten)

**Files:**
- Create: `src/lib/handbuch-lauf.ts` (rein bis auf die injizierten Funktionen; kein `@/db`-Import)
- Test: `src/lib/handbuch-lauf.test.ts`

**Interfaces:**
- Consumes: Task 1 (`parseKatalog`, `serialisiereKatalog`, `bucheErgebnis`, `ausgegeben`, `waehlbarkeit`), Task 2 (`kalibrierFaktor`, `darfWeiter`, `gebuchteKosten`, `preisFuer`), `ExtractProgress` aus `@/lib/manual-extract`.
- Produces:
  ```ts
  export type LaufAbhaengigkeiten = {
    liesKatalog(): Promise<string>;
    schreibeKatalog(text: string): Promise<void>;     // atomar (Task 4)
    liesGrenze(): Promise<number>;
    liesPdf(ziel: string): Promise<File | null>;       // null = Datei fehlt
    ladeModell(modelId: string): Promise<{ hersteller: string; modell: string } | null>;
    familienTreffer(modelId: string): Promise<FamilienTreffer | undefined>;
    extrahiere(opts: { userId: string; modelId: string; hersteller: string; modell: string; file: File }): AsyncIterable<ExtractProgress>;
    heute(): string;                                   // "YYYY-MM-DD"
    modellName: string;                                // für preisFuer, z. B. SONNET_MODEL()
  };
  export type LaufStand = {
    laeuft: boolean;
    anhaltenAngefordert: boolean;
    aktuell: { ziel: string; modell: string; seiten: string; seit: number; meldung: string } | null;
    warteschlange: string[];                           // ziel-Pfade, in Reihenfolge
    ausgegeben: number; grenze: number; faktor: number;
    verlauf: { ziel: string; ergebnis: "erledigt" | "fehler" | "uebersprungen"; text: string; kosten: number }[]; // dieser Dev-Server-Sitzung, neueste zuerst
    haltGrund: string | null;                          // „Budget …", „angehalten", „zwei Fehler in Folge", null = fertig/läuft
  };
  export function erstelleRunner(deps: LaufAbhaengigkeiten): {
    stand(): LaufStand;
    starten(opts: { userId: string; ziele: string[] }): void;  // läuft schon → wie dazunehmen
    dazunehmen(ziele: string[]): void;
    entfernen(ziel: string): void;                    // nur wartende
    anhalten(): void;                                 // nach dem laufenden Handbuch
    fertig(): Promise<void>;                          // für Tests: wartet, bis die Schleife ruht
  };
  export function holeRunner(erzeuge: () => ReturnType<typeof erstelleRunner>): ReturnType<typeof erstelleRunner>; // Singleton auf globalThis.__handbuchLauf
  ```

Ablauf je Handbuch: Katalog frisch lesen → Zeile per `ziel` → `waehlbarkeit` mit frischem `familienTreffer` (gesperrt → `uebersprungen` mit Grund, keine Kosten) → Modell laden → Bremse (`ausgegeben`, `faktor` aus allen Zeilen mit `kosten_schaetzung` und `kosten_usd`, `liesGrenze()`) → reißt sie: anhalten mit `haltGrund = "Budget: …"` und die Zeile bleibt vorne in der Warteschlange → PDF lesen (null → Fehler „Datei fehlt", keine Kosten, zählt NICHT als Folgefehler) → `extrahiere` (Events `batch`/`info` setzen `aktuell.meldung`) → Kosten mit `gebuchteKosten` → Katalog **erneut frisch lesen**, nur diese Zeile mit `bucheErgebnis` ersetzen, schreiben.

- [ ] **Step 1: Failing tests** (mit In-Memory-Katalog und einem gefälschten `extrahiere`, das `done`/`error` mit `nutzung` liefert):
  - `"arbeitet die Auswahl der Reihe nach ab und bucht jede Zeile sofort in den Katalog"`
  - `"nimmt während des Laufs dazu, ohne Dubletten und ohne die laufende Zeile"`
  - `"anhalten: das laufende Handbuch wird fertig, danach Stopp, Rest bleibt in der Warteschlange"`
  - `"Budget-Halt rechnet mit Gesamtsumme und Faktor"` — Katalog mit `kosten_usd` 0.13/0.26 bei Schätzung 0.06/0.07, Grenze 0.5, nächste Schätzung 0.07 → 0.39 + 1.25×3.0×0.07 > 0.5 → kein `extrahiere`-Aufruf, `haltGrund` beginnt mit „Budget"
  - `"zwei Fehler in Folge halten an; Datei fehlt zählt nicht mit"`
  - `"Familien-Treffer zur Laufzeit überspringt ohne Kosten"`
  - `"schreibt nur die eigene Zeile, auch wenn der Katalog zwischendurch geändert wurde"` — `liesKatalog` liefert beim zweiten Aufruf eine geänderte andere Zeile; die bleibt erhalten
  - `"holeRunner liefert bei zweitem Aufruf dasselbe Objekt"`
- [ ] **Step 2: FAIL prüfen** — `npx vitest run src/lib/handbuch-lauf.test.ts`
- [ ] **Step 3: Implementieren** (eine `async`-Schleife, nie zwei gleichzeitig; `starten` startet sie nur, wenn sie ruht)
- [ ] **Step 4: PASS; `npm test` gesamt grün**

---

### Task 4: Seite, Aktionen, Stand-Route, Navigation

**Files:**
- Create: `src/db/queries/handbuch-lauf.ts` — `ladeKatalogKontext(modelIds: string[]): Promise<{ generation: Map<string, string>; treffer: Map<string, FamilienTreffer> }>` (eigene Generation, sonst die eines Familien-Geschwisters; Treffer über `opdb_machine_ref` mit Autorname und Sichtbarkeit — höchstens drei Abfragen, nacheinander) und `familienTreffer(modelId): Promise<FamilienTreffer | undefined>` (über `getFamilie`)
- Create: `src/lib/handbuch-lauf-server.ts` — `import "server-only"`; baut `LaufAbhaengigkeiten` (fs, atomares Schreiben per tmp + `rename`, `extractManualFactsStream` mit den Global-Constraints-Werten) und exportiert `runner()` = `holeRunner(() => erstelleRunner(deps))`; `nurImDevBetrieb()` wirft `notFound()` außerhalb von development
- Create: `src/app/(app)/admin/handbuch-lauf/page.tsx` — Server-Komponente: `nurImDevBetrieb()`, Katalog lesen, `ladeKatalogKontext`, Zeilen mit `waehlbarkeit` + Generation an die Client-Komponente; DB-Host aus `POSTGRES_URL`/`DATABASE_URL` (nur `new URL(..).host`)
- Create: `src/app/(app)/admin/handbuch-lauf/actions.ts` — `"use server"`: `laufStarten(ziele: string[], rechteBestaetigt: boolean)`, `laufDazunehmen(ziele: string[])`, `laufEntfernen(ziel: string)`, `laufAnhalten()`, `grenzeSetzen(usd: number)` (> 0, schreibt `_lauf-grenze.json`); jede: `nurImDevBetrieb()`, `requireUser()`, `isSuperAdmin()` sonst Fehler
- Create: `src/app/api/admin/handbuch-lauf/route.ts` — `GET` → `runner().stand()` als JSON, gleiche Guards (404 außerhalb development)
- Create: `src/components/handbuch-lauf.tsx` — `"use client"`: Filter (Hersteller, Generation, Jahr von–bis, Art, Scan/Text, Status, „nur mit Maschinen" = `besitzer > 0`, Titelsuche, Vorlagen Charge 1a/1b/2/3), Tabelle mit Häkchen (Kopf-Häkchen = alle gefilterten wählbaren), gesperrte Zeilen ausgegraut mit Grund, Auswahl-Summe (Anzahl, Seiten, `faktor × Σ Schätzung`, „reicht für ≈ N" via `reichtFuer`), Rechte-Häkchen, Grenzfeld, Starten / Dazunehmen / Anhalten, Live-Kasten (Polling alle 2 s nur solange `laeuft` oder die Seite gerade gestartet hat), Verlauf mit Link `/modelle/<model_id>`; Fehlerzeilen mit Icon-Knopf „nochmal" (= `laufDazunehmen([ziel])` bzw. `laufStarten`, wenn nichts läuft); wartende Zeilen mit Icon-Knopf „aus der Warteschlange" (`laufEntfernen`); Hinweis „bei kleinen Operator-Handbüchern bisher 2–4× höher", solange `faktor === 1` und keine Zeile echte Kosten hat
- Modify: `src/components/admin-nav.tsx` — Tab `{ href: "/admin/handbuch-lauf", label: "Handbuch-Lauf", icon: FileStack }` nur wenn `process.env.NODE_ENV === "development"`

- [ ] **Step 1: Next-Guides lesen** (`server-actions.md`, `forms.md`, Route Handlers)
- [ ] **Step 2: Dateien anlegen** wie oben; Layout und Bausteine wie `admin/generationen` (`List`, Zeilen mit Icon-Aktionen, Memory „Admin-UX")
- [ ] **Step 3: `npx tsc --noEmit` und `npm run lint` — exit 0**
- [ ] **Step 4: Ansicht prüfen, ohne zu starten:** `npm run dev`, `/admin/handbuch-lauf` gegen die E2E-DB (`DATABASE_URL=$E2E_DATABASE_URL`, `HANDBUCH_KATALOG` auf eine Kopie im Scratchpad): Filter, Kopf-Häkchen, Sperrgründe, Summe, DB-Host sichtbar. Screenshot an Frank. **Kein Klick auf „Starten".**
- [ ] **Step 5: `npm run build` — exit 0**; danach `npm run start` kurz: `/admin/handbuch-lauf` → 404, `GET /api/admin/handbuch-lauf` → 404, Tab fehlt

---

### Task 5: Kommandozeilen-Skript entfernen, Doku nachführen

**Files:**
- Delete: `scripts/handbuch-lauf.mts`
- Modify: `package.json` (Skript `handbuch:lauf` raus)
- Modify: `docs/superpowers/specs/2026-11-22-handbuch-lauf-design.md` (Kopfzeile: „abgelöst durch …-admin-design.md")
- Modify: `docs/TODO.md` (Abschnitt Handbuch-Bestand: Weg = Admin-Seite lokal; Grenze = Gesamtsumme; Kalibrierung)
- Modify: `src/lib/version.ts` → `1.93`
- Memory: `handbuch-bestand-umwandlung.md` und `pinball-manager-todo.md` (Befehl durch „Admin → Handbuch-Lauf, lokal" ersetzen)

- [ ] **Step 1: Löschen/ändern wie oben; `grep -rn "handbuch:lauf\|handbuch-lauf.mts" --exclude-dir=node_modules .` → nur Specs/Plan**
- [ ] **Step 2: `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build` — alle grün, Ausgabe zeigen**
- [ ] **Step 3: `input/manuals/_lauf-1.csv`** (gitignored, Franks Datei): Frank zeigen, dann erst nach seinem go löschen

---

### Task 6: E2E-Probe (bezahlt, < $0,50 — erst nach Franks go)

- [ ] **Step 1:** Katalog-Kopie im Scratchpad mit drei kleinen Zeilen, deren Modelle in der E2E-DB liegen (Fireball und Gorgar sind schon dort und haben Fakten → gesperrt; dazu Blackout und Black Knight mit Prod-IDs anlegen). Grenze-Datei daneben, $0,50.
- [ ] **Step 2:** Dev-Server gegen E2E-DB; Frank (oder Claude nach Franks go, nur gegen die E2E-DB) startet Blackout, nimmt Black Knight während des Laufs dazu, hält nach Blackout an, startet erneut.
- [ ] **Step 3: Prüfen:** Katalog-Kopie hat `erledigt`, Datum, echte Kosten je Zeile; Fireball/Gorgar „hat schon Fakten (E2E Admin, öffentlich)"; Einträge in `knowledge` öffentlich, `machine_id` NULL; kein PDF unter `public/` oder im Blob; Budget-Halt mit einer Grenze knapp über dem Ausgegebenen.
- [ ] **Step 4:** Ergebnis in `docs/TODO.md` und an Frank. Danach kann Frank auf der Seite gegen Production selbst starten.
