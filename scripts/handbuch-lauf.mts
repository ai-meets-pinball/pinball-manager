/*
  Handbuch-Lauf: viele Handbücher aus Franks Sammlung nacheinander in
  Faktentabellen am Modell umwandeln — mit Kostenbremse.
  Plan: docs/superpowers/specs/2026-11-22-handbuch-lauf-design.md

    npm run handbuch:lauf                     # Vorschau: was würde passieren? (keine KI, schreibt nichts)
    npm run handbuch:lauf -- --apply --rechte-bestaetigt --nutzer <E-Mail> [--max-usd 50]
                         [--liste input/manuals/_lauf-1.csv] [--nur 2]

  Ruft DIESELBE Pipeline wie die App-Route (extractManualFactsStream: Pakete →
  Claude genau → Dubletten-Regel → öffentlicher Eintrag am Modell), aber lokal:
  ohne das 300-s-Limit der Vercel-Funktion und ohne den Umweg über den privaten
  Blob-Store — das PDF bleibt im Speicher, gespeichert werden nur die Fakten.

  Umgeht bewusst die Route und damit `darfKi`: ein Betreiber-Werkzeug, das nur
  mit Franks API-Schlüssel und DB-Zugang läuft. `--rechte-bestaetigt` ist die
  Rechtebestätigung (Attestation) für alle Handbücher der Liste.

  Nacheinander, eine KI-Anfrage zur Zeit. Nach jedem Handbuch wird die Liste
  sofort fortgeschrieben (erledigt, echte Kosten, Bemerkung) — ein Neustart
  setzt dort fort, wo `erledigt` leer ist. Hält an bei: Budget erreicht,
  Strg-C (nach dem laufenden Handbuch), zwei Fehlern in Folge.

  Ziel-DB wie überall: DATABASE_URL, sonst POSTGRES_URL aus .env.local.
  Für die Probe: DATABASE_URL=$E2E_DATABASE_URL davorsetzen.
*/
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { config } from "dotenv";

config({ path: [".env.local", ".env"] });

// ── Argumente ────────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const wert = (name: string) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const APPLY = argv.includes("--apply");
const RECHTE = argv.includes("--rechte-bestaetigt");
const NUTZER = wert("--nutzer");
const GRENZE = Number(wert("--max-usd") ?? 50);
const LISTE = wert("--liste") ?? "input/manuals/_lauf-1.csv";
const NUR = wert("--nur") ? Number(wert("--nur")) : Infinity;
const WURZEL = dirname(LISTE); // Dateipfade in der Liste sind relativ zu input/manuals

function abbruch(meldung: string): never {
  console.error(`✗ ${meldung}`);
  process.exit(1);
}
if (!Number.isFinite(GRENZE) || GRENZE <= 0) abbruch("--max-usd braucht einen Betrag > 0.");
if (APPLY && !RECHTE) abbruch("--apply nur mit --rechte-bestaetigt (Rechte an den Handbüchern).");
if (!NUTZER) abbruch("--nutzer <E-Mail> fehlt — unter wessen Konto werden die Einträge angelegt?");

// ── Liste lesen/schreiben (`;`-getrennt, ohne Anführungszeichen) ────────────
type Zeile = Record<string, string>;
const roh = readFileSync(LISTE, "utf8");
if (roh.includes('"')) abbruch(`${LISTE} enthält Anführungszeichen — dafür ist der Leser nicht gebaut.`);
const [kopf, ...datenzeilen] = roh.trimEnd().split(/\r?\n/); // Python schreibt \r\n
const SPALTEN = kopf.split(";");
for (const s of ["datei", "model_id", "modell", "schaetzung_usd", "erledigt", "echte_kosten_usd", "bemerkung"]) {
  if (!SPALTEN.includes(s)) abbruch(`Spalte „${s}" fehlt in ${LISTE}.`);
}
const zeilen: Zeile[] = datenzeilen.map((l) => {
  const zellen = l.split(";");
  return Object.fromEntries(SPALTEN.map((s, i) => [s, zellen[i] ?? ""]));
});

