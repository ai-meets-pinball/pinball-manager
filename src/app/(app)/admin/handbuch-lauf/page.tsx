import { HandbuchLaufAuswahl, type LaufZeile } from "@/components/handbuch-lauf";
import { ladeKatalogKontext } from "@/db/queries/handbuch-lauf";
import { ausgegeben, parseKatalog, waehlbarkeit } from "@/lib/handbuch-katalog";
import { faktorAus } from "@/lib/handbuch-lauf";
import { katalogPfad, liesGrenze, liesKatalog, nurImDevBetrieb } from "@/lib/handbuch-lauf-server";

/*
  Handbuch-Lauf (Super-Admin, NUR im Dev-Betrieb): Handbücher aus Franks
  Katalog input/manuals/_katalog.csv filtern, auswählen und mit Kostenbremse
  in öffentliche Faktentabellen am Modell umwandeln.
  Plan: docs/superpowers/specs/2026-11-22-handbuch-lauf-admin-design.md
*/
export default async function HandbuchLaufPage() {
  nurImDevBetrieb();

  const katalog = parseKatalog(await liesKatalog());
  const ids = [...new Set(katalog.zeilen.map((z) => z.model_id).filter(Boolean))];
  const { generation, treffer } = await ladeKatalogKontext(ids);
  const grenze = await liesGrenze();

  const zeilen: LaufZeile[] = katalog.zeilen.map((z) => ({
    ziel: z.ziel,
    titel: z.titel || z.modell || z.ziel,
    hersteller: z.hersteller,
    jahr: Number(z.jahr) || null,
    art: z.art,
    scan: z.textzeichen === "Scan",
    seiten: Number(z.seiten) || 0,
    modelId: z.model_id || null,
    besitzer: Number(z.besitzer) || 0,
    charge: z.charge,
    status: z.umwandlung,
    schaetzung: Number(z.kosten_schaetzung) || 0,
    ist: z.kosten_usd ? Number(z.kosten_usd) : null,
    generation: (z.model_id && generation.get(z.model_id)) || "",
    waehlbarkeit: waehlbarkeit(z, z.model_id ? treffer.get(z.model_id) : undefined),
  }));

  const verbindung = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  return (
    <HandbuchLaufAuswahl
      zeilen={zeilen}
      ausgegeben={ausgegeben(katalog.zeilen)}
      faktor={faktorAus(katalog.zeilen)}
      grenze={grenze}
      dbHost={verbindung ? new URL(verbindung).host : "—"}
      katalog={katalogPfad()}
    />
  );
}
