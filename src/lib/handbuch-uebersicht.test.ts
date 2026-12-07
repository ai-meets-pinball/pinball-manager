import { describe, expect, it } from "vitest";
import { nachGeneration } from "@/lib/handbuch-uebersicht";

const m = (generation: string | null, modell: string, hersteller = "Stern", baujahr: number | null = 2020) => ({ generation, hersteller, modell, baujahr });

describe("nachGeneration", () => {
  it("leere Liste → keine Gruppen", () => {
    expect(nachGeneration([])).toEqual([]);
  });

  it("gruppiert je Generation, Gruppen und Modelle alphabetisch", () => {
    const g = nachGeneration([m("WPC-95", "Scared Stiff"), m("SPIKE2", "Godzilla (Pro)"), m("WPC-95", "Attack From Mars")]);
    expect(g.map((x) => x.generation)).toEqual(["SPIKE2", "WPC-95"]);
    expect(g[1].modelle.map((x) => x.modell)).toEqual(["Attack From Mars", "Scared Stiff"]);
  });

  it("Modelle ohne Generation stehen gesammelt am Ende", () => {
    const g = nachGeneration([m(null, "Exot"), m("Zaccaria", "Farfalla"), m(null, "Anderer Exot")]);
    expect(g.map((x) => x.generation)).toEqual(["Zaccaria", null]);
    expect(g[1].modelle).toHaveLength(2);
  });

  it("ein einzelnes Modell bildet eine Gruppe", () => {
    expect(nachGeneration([m("WPC-95", "Congo")])).toEqual([{ generation: "WPC-95", modelle: [m("WPC-95", "Congo")] }]);
  });
});
