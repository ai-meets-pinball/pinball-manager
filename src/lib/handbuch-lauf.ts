import {
  ausgegeben,
  bucheErgebnis,
  parseKatalog,
  serialisiereKatalog,
  waehlbarkeit,
  type FamilienTreffer,
  type KatalogZeile,
} from "@/lib/handbuch-katalog";
import { darfWeiter, gebuchteKosten, kalibrierFaktor, preisFuer } from "@/lib/lauf-budget";
import type { AiNutzung } from "@/lib/ai/types";
import type { ExtractProgress } from "@/lib/manual-extract";

/*
  Der Handbuch-Lauf hinter der Admin-Seite (nur im Dev-Betrieb): eine
  Warteschlange aus Katalogzeilen, abgearbeitet eins nach dem anderen, mit
  Kostenbremse. Plan: docs/superpowers/specs/2026-11-22-handbuch-lauf-admin-design.md

  Alles, was nach draußen greift (Datei, DB, Claude), kommt als Abhängigkeit
  herein — lib/handbuch-lauf-server.ts verdrahtet sie. So ist die Logik, die
  Geld kostet oder Franks Katalog verändert, ohne Netz testbar.

  Der Katalog wird vor jedem Handbuch und vor jedem Schreiben FRISCH gelesen:
  Frank darf ihn währenddessen anderswo bearbeiten, geschrieben wird nur die
  eine Zeile.
*/

export type LaufAbhaengigkeiten = {
  liesKatalog(): Promise<string>;
  /** Atomar (Kopie, dann umbenennen) — ein Absturz hinterlässt nie eine halbe Datei. */
  schreibeKatalog(text: string): Promise<void>;
  liesGrenze(): Promise<number>;
  /** null = die Datei liegt nicht (mehr) unter input/manuals. */
  liesPdf(ziel: string): Promise<File | null>;
  ladeModell(modelId: string): Promise<{ hersteller: string; modell: string } | null>;
  familienTreffer(modelId: string): Promise<FamilienTreffer | undefined>;
  extrahiere(opts: {
    userId: string;
    modelId: string;
    hersteller: string;
    modell: string;
    file: File;
  }): AsyncIterable<ExtractProgress>;
  heute(): string;
  /** Für den Preis (lib/lauf-budget), z. B. SONNET_MODEL(). */
  modellName: string;
};

export type LaufStand = {
  laeuft: boolean;
  anhaltenAngefordert: boolean;
  aktuell: { ziel: string; modell: string; seiten: string; seit: number; meldung: string } | null;
  warteschlange: string[];
  ausgegeben: number;
  grenze: number;
  faktor: number;
  /** Was in dieser Dev-Server-Sitzung passiert ist, neueste zuerst. */
  verlauf: {
    ziel: string;
    ergebnis: "erledigt" | "fehler" | "uebersprungen";
    text: string;
    kosten: number;
  }[];
  /** Warum der Lauf steht: „angehalten", „Budget: …", „zwei Fehler in Folge …"; null = fertig oder läuft. */
  haltGrund: string | null;
};

export type HandbuchLauf = ReturnType<typeof erstelleRunner>;

/** Faktor nur aus erledigten Zeilen: ein Fehler ohne Ergebnis sagt nichts
    darüber, was ein Handbuch kostet. */
export function faktorAus(zeilen: KatalogZeile[]): number {
  return kalibrierFaktor(
    zeilen
      .filter((z) => z.umwandlung === "erledigt" && z.kosten_schaetzung && z.kosten_usd)
      .map((z) => ({ schaetzung: Number(z.kosten_schaetzung), ist: Number(z.kosten_usd) })),
  );
}

