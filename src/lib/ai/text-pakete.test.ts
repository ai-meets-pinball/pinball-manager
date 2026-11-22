import { describe, expect, it } from "vitest";
import { TEXT_PAKET_MAX_ZEICHEN, textPakete } from "@/lib/ai/text-pakete";

const seite = (n: number, inhalt: string) => `--- Seite ${n} ---\n${inhalt}`;

describe("textPakete", () => {
  it("leer → keine Pakete", () => {
    expect(textPakete("")).toEqual([]);
    expect(textPakete("   \n\n")).toEqual([]);
  });

  it("kurzer Text → ein Paket über alle Seiten", () => {
    const text = [seite(1, "a"), seite(2, "b"), seite(3, "c")].join("\n\n");
    expect(textPakete(text)).toEqual([{ text, vonSeite: 1, bisSeite: 3 }]);
  });

  it("schneidet an Seitengrenzen, wenn das Budget voll ist", () => {
    const text = [seite(1, "x".repeat(40)), seite(2, "y".repeat(40)), seite(3, "z".repeat(40))].join("\n\n");
    const pakete = textPakete(text, 120);
    expect(pakete.map((p) => [p.vonSeite, p.bisSeite])).toEqual([
      [1, 2],
      [3, 3],
    ]);
    expect(pakete[0].text).toContain("--- Seite 2 ---");
    expect(pakete[1].text.startsWith("--- Seite 3 ---")).toBe(true);
  });

  it("eine überlange Seite wird an Zeilenumbrüchen geteilt, nie mitten in der Zeile", () => {
    const zeilen = Array.from({ length: 10 }, (_, i) => `Zeile ${i} ${"-".repeat(20)}`);
    const text = seite(7, zeilen.join("\n"));
    const pakete = textPakete(text, 100);
    expect(pakete.length).toBeGreaterThan(1);
    for (const p of pakete) {
      expect(p.vonSeite).toBe(7);
      expect(p.bisSeite).toBe(7);
      expect(p.text.length).toBeLessThanOrEqual(100);
    }
    const wieder = pakete.map((p) => p.text).join("\n");
    expect(wieder.split("\n").filter((z) => z.startsWith("Zeile"))).toHaveLength(10);
  });

  it("ohne Seitenmarken → fortlaufend nummeriert", () => {
    const pakete = textPakete("nur Text ohne Marke", 1000);
    expect(pakete).toEqual([{ text: "nur Text ohne Marke", vonSeite: 1, bisSeite: 1 }]);
  });

  it("Standardbudget bleibt unter dem 32k-Kontext", () => {
    expect(TEXT_PAKET_MAX_ZEICHEN).toBeLessThanOrEqual(100_000);
  });
});
