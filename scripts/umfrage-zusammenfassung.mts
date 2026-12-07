/*
  Schreibt die anonyme Zusammenfassung einer Umfrage (Kernaussagen, Themen,
  Maßnahmen) in umfragen.zusammenfassung — die Präsentation zeigt sie an.
  Trägt sie ein Datum `veroeffentlicht`, steht die Umfrage öffentlich unter
  /ergebnisse.

    npm run umfrage:zusammenfassung -- <umfrageId> <datei.json>          # Vorschau (schreibt nichts)
    npm run umfrage:zusammenfassung -- <umfrageId> <datei.json> --apply  # schreiben

  Die Datei wird mit demselben Schema geprüft, mit dem die Seite liest
  (lib/umfrage-zusammenfassung.ts) — was hier durchgeht, zeigt die Seite auch.
  Vor allem anderen steht die Ziel-DB, damit klar ist, wohin geschrieben wird.

  Braucht POSTGRES_URL (bzw. DATABASE_URL) aus .env.local.
*/
import { readFile } from "node:fs/promises";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: [".env.local", ".env"] });

const { zusammenfassungSchema } = await import("@/lib/umfrage-zusammenfassung");

const [umfrageId, datei] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const APPLY = process.argv.includes("--apply");
if (!umfrageId || !datei) {
  console.error("Aufruf: npm run umfrage:zusammenfassung -- <umfrageId> <datei.json> [--apply]");
  process.exit(1);
}

const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
if (!url) throw new Error("POSTGRES_URL bzw. DATABASE_URL fehlt.");
console.log(`Ziel-DB: ${new URL(url).host}`);

const geprueft = zusammenfassungSchema.safeParse(JSON.parse(await readFile(datei, "utf8")));
if (!geprueft.success) {
  console.error("Die Datei passt nicht zum Schema:");
  console.error(geprueft.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n"));
  process.exit(1);
}
const z = geprueft.data;

const sql = postgres(url, { prepare: false, max: 1 });
try {
  const [u] = await sql<{ titel: string; vorher: boolean }[]>`
    SELECT titel, zusammenfassung IS NOT NULL AS vorher FROM umfragen WHERE id = ${umfrageId}`;
  if (!u) throw new Error(`Keine Umfrage mit der id ${umfrageId}.`);
  console.log(`Umfrage: ${u.titel}${u.vorher ? " (hat schon eine Zusammenfassung — wird ersetzt)" : ""}`);
  console.log(
    `Stand ${z.stand}: ${z.kernaussagen.length} Kernaussagen, ${z.themen.length} Themen, ${z.massnahmen.length} Maßnahmen`,
  );
  console.log(
    z.veroeffentlicht
      ? `ÖFFENTLICH unter /ergebnisse (veroeffentlicht ${z.veroeffentlicht})`
      : "Nicht öffentlich (kein Datum „veroeffentlicht“) — nur Präsentation.",
  );
  if (!APPLY) {
    console.log("Vorschau — nichts geschrieben. Mit --apply schreiben.");
  } else {
    await sql`UPDATE umfragen SET zusammenfassung = ${sql.json(z)}, updated_at = now() WHERE id = ${umfrageId}`;
    console.log("Geschrieben.");
  }
} finally {
  await sql.end();
}
