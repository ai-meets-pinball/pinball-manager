import { afterEach, describe, expect, it } from "vitest";
import type { FamilienTreffer } from "@/lib/handbuch-katalog";
import { erstelleRunner, holeRunner, type LaufAbhaengigkeiten } from "@/lib/handbuch-lauf";
import type { ExtractProgress } from "@/lib/manual-extract";

/*
  Der Runner hinter der Seite „Handbuch-Lauf" — mit einem Katalog im Speicher
  und einer gefälschten Extraktion. Geprüft wird, was Geld kostet oder Franks
  Katalog verändert: Reihenfolge, Bremse, Buchen, Anhalten.
*/

const KOPF = "ziel;modell;seiten;art;model_id;charge;umwandlung;datum_umwandlung;kosten_schaetzung;kosten_usd";
const offen = (ziel: string, modelId: string, schaetzung = "0.07") =>
  `${ziel};Modell ${modelId};12;Operator-Handbuch;${modelId};1a;offen;;${schaetzung};`;

// 10k ein / 10k aus mit Sonnet 5 = (10k·2 + 10k·10) / 1e6 = $0,12
const NUTZUNG = { eingabe: 10_000, ausgabe: 10_000 };

function aufbau(opts: {
  zeilen: string[];
  grenze?: number;
  /** Ergebnis je modelId; Vorgabe: done mit NUTZUNG. */
  ergebnis?: Record<string, ExtractProgress>;
  fehlendePdfs?: string[];
  treffer?: Record<string, FamilienTreffer>;
  /** true: jede Extraktion wartet auf freigeben(). */
  steuerbar?: boolean;
  /** true: die Familien-Prüfung (vor dem Start eines Handbuchs) wartet auf freigeben(). */
  pruefungSteuerbar?: boolean;
  /** true: das Schreiben in den Katalog schlägt fehl. */
  schreibFehler?: boolean;
}) {
  const speicher = { katalog: [KOPF, ...opts.zeilen].join("\r\n") + "\r\n", schreibvorgaenge: 0 };
  const aufrufe: string[] = [];
  const pruefungen: string[] = [];
  const tore: (() => void)[] = [];
  const deps: LaufAbhaengigkeiten = {
    liesKatalog: async () => speicher.katalog,
    schreibeKatalog: async (t) => {
      if (opts.schreibFehler) throw new Error("Katalog gesperrt");
      speicher.katalog = t;
      speicher.schreibvorgaenge++;
    },
    liesGrenze: async () => opts.grenze ?? 50,
    liesPdf: async (ziel) =>
      opts.fehlendePdfs?.includes(ziel) ? null : new File(["%PDF"], "h.pdf", { type: "application/pdf" }),
    ladeModell: async (id) => ({ hersteller: "Williams", modell: `Modell ${id}` }),
    familienTreffer: async (id) => {
      pruefungen.push(id);
      if (opts.pruefungSteuerbar) await new Promise<void>((r) => tore.push(r));
      return opts.treffer?.[id];
    },
    extrahiere: async function* ({ modelId }) {
      aufrufe.push(modelId);
      yield { type: "batch", batch: 1, totalBatches: 1, fromPage: 1, toPage: 12 } as ExtractProgress;
      if (opts.steuerbar) await new Promise<void>((r) => tore.push(r));
      yield opts.ergebnis?.[modelId] ?? { type: "done", counts: { coils: 3 }, nutzung: NUTZUNG };
    },
    heute: () => "2026-11-23",
    modellName: "claude-sonnet-5",
  };
  const runner = erstelleRunner(deps);
  const zeile = (ziel: string) => speicher.katalog.split("\r\n").find((l) => l.startsWith(`${ziel};`));
  const freigeben = () => tore.splice(0).forEach((r) => r());
  return { runner, speicher, aufrufe, pruefungen, zeile, freigeben };
}

/** Wartet, bis die Bedingung gilt (Mikrotasks/Timer der Schleife laufen lassen). */
async function bis(bedingung: () => boolean) {
  for (let i = 0; i < 200 && !bedingung(); i++) await new Promise((r) => setTimeout(r, 0));
  expect(bedingung()).toBe(true);
}

