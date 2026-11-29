import { describe, expect, it } from "vitest";
import { parseZusammenfassung } from "@/lib/umfrage-zusammenfassung";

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