/** Atomar schreiben: erst Kopie, dann umbenennen — ein Absturz hinterlässt nie eine halbe Liste. */
function speichereListe() {
  const text = [SPALTEN.join(";"), ...zeilen.map((z) => SPALTEN.map((s) => z[s].replaceAll(";", ",")).join(";"))].join("\n") + "\n";
  const tmp = join(dirname(LISTE), `.${basename(LISTE)}.tmp`);
  writeFileSync(tmp, text);
  renameSync(tmp, LISTE);
}

// ── Strg-C: nach dem laufenden Handbuch anhalten ────────────────────────────
let anhalten = false;
process.on("SIGINT", () => {
  if (anhalten) process.exit(130);
  anhalten = true;
  console.log("\n⏸  Hält nach dem laufenden Handbuch an (nochmal Strg-C: sofort).");
});

// ── DB und Pipeline erst jetzt laden (env ist gesetzt) ──────────────────────
const verbindung = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
if (!verbindung) abbruch("Weder DATABASE_URL noch POSTGRES_URL gesetzt.");
const { and, eq, inArray } = await import("drizzle-orm");
const { db } = await import("@/db");
const { knowledge, machineModels, user } = await import("@/db/schema");
const { getFamilie } = await import("@/db/queries/familie");
const { extractManualFactsStream } = await import("@/lib/manual-extract");
const { SONNET_MODEL } = await import("@/lib/ai/provider");
const { darfWeiter, gebuchteKosten, preisFuer } = await import("@/lib/lauf-budget");

const PREIS = preisFuer(SONNET_MODEL()); // wirft, wenn für das Modell kein Preis hinterlegt ist

const [ich] = await db.select({ id: user.id, name: user.name }).from(user).where(eq(user.email, NUTZER));
if (!ich) abbruch(`Kein Konto mit der E-Mail ${NUTZER} in dieser DB.`);

console.log(APPLY ? "== Handbuch-Lauf (--apply) ==" : "== Vorschau (keine KI, nichts wird geschrieben) ==");
console.log(`Ziel-DB: ${new URL(verbindung).host}   Konto: ${ich.name}   Modell: ${SONNET_MODEL()}   Grenze: $${GRENZE}`);

/** Hat das Konto schon Handbuch-Fakten an diesem Modell oder einer baugleichen
    Edition? Dann würde upsertModelKnowledge DIESEN Eintrag überschreiben. */
async function familieHatEintrag(modelId: string): Promise<boolean> {
  const { ids } = await getFamilie(modelId);
  const treffer = await db
    .select({ id: knowledge.id })
    .from(knowledge)
    .where(and(eq(knowledge.createdBy, ich.id), eq(knowledge.typ, "handbuch_fakten"), inArray(knowledge.modelId, ids)))
    .limit(1);
  return treffer.length > 0;
}

const geld = (x: number) => `$${x.toFixed(2)}`;
const heute = new Date().toISOString().slice(0, 10);
// Was schon in früheren Läufen ausgegeben wurde, zählt mit.
let bisher = zeilen.reduce((s, z) => s + (Number(z.echte_kosten_usd) || 0), 0);
let fehlerInFolge = 0;
let bearbeitet = 0;
let schaetzungSumme = 0;

