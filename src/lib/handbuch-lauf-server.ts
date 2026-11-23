import { readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { notFound } from "next/navigation";
import { familienTreffer, ladeModell } from "@/db/queries/handbuch-lauf";
import { SONNET_MODEL } from "@/lib/ai/provider";
import { erstelleRunner, holeRunner, type HandbuchLauf } from "@/lib/handbuch-lauf";
import { extractManualFactsStream } from "@/lib/manual-extract";

/*
  Verdrahtung des Handbuch-Laufs (lib/handbuch-lauf.ts) mit Platte, DB und
  Claude. Nur im Dev-Betrieb: die PDFs liegen auf Franks Mac unter
  input/manuals, und eine Vercel-Funktion bräche nach 300 s ab.

  `turbopackIgnore` an jedem Dateizugriff: die Pfade sind dynamisch, ohne den
  Hinweis zöge der Build das ganze Projekt in die Server-Funktion.

  Copyright-Pipeline (CLAUDE.md §3): das PDF wird von der Platte gelesen und
  geht als File im Speicher an dieselbe Extraktion wie in der App — nichts
  wird abgelegt, gespeichert werden nur die Fakten. `attest: true` ist die
  Rechtebestätigung, die Frank auf der Seite vor dem Start abhakt.
*/

export const VORGABE_GRENZE_USD = 50;

export function katalogPfad(): string {
  return process.env.HANDBUCH_KATALOG ?? "input/manuals/_katalog.csv";
}

function grenzePfad(): string {
  return join(dirname(katalogPfad()), "_lauf-grenze.json");
}

/** Auf Vercel (und in `next start`) gibt es die Seite nicht. */
export function nurImDevBetrieb(): void {
  if (process.env.NODE_ENV !== "development") notFound();
}

async function atomarSchreiben(pfad: string, text: string): Promise<void> {
  const tmp = join(dirname(pfad), `.${basename(pfad)}.tmp`);
  await writeFile(/*turbopackIgnore: true*/ tmp, text);
  await rename(/*turbopackIgnore: true*/ tmp, pfad);
}

export async function liesKatalog(): Promise<string> {
  return readFile(/*turbopackIgnore: true*/ katalogPfad(), "utf8");
}

/** Die Grenze gilt für die Gesamtsumme und übersteht Neustarts — deshalb eine Datei neben dem Katalog. */
export async function liesGrenze(): Promise<number> {
  let text: string;
  try {
    text = await readFile(/*turbopackIgnore: true*/ grenzePfad(), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return VORGABE_GRENZE_USD;
    throw e;
  }
  const grenze = Number((JSON.parse(text) as { grenzeUsd?: unknown }).grenzeUsd);
  if (!Number.isFinite(grenze) || grenze <= 0) throw new Error(`${grenzePfad()} enthält keine gültige Grenze.`);
  return grenze;
}

export async function schreibeGrenze(usd: number): Promise<void> {
  await atomarSchreiben(grenzePfad(), JSON.stringify({ grenzeUsd: usd }) + "\n");
}

export function runner(): HandbuchLauf {
  return holeRunner(() =>
    erstelleRunner({
      liesKatalog,
      schreibeKatalog: (text) => atomarSchreiben(katalogPfad(), text),
      liesGrenze,
      liesPdf: async (ziel) => {
        try {
          const bytes = await readFile(/*turbopackIgnore: true*/ join(dirname(katalogPfad()), ziel));
          return new File([bytes], basename(ziel), { type: "application/pdf" });
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
          throw e;
        }
      },
      ladeModell,
      familienTreffer,
      extrahiere: ({ userId, modelId, hersteller, modell, file }) =>
        extractManualFactsStream({
          userId,
          ziel: { machineId: null, modelId, hersteller, modell },
          visibility: "oeffentlich",
          file,
          attest: true,
          provider: "anthropic",
        }),
      heute: () => new Date().toISOString().slice(0, 10),
      modellName: SONNET_MODEL(),
    }),
  );
}
