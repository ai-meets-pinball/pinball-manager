import { describe, expect, it } from "vitest";
import { fehlerJeMaschine } from "@/lib/fehler-liste";

const f = (machineId: string, modell: string, prioritaet: string, tag: number) => ({
  machineId,
  hersteller: "Williams",
  modell,
  prioritaet,
  datum: new Date(2026, 11, tag),
});

describe("fehlerJeMaschine", () => {
  it("keine Fehler → keine Gruppen", () => {
    expect(fehlerJeMaschine([])).toEqual([]);
  });

  it("Maschinen alphabetisch, je Maschine die dringendsten Fehler zuerst", () => {
    const g = fehlerJeMaschine([f("m2", "Twilight Zone", "mittel", 1), f("m1", "Congo", "niedrig", 3), f("m1", "Congo", "kritisch", 2)]);
    expect(g.map((x) => x.name)).toEqual(["Congo | Williams", "Twilight Zone | Williams"]);
    expect(g[0].fehler.map((x) => x.prioritaet)).toEqual(["kritisch", "niedrig"]);
  });

  it("zwei Geräte desselben Modells bleiben getrennt", () => {
    const g = fehlerJeMaschine([f("a", "Congo", "hoch", 1), f("b", "Congo", "hoch", 2)]);
    expect(g).toHaveLength(2);
    expect(g.map((x) => x.fehler.length)).toEqual([1, 1]);
  });

  it("ein einzelner Fehler bildet eine Gruppe", () => {
    const einer = f("m1", "Congo", "hoch", 1);
    expect(fehlerJeMaschine([einer])).toEqual([{ machineId: "m1", name: "Congo | Williams", fehler: [einer] }]);
  });
});