describe("Runner", () => {
  it("arbeitet die Auswahl der Reihe nach ab und bucht jede Zeile sofort in den Katalog", async () => {
    const t = aufbau({ zeilen: [offen("a.pdf", "mA"), offen("b.pdf", "mB")] });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf", "b.pdf"] });
    await t.runner.fertig();

    expect(t.aufrufe).toEqual(["mA", "mB"]);
    expect(t.speicher.schreibvorgaenge).toBe(2);
    expect(t.zeile("a.pdf")).toBe("a.pdf;Modell mA;12;Operator-Handbuch;mA;1a;erledigt;2026-11-23;0.07;0.12");
    expect(t.zeile("b.pdf")).toMatch(/;erledigt;2026-11-23;0.07;0.12$/);
    const s = t.runner.stand();
    expect(s.laeuft).toBe(false);
    expect(s.haltGrund).toBeNull();
    expect(s.verlauf.map((v) => v.ergebnis)).toEqual(["erledigt", "erledigt"]);
  });

  it("nimmt während des Laufs dazu, ohne Dubletten und ohne die laufende Zeile", async () => {
    const t = aufbau({ zeilen: [offen("a.pdf", "mA"), offen("b.pdf", "mB")], steuerbar: true });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf"] });
    await bis(() => t.aufrufe.length === 1);
    t.runner.dazunehmen(["a.pdf", "b.pdf", "b.pdf"]);
    expect(t.runner.stand().warteschlange).toEqual(["b.pdf"]);
    expect(t.runner.stand().aktuell?.ziel).toBe("a.pdf");

    t.freigeben();
    await bis(() => t.aufrufe.length === 2);
    t.freigeben();
    await t.runner.fertig();
    expect(t.aufrufe).toEqual(["mA", "mB"]);
  });

  it("starten während eines Laufs wirkt wie dazunehmen — keine zweite Schleife", async () => {
    const t = aufbau({ zeilen: [offen("a.pdf", "mA"), offen("b.pdf", "mB")], steuerbar: true });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf"] });
    await bis(() => t.aufrufe.length === 1);
    t.runner.starten({ userId: "u1", ziele: ["b.pdf"] });
    await new Promise((r) => setTimeout(r, 0));
    expect(t.aufrufe).toEqual(["mA"]);

    t.freigeben();
    await bis(() => t.aufrufe.length === 2);
    t.freigeben();
    await t.runner.fertig();
  });

  it("anhalten: das laufende Handbuch wird fertig, danach Stopp, der Rest bleibt in der Warteschlange", async () => {
    const t = aufbau({ zeilen: [offen("a.pdf", "mA"), offen("b.pdf", "mB")], steuerbar: true });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf", "b.pdf"] });
    await bis(() => t.aufrufe.length === 1);
    t.runner.anhalten();
    t.freigeben();
    await t.runner.fertig();

    expect(t.aufrufe).toEqual(["mA"]);
    expect(t.zeile("a.pdf")).toMatch(/;erledigt;/);
    const s = t.runner.stand();
    expect(s.warteschlange).toEqual(["b.pdf"]);
    expect(s.haltGrund).toBe("angehalten");
    expect(s.anhaltenAngefordert).toBe(false);
  });

  it("entfernt eine wartende Zeile aus der Warteschlange", async () => {
    const t = aufbau({ zeilen: [offen("a.pdf", "mA"), offen("b.pdf", "mB")], steuerbar: true });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf", "b.pdf"] });
    await bis(() => t.aufrufe.length === 1);
    t.runner.entfernen("b.pdf");
    t.freigeben();
    await t.runner.fertig();
    expect(t.aufrufe).toEqual(["mA"]);
  });

  it("entfernt die vorderste Zeile während der Vorprüfung: sie wird nicht bezahlt, die nächste nicht verschluckt", async () => {
    const t = aufbau({ zeilen: [offen("a.pdf", "mA"), offen("b.pdf", "mB")], pruefungSteuerbar: true });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf", "b.pdf"] });
    await bis(() => t.pruefungen.length === 1);
    t.runner.entfernen("a.pdf");
    t.freigeben();
    await bis(() => t.pruefungen.length === 2);
    t.freigeben();
    await t.runner.fertig();

    expect(t.aufrufe).toEqual(["mB"]);
    expect(t.zeile("a.pdf")).toMatch(/;offen;;0.07;$/);
  });

  it("kann der Katalog nach einer bezahlten Extraktion nicht geschrieben werden, steht der Betrag im Haltgrund und im Verlauf", async () => {
    const t = aufbau({ zeilen: [offen("a.pdf", "mA"), offen("b.pdf", "mB")], schreibFehler: true });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf", "b.pdf"] });
    await t.runner.fertig();

    expect(t.aufrufe).toEqual(["mA"]);
    const s = t.runner.stand();
    expect(s.haltGrund).toMatch(/\$0,12 nicht gebucht/);
    expect(s.haltGrund).toMatch(/Katalog gesperrt/);
    expect(s.verlauf[0]).toMatchObject({ ziel: "a.pdf", ergebnis: "fehler", kosten: 0.12 });
  });

  it("Budget-Halt rechnet mit der Gesamtsumme und dem Faktor aus erledigten Zeilen", async () => {
    const t = aufbau({
      zeilen: [
        "x.pdf;X;10;Scan;mX;1a;erledigt;2026-11-22;0.06;0.13",
        "y.pdf;Y;12;Scan;mY;1a;erledigt;2026-11-22;0.07;0.26",
        // Eine Fehlerzeile ohne Kosten darf den Faktor nicht drücken.
        "z.pdf;Z;100;Scan;mZ;1a;Fehler: Datei fehlt;2026-11-22;1.00;0.00",
        offen("a.pdf", "mA"),
      ],
      grenze: 0.5,
    });

    // 0,39 ausgegeben + 1,25 · 3,0 · 0,07 ≈ 0,65 > 0,50 → nicht starten.
    t.runner.starten({ userId: "u1", ziele: ["a.pdf"] });
    await t.runner.fertig();

    expect(t.aufrufe).toEqual([]);
    const s = t.runner.stand();
    expect(s.haltGrund).toMatch(/^Budget/);
    expect(s.warteschlange).toEqual(["a.pdf"]);
    expect(s.ausgegeben).toBeCloseTo(0.39);
    expect(s.faktor).toBeCloseTo(3.0, 1);
    expect(s.grenze).toBe(0.5);
  });

  it("zwei Fehler in Folge halten an; eine fehlende Datei zählt nicht mit und kostet nichts", async () => {
    const fehler = { type: "error", error: "Claude ist überlastet.", nutzung: NUTZUNG } as ExtractProgress;
    const t = aufbau({
      zeilen: [offen("a.pdf", "mA"), offen("b.pdf", "mB"), offen("c.pdf", "mC"), offen("d.pdf", "mD")],
      fehlendePdfs: ["a.pdf"],
      ergebnis: { mB: fehler, mC: fehler },
    });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf", "b.pdf", "c.pdf", "d.pdf"] });
    await t.runner.fertig();

    expect(t.aufrufe).toEqual(["mB", "mC"]);
    expect(t.zeile("a.pdf")).toMatch(/;Fehler: Datei fehlt;2026-11-23;0.07;0.00$/);
    expect(t.zeile("b.pdf")).toMatch(/;Fehler: Claude ist überlastet.;2026-11-23;0.07;0.12$/);
    const s = t.runner.stand();
    expect(s.haltGrund).toMatch(/zwei Fehler in Folge/);
    expect(s.warteschlange).toEqual(["d.pdf"]);
  });

  it("überspringt zur Laufzeit, wenn die Familie inzwischen Fakten hat — ohne Kosten, Katalog unverändert", async () => {
    const t = aufbau({
      zeilen: [offen("a.pdf", "mA")],
      treffer: { mA: { von: "Averell Lee", sichtbarkeit: "privat" } },
    });
    const vorher = t.speicher.katalog;

    t.runner.starten({ userId: "u1", ziele: ["a.pdf"] });
    await t.runner.fertig();

    expect(t.aufrufe).toEqual([]);
    expect(t.speicher.katalog).toBe(vorher);
    expect(t.runner.stand().verlauf[0]).toMatchObject({
      ziel: "a.pdf",
      ergebnis: "uebersprungen",
      text: "hat schon Fakten (Averell Lee, privat)",
      kosten: 0,
    });
  });

  it("schreibt nur die eigene Zeile, auch wenn der Katalog zwischendurch geändert wurde", async () => {
    const t = aufbau({ zeilen: [offen("a.pdf", "mA"), offen("b.pdf", "mB")], steuerbar: true });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf"] });
    await bis(() => t.aufrufe.length === 1);
    // Frank speichert währenddessen aus Numbers: andere Zeile geändert.
    t.speicher.katalog = t.speicher.katalog.replace("b.pdf;Modell mB;12;Operator-Handbuch", "b.pdf;Modell mB;12;Handbuch-NEU");
    t.freigeben();
    await t.runner.fertig();

    expect(t.zeile("b.pdf")).toContain("Handbuch-NEU");
    expect(t.zeile("a.pdf")).toMatch(/;erledigt;/);
  });

  it("meldet den Fortschritt der laufenden Zeile", async () => {
    const t = aufbau({ zeilen: [offen("a.pdf", "mA")], steuerbar: true });

    t.runner.starten({ userId: "u1", ziele: ["a.pdf"] });
    await bis(() => t.runner.stand().aktuell?.meldung === "Paket 1/1 (S. 1–12)");
    expect(t.runner.stand().laeuft).toBe(true);
    t.freigeben();
    await t.runner.fertig();
    expect(t.runner.stand().aktuell).toBeNull();
  });
});

describe("holeRunner", () => {
  afterEach(() => {
    delete (globalThis as { __handbuchLauf?: unknown }).__handbuchLauf;
  });

  it("liefert beim zweiten Aufruf dasselbe Objekt — Hot-Reload erzeugt keinen zweiten Runner", () => {
    const a = holeRunner(() => aufbau({ zeilen: [] }).runner);
    const b = holeRunner(() => aufbau({ zeilen: [] }).runner);
    expect(b).toBe(a);
  });
});
