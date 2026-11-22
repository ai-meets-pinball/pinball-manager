import { describe, expect, it } from "vitest";
import { darfWeiter, gebuchteKosten, kostenUsd, preisFuer } from "@/lib/lauf-budget";

describe("kostenUsd", () => {
  it("rechnet Sonnet 5 mit $2 / $10 je Million Tokens", () => {
    // Gemessen beim LOTR-Handbuch: 665k ein, 73k aus ≈ $2,06.
    expect(kostenUsd({ eingabe: 665_285, ausgabe: 73_238 }, preisFuer("claude-sonnet-5"))).toBeCloseTo(2.063, 3);
  });

  it("null Tokens kosten nichts", () => {
    expect(kostenUsd({ eingabe: 0, ausgabe: 0 }, preisFuer("claude-sonnet-5"))).toBe(0);
  });
});

describe("preisFuer", () => {
  it("kennt Sonnet 5 und 5.5", () => {
    expect(preisFuer("claude-sonnet-5")).toEqual({ eingabe: 2, ausgabe: 10 });
    expect(preisFuer("claude-sonnet-5-5")).toEqual({ eingabe: 2, ausgabe: 10 });
  });

  it("wirft bei einem unbekannten Modell, statt mit falschem Preis zu rechnen", () => {
    expect(() => preisFuer("claude-opus-5-5")).toThrow(/Kein Preis/);
  });
});

describe("darfWeiter", () => {
  it("weiter, solange bisher + Schätzung mit 25 % Luft unter der Grenze bleibt", () => {
    expect(darfWeiter({ bisher: 40, schaetzung: 8, grenze: 50 })).toBe(true); // 40 + 10 = 50
  });

  it("hält an, wenn das nächste Handbuch die Grenze reißen könnte", () => {
    expect(darfWeiter({ bisher: 40, schaetzung: 8.01, grenze: 50 })).toBe(false);
  });

  it("hält an, wenn die Grenze schon erreicht ist", () => {
    expect(darfWeiter({ bisher: 50, schaetzung: 0, grenze: 50 })).toBe(true);
    expect(darfWeiter({ bisher: 50.01, schaetzung: 0, grenze: 50 })).toBe(false);
  });
});

describe("gebuchteKosten", () => {
  it("bucht den echten Verbrauch, wenn er gemeldet wurde", () => {
    expect(gebuchteKosten({ eingabe: 1_000_000, ausgabe: 0 }, 5, preisFuer("claude-sonnet-5"))).toBe(2);
  });

  it("ohne Meldung die Schätzung mit Luft — lieber zu früh anhalten", () => {
    expect(gebuchteKosten(undefined, 4, preisFuer("claude-sonnet-5"))).toBe(5);
  });
});
