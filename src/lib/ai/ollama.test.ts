import { describe, expect, it } from "vitest";
import { OLLAMA_NUM_CTX, OLLAMA_NUM_PREDICT, ollamaEnde } from "@/lib/ai/ollama";
import { TEXT_PAKET_MAX_ZEICHEN } from "@/lib/ai/text-pakete";

describe("ollamaEnde", () => {
  it("»length« = Antwortlimit erreicht → abgeschnitten (Paket wird übersprungen)", () => {
    expect(ollamaEnde("length")).toBe("abgeschnitten");
  });

  it("»stop« oder unbekannt → fertig", () => {
    expect(ollamaEnde("stop")).toBe("fertig");
    expect(ollamaEnde(undefined)).toBe("fertig");
  });
});

describe("Antwortlimit", () => {
  it("ein volles Text-Paket (~4 Zeichen je Token) plus die maximale Antwort passen in den Kontext", () => {
    expect(TEXT_PAKET_MAX_ZEICHEN / 4 + OLLAMA_NUM_PREDICT).toBeLessThanOrEqual(OLLAMA_NUM_CTX);
  });
});
