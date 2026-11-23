import { describe, expect, it } from "vitest";
import { einstellungenSchema, startProbleme } from "@/lib/umfrage";
import { fragenAusVorlage, VORLAGEN } from "@/lib/umfrage-vorlagen";

const vorlage = VORLAGEN.find((v) => v.key === "wie-laeufts-2026-11")!;
let n = 0;
const fragen = fragenAusVorlage(vorlage, () => `id${++n}`);

describe("Vorlage „Wie läuft's? (11/2026)“", () => {
  it("hat 11 Fragen in Reihenfolge, jede mit gültigen Einstellungen", () => {
    expect(fragen).toHaveLength(11);
    expect(fragen.map((f) => f.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    for (const f of fragen) expect(einstellungenSchema.safeParse(f.einstellungen).success).toBe(true);
  });

  it("Frage 5 bewertet Frage 1", () => {
    expect(fragen[4].einstellungen).toEqual({ typ: "bewertung", bezugFrageId: fragen[0].id });
  });

  it("nur Beitrag, Selbst betreiben und Stammtisch sind mit Namen", () => {
    expect(fragen.filter((f) => f.mitNamen).map((f) => f.position)).toEqual([9, 10, 11]);
  });

  it("ist startbereit, sobald ein Ende gesetzt ist", () => {
    const jetzt = new Date("2026-11-23T12:00:00Z");
    expect(startProbleme({ endetAm: new Date("2026-12-14T23:59:00Z") }, fragen, jetzt)).toEqual([]);
  });

  it("enthält keine Farb-Emojis", () => {
    expect(JSON.stringify(VORLAGEN)).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("Mailtexte nutzen die Platzhalter", () => {
    for (const t of [vorlage.mailText, vorlage.erinnerungText]) {
      expect(t).toContain("{{vorname}}");
      expect(t).toContain("{{endet_am}}");
    }
  });
});
