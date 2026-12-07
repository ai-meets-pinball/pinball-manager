import { describe, expect, it } from "vitest";
import { juengsteVeroeffentlichte, parseZusammenfassung } from "@/lib/umfrage-zusammenfassung";

const GUELTIG = {
  stand: "2026-11-29",
  kernaussagen: ["9 von 10 wollen zum Stammtisch."],
  themen: [{ titel: "Geschwindigkeit", text: "Seiten laden träge.", nennungen: 4 }],
  massnahmen: [{ titel: "Ladezeiten senken", warum: "Häufigste Kritik.", prioritaet: "hoch" }],
};

describe("parseZusammenfassung", () => {
  it("liest eine gültige Zusammenfassung", () => {
    expect(parseZusammenfassung(GUELTIG)).toEqual(GUELTIG);
  });

  it("noch keine Zusammenfassung (null) bleibt null", () => {
    expect(parseZusammenfassung(null)).toBeNull();
    expect(parseZusammenfassung(undefined)).toBeNull();
  });

  it("eine kaputte Zusammenfassung wird zu null statt die Seite zu sprengen", () => {
    expect(parseZusammenfassung({ ...GUELTIG, massnahmen: [{ titel: "x", warum: "y", prioritaet: "dringend" }] })).toBeNull();
    expect(parseZusammenfassung({ ...GUELTIG, themen: [{ titel: "x", text: "y", nennungen: -1 }] })).toBeNull();
    expect(parseZusammenfassung("Text")).toBeNull();
  });
});

describe("Stand einer Maßnahme", () => {
  it("Stand und Kommentar sind freiwillig und bleiben erhalten", () => {
    const mit = { ...GUELTIG, massnahmen: [{ ...GUELTIG.massnahmen[0], stand: "erledigt", kommentar: "Funktionen laufen in Frankfurt." }] };
    expect(parseZusammenfassung(mit)).toEqual(mit);
  });

  it("ein unbekannter Stand macht die Zusammenfassung ungültig", () => {
    expect(parseZusammenfassung({ ...GUELTIG, massnahmen: [{ ...GUELTIG.massnahmen[0], stand: "fast" }] })).toBeNull();
  });
});

describe("juengsteVeroeffentlichte", () => {
  const u = (id: string, veroeffentlicht?: string) => ({ id, zusammenfassung: veroeffentlicht ? { ...GUELTIG, veroeffentlicht } : GUELTIG });

  it("ohne Veröffentlichungsdatum ist nichts öffentlich", () => {
    expect(juengsteVeroeffentlichte([u("a"), { id: "b", zusammenfassung: null }])).toBeNull();
    expect(juengsteVeroeffentlichte([])).toBeNull();
  });

  it("nimmt die zuletzt veröffentlichte, gleich in welcher Reihenfolge", () => {
    const liste = [u("alt", "2026-06-01"), u("neu", "2026-12-07"), u("nie")];
    expect(juengsteVeroeffentlichte(liste)?.umfrage.id).toBe("neu");
    expect(juengsteVeroeffentlichte([...liste].reverse())?.zusammenfassung.veroeffentlicht).toBe("2026-12-07");
  });

  it("eine kaputte Zusammenfassung wird nie öffentlich", () => {
    expect(juengsteVeroeffentlichte([{ id: "x", zusammenfassung: { veroeffentlicht: "2026-12-07" } }])).toBeNull();
  });
});