export function erstelleRunner(deps: LaufAbhaengigkeiten) {
  const PREIS = preisFuer(deps.modellName); // wirft, wenn für das Modell kein Preis hinterlegt ist
  const stand: LaufStand = {
    laeuft: false,
    anhaltenAngefordert: false,
    aktuell: null,
    warteschlange: [],
    ausgegeben: 0,
    grenze: 0,
    faktor: 1,
    verlauf: [],
    haltGrund: null,
  };
  let userId = "";
  let schleife: Promise<void> | null = null;

  const merke = (e: LaufStand["verlauf"][number]) => stand.verlauf.unshift(e);
  const geld = (x: number) => `$${x.toFixed(2).replace(".", ",")}`;
  // Nach Namen, nie per shift(): Frank kann die Warteschlange ändern, während
  // die Schleife auf Katalog oder DB wartet.
  const nimmRaus = (ziel: string) => {
    stand.warteschlange = stand.warteschlange.filter((z) => z !== ziel);
  };

  /** Nur diese eine Zeile im frisch gelesenen Katalog ersetzen. */
  async function buche(ziel: string, e: Parameters<typeof bucheErgebnis>[1]) {
    const k = parseKatalog(await deps.liesKatalog());
    const i = k.zeilen.findIndex((z) => z.ziel === ziel);
    if (i < 0) throw new Error(`${ziel} steht nicht mehr im Katalog.`);
    k.zeilen[i] = bucheErgebnis(k.zeilen[i], e);
    await deps.schreibeKatalog(serialisiereKatalog(k));
    stand.ausgegeben = ausgegeben(k.zeilen);
  }

  /** Bucht und trägt in den Verlauf ein. Scheitert das Buchen, steht der
      ausgegebene Betrag im Haltgrund — bezahltes Geld darf nicht verschwinden. */
  async function bucheOderHalte(
    ziel: string,
    e: Parameters<typeof bucheErgebnis>[1],
    eintrag: LaufStand["verlauf"][number],
  ): Promise<boolean> {
    try {
      await buche(ziel, e);
      merke(eintrag);
      return true;
    } catch (fehler) {
      merke({ ...eintrag, ergebnis: "fehler", text: `nicht gebucht: ${(fehler as Error).message}` });
      stand.haltGrund =
        `Fehler beim Buchen von ${ziel}: ${geld(e.kosten)} nicht gebucht — bitte im Katalog nachtragen ` +
        `(${(fehler as Error).message}).`;
      return false;
    } finally {
      // Erst nach dem Buchen frei: sonst nähme „Dazunehmen" die Zeile in der Lücke erneut auf.
      stand.aktuell = null;
    }
  }

  async function laufe() {
    let fehlerInFolge = 0;
    while (stand.warteschlange.length > 0) {
      if (stand.anhaltenAngefordert) {
        stand.haltGrund = "angehalten";
        return;
      }
      const ziel = stand.warteschlange[0];
      const k = parseKatalog(await deps.liesKatalog());
      const z = k.zeilen.find((r) => r.ziel === ziel);
      const ueberspringen = (text: string) => {
        nimmRaus(ziel);
        merke({ ziel, ergebnis: "uebersprungen", text, kosten: 0 });
      };
      if (!z) {
        ueberspringen("steht nicht im Katalog");
        continue;
      }
      // Live geprüft: die Familie kann seit dem Laden der Seite Fakten bekommen haben.
      const w = waehlbarkeit(z, z.model_id ? await deps.familienTreffer(z.model_id) : undefined);
      if (!w.waehlbar) {
        ueberspringen(w.grund);
        continue;
      }
      const modell = await deps.ladeModell(z.model_id);
      if (!modell) {
        ueberspringen("Modell nicht in der DB");
        continue;
      }

      stand.ausgegeben = ausgegeben(k.zeilen);
      stand.grenze = await deps.liesGrenze();
      stand.faktor = faktorAus(k.zeilen);
      // Während der Vorprüfung aus der Warteschlange genommen? Dann nicht bezahlen.
      if (!stand.warteschlange.includes(ziel)) continue;
      const schaetzung = Number(z.kosten_schaetzung);
      if (!darfWeiter({ bisher: stand.ausgegeben, schaetzung, grenze: stand.grenze, faktor: stand.faktor })) {
        stand.haltGrund =
          `Budget: ausgegeben ${geld(stand.ausgegeben)}, nächstes ≈ ${geld(stand.faktor * schaetzung)} ` +
          `(+25 %) würde die Grenze von ${geld(stand.grenze)} reißen.`;
        return;
      }

      nimmRaus(ziel);
      stand.aktuell = { ziel, modell: z.modell || modell.modell, seiten: z.seiten ?? "", seit: Date.now(), meldung: "" };
      const datum = deps.heute();

      const file = await deps.liesPdf(ziel);
      if (!file) {
        // Kein Geld ausgegeben, kein Hinweis auf Claude — zählt nicht als Folgefehler.
        const ok = await bucheOderHalte(
          ziel,
          { ok: false, fehler: "Datei fehlt", datum, kosten: 0 },
          { ziel, ergebnis: "fehler", text: "Datei fehlt", kosten: 0 },
        );
        if (!ok) return;
        continue;
      }

      let ergebnis: { counts?: Record<string, number>; fehler?: string; nutzung?: AiNutzung } = {};
      try {
        for await (const ev of deps.extrahiere({ userId, modelId: z.model_id, ...modell, file })) {
          if (ev.type === "batch") stand.aktuell.meldung = `Paket ${ev.batch}/${ev.totalBatches} (S. ${ev.fromPage}–${ev.toPage})`;
          else if (ev.type === "info") stand.aktuell.meldung = ev.message;
          else if (ev.type === "done") ergebnis = { counts: ev.counts, nutzung: ev.nutzung };
          else if (ev.type === "error") ergebnis = { fehler: ev.error, nutzung: ev.nutzung };
        }
      } catch (e) {
        ergebnis = { fehler: (e as Error).message };
      }

      const kosten = gebuchteKosten(ergebnis.nutzung, schaetzung, PREIS);
      if (ergebnis.fehler) {
        const ok = await bucheOderHalte(
          ziel,
          { ok: false, fehler: ergebnis.fehler, datum, kosten },
          { ziel, ergebnis: "fehler", text: ergebnis.fehler, kosten },
        );
        if (!ok) return;
        if (++fehlerInFolge >= 2) {
          stand.haltGrund = "zwei Fehler in Folge — angehalten (Schlüssel, Guthaben, Netz?)";
          return;
        }
      } else {
        fehlerInFolge = 0;
        const tabellen = Object.entries(ergebnis.counts ?? {}).map(([t, n]) => `${t} ${n}`).join(", ");
        const ok = await bucheOderHalte(
          ziel,
          { ok: true, datum, kosten },
          { ziel, ergebnis: "erledigt", text: tabellen || "keine Tabellen gefunden", kosten },
        );
        if (!ok) return;
      }
    }
  }

  function dazunehmen(ziele: string[]) {
    for (const ziel of ziele) {
      if (stand.aktuell?.ziel === ziel || stand.warteschlange.includes(ziel)) continue;
      stand.warteschlange.push(ziel);
    }
  }

  return {
    stand(): LaufStand {
      return structuredClone(stand);
    },
    /** Läuft schon einer, wirkt das wie dazunehmen. Leere Ziele = Warteschlange fortsetzen. */
    starten(opts: { userId: string; ziele: string[] }) {
      dazunehmen(opts.ziele);
      if (schleife) return;
      userId = opts.userId;
      stand.laeuft = true;
      stand.haltGrund = null;
      schleife = laufe()
        .catch((e: Error) => {
          // Katalog unlesbar, DB weg … — sichtbar anhalten, nicht still weitermachen.
          stand.haltGrund = `Fehler: ${e.message}`;
        })
        .finally(() => {
          stand.laeuft = false;
          stand.anhaltenAngefordert = false;
          stand.aktuell = null;
          schleife = null;
        });
    },
    dazunehmen,
    entfernen: nimmRaus,
    anhalten() {
      if (stand.laeuft) stand.anhaltenAngefordert = true;
    },
    fertig(): Promise<void> {
      return schleife ?? Promise.resolve();
    },
  };
}

/** Ein Runner je Dev-Server — auf globalThis, damit Hot-Reload keinen zweiten erzeugt. */
export function holeRunner(erzeuge: () => HandbuchLauf): HandbuchLauf {
  const g = globalThis as { __handbuchLauf?: HandbuchLauf };
  return (g.__handbuchLauf ??= erzeuge());
}