for (const z of zeilen) {
  if (z.erledigt) continue;
  if (bearbeitet >= NUR || anhalten) break;
  const schaetzung = Number(z.schaetzung_usd);
  const titel = `${z.modell} — ${z.datei}`;

  const [modell] = await db
    .select({ hersteller: machineModels.hersteller, modell: machineModels.modell })
    .from(machineModels)
    .where(eq(machineModels.id, z.model_id));
  if (!modell) {
    console.log(`✗ ${titel}: Modell ${z.model_id} gibt es in dieser DB nicht — übersprungen.`);
    if (APPLY) { z.bemerkung = "Modell nicht in der DB"; speichereListe(); }
    continue;
  }
  if (await familieHatEintrag(z.model_id)) {
    console.log(`– ${titel}: Familie hat schon einen Eintrag — übersprungen.`);
    if (APPLY) { z.erledigt = "-"; z.bemerkung = "Familie hat schon einen Eintrag"; speichereListe(); }
    continue;
  }
  if (!darfWeiter({ bisher, schaetzung, grenze: GRENZE })) {
    console.log(`⏹  Budget: bisher ${geld(bisher)}, nächstes ≈ ${geld(schaetzung)} (+25 %) würde ${geld(GRENZE)} reißen.`);
    break;
  }

  bearbeitet++;
  if (!APPLY) {
    schaetzungSumme += schaetzung;
    bisher += schaetzung; // Vorschau: so, als wäre die Schätzung eingetreten
    console.log(`○ ${titel} (${z.seiten} S., ≈ ${geld(schaetzung)})`);
    continue;
  }

  console.log(`\n▶ ${titel} (${z.seiten} S., ≈ ${geld(schaetzung)}, bisher ${geld(bisher)})`);
  const start = Date.now();
  const bytes = readFileSync(join(WURZEL, z.datei));
  const datei = new File([bytes], basename(z.datei), { type: "application/pdf" });

  let ergebnis: { counts?: Record<string, number>; fehler?: string; nutzung?: { eingabe: number; ausgabe: number } } = {};
  try {
    for await (const ev of extractManualFactsStream({
      userId: ich.id,
      ziel: { machineId: null, modelId: z.model_id, hersteller: modell.hersteller, modell: modell.modell },
      visibility: "oeffentlich",
      file: datei,
      attest: RECHTE,
      provider: "anthropic",
    })) {
      if (ev.type === "batch") console.log(`  Paket ${ev.batch}/${ev.totalBatches} (S. ${ev.fromPage}–${ev.toPage})`);
      else if (ev.type === "info") console.log(`  ${ev.message}`);
      else if (ev.type === "done") ergebnis = { counts: ev.counts, nutzung: ev.nutzung };
      else if (ev.type === "error") ergebnis = { fehler: ev.error, nutzung: ev.nutzung };
    }
  } catch (e) {
    ergebnis = { fehler: (e as Error).message };
  }

  const kosten = gebuchteKosten(ergebnis.nutzung, schaetzung, PREIS);
  bisher += kosten;
  z.echte_kosten_usd = kosten.toFixed(2);
  const dauer = Math.round((Date.now() - start) / 1000);

  if (ergebnis.fehler) {
    fehlerInFolge++;
    z.bemerkung = `Fehler: ${ergebnis.fehler}`;
    console.log(`✗ Fehler nach ${dauer}s: ${ergebnis.fehler} — ${geld(kosten)}${ergebnis.nutzung ? "" : " (geschätzt)"}`);
  } else {
    fehlerInFolge = 0;
    z.erledigt = heute;
    const tabellen = Object.entries(ergebnis.counts ?? {}).map(([t, n]) => `${t} ${n}`).join(", ");
    z.bemerkung = tabellen || "keine Tabellen gefunden";
    const tokens = ergebnis.nutzung ? `${ergebnis.nutzung.eingabe} ein / ${ergebnis.nutzung.ausgabe} aus` : "ohne Meldung";
    console.log(`✓ ${dauer}s, ${geld(kosten)} (${tokens}) — ${z.bemerkung}`);
  }
  speichereListe();

  if (fehlerInFolge >= 2) {
    console.log("⏹  Zwei Fehler in Folge — angehalten (Schlüssel, Guthaben, Netz?).");
    break;
  }
}

const offen = zeilen.filter((z) => !z.erledigt).length;
if (APPLY) {
  console.log(`\n== Bilanz: ${bearbeitet} bearbeitet, ausgegeben ${geld(bisher)} von ${geld(GRENZE)}, offen ${offen} ==`);
} else {
  console.log(`\n== Vorschau: ${bearbeitet} Handbücher passen ins Budget, ≈ ${geld(schaetzungSumme)} (gesamt mit früheren Läufen ≈ ${geld(bisher)}), offen danach ${offen - bearbeitet} ==`);
}
process.exit(0);
