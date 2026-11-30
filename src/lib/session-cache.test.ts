import { describe, expect, it } from "vitest";
import { SESSION_CACHE_SEKUNDEN, cacheAuffrischen, istSchreibzugriff } from "@/lib/session-cache";

const MIN = 60_000;

describe("cacheAuffrischen", () => {
  it("ohne bekannten Stand (Seite frisch geladen): auffrischen", () => {
    expect(cacheAuffrischen(null, 0)).toBe(true);
  });

  it("kurz nach dem letzten Auffrischen: nicht", () => {
    expect(cacheAuffrischen(0, 0)).toBe(false);
    expect(cacheAuffrischen(0, 4 * MIN - 1)).toBe(false);
  });

  it("eine Minute vor dem Ablauf: auffrischen", () => {
    expect(cacheAuffrischen(0, 4 * MIN)).toBe(true);
    expect(cacheAuffrischen(0, 60 * MIN)).toBe(true);
  });

  it("die Schwelle liegt vor der Lebensdauer des Cookies", () => {
    expect(4 * MIN).toBeLessThan(SESSION_CACHE_SEKUNDEN * 1000);
  });
});

describe("istSchreibzugriff", () => {
  it("Formular (Server Action): ja", () => {
    expect(istSchreibzugriff(new Headers({ "next-action": "abc" }))).toBe(true);
  });

  it("Seitenaufruf, auch als RSC-Nachladen: nein", () => {
    expect(istSchreibzugriff(new Headers())).toBe(false);
    expect(istSchreibzugriff(new Headers({ rsc: "1" }))).toBe(false);
  });
});
