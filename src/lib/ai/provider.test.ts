import { afterEach, describe, expect, it } from "vitest";
import {
  CLAUDE_TOKENS_JE_SEITE,
  claudePdfMaxPages,
  ollamaModelle,
  resolveOllamaModell,
} from "@/lib/ai/provider";

const fd = (modell?: string) => {
  const f = new FormData();
  if (modell !== undefined) f.set("ollamaModell", modell);
  return f;
};

const env = { ...process.env };
afterEach(() => {
  delete process.env.OLLAMA_MODELS;
  delete process.env.OLLAMA_MODEL;
  Object.assign(process.env, env);
});

describe("ollamaModelle", () => {
  it("ohne Konfiguration → das Standardmodell", () => {
    delete process.env.OLLAMA_MODELS;
    delete process.env.OLLAMA_MODEL;
    expect(ollamaModelle()).toEqual(["gemma3:12b"]);
  });

  it("OLLAMA_MODEL allein → eine Wahl", () => {
    delete process.env.OLLAMA_MODELS;
    process.env.OLLAMA_MODEL = "qwen3:14b";
    expect(ollamaModelle()).toEqual(["qwen3:14b"]);
  });

  it("OLLAMA_MODELS: Komma-Liste, Leerzeichen und Leereinträge egal", () => {
    process.env.OLLAMA_MODELS = " gpt-oss:120b , nemotron-3.5-super:latest,, ";
    expect(ollamaModelle()).toEqual(["gpt-oss:120b", "nemotron-3.5-super:latest"]);
  });
});

describe("claudePdfMaxPages", () => {
  it("ein Haiku-Paket passt mit Prompt in den 200k-Kontext (LOTR: 100 Seiten waren 272k)", () => {
    expect(claudePdfMaxPages("auto") * CLAUDE_TOKENS_JE_SEITE).toBeLessThan(200_000 - 20_000);
  });

  it("ein Sonnet-Paket passt in 1M und bleibt unter dem API-Limit von 600 Seiten", () => {
    expect(claudePdfMaxPages("anthropic")).toBeLessThanOrEqual(600);
    expect(claudePdfMaxPages("anthropic") * CLAUDE_TOKENS_JE_SEITE).toBeLessThan(1_000_000);
  });
});

describe("resolveOllamaModell", () => {
  it("gewähltes Modell aus der Liste", () => {
    process.env.OLLAMA_MODELS = "gpt-oss:120b,nemotron-3.5-super:latest";
    expect(resolveOllamaModell(fd("nemotron-3.5-super:latest"))).toBe("nemotron-3.5-super:latest");
  });

  it("fremder Wert → undefined (nie ein unkonfiguriertes Modell erzwingbar)", () => {
    process.env.OLLAMA_MODELS = "gpt-oss:120b";
    expect(resolveOllamaModell(fd("llama3.2:3b"))).toBeUndefined();
    expect(resolveOllamaModell(fd("../etc"))).toBeUndefined();
  });

  it("kein Feld → undefined (Adapter-Standard)", () => {
    process.env.OLLAMA_MODELS = "gpt-oss:120b";
    expect(resolveOllamaModell(fd())).toBeUndefined();
  });
});
