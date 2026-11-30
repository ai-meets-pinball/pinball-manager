import { describe, expect, it } from "vitest";
import { aktivesBlatt } from "@/lib/maschinen-blatt";

describe("aktivesBlatt", () => {
  it("nimmt ein bekanntes Blatt, wie es gewünscht ist", () => {
    expect(aktivesBlatt("wartung", true)).toBe("wartung");
    expect(aktivesBlatt("dokumente", false)).toBe("dokumente");
  });

  it("ohne Wunsch oder mit unbekanntem Wunsch: Übersicht", () => {
    expect(aktivesBlatt(undefined, true)).toBe("uebersicht");
    expect(aktivesBlatt("gibt-es-nicht", true)).toBe("uebersicht");
    expect(aktivesBlatt("", true)).toBe("uebersicht");
  });

  it("der Guide-Reiter nur, wenn er sichtbar ist — sonst Übersicht", () => {
    expect(aktivesBlatt("guide", true)).toBe("guide");
    expect(aktivesBlatt("guide", false)).toBe("uebersicht");
  });
});
