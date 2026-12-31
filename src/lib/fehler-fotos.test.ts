import { describe, expect, it } from "vitest";
import { pruefeFotoAenderung } from "@/lib/fehler-fotos";

describe("pruefeFotoAenderung", () => {
  it("ohne Änderung bleibt alles, wie es ist", () => {
    expect(pruefeFotoAenderung({ vorhanden: ["a"], entfernt: [], neu: 0, max: 5 })).toEqual({ entfernen: [] });
    expect(pruefeFotoAenderung({ vorhanden: [], entfernt: [], neu: 0, max: 5 })).toEqual({ entfernen: [] });
  });

  it("vorhandene und neue Fotos zählen zusammen", () => {
    const vorhanden = ["a", "b", "c", "d"];
    expect(pruefeFotoAenderung({ vorhanden, entfernt: [], neu: 1, max: 5 })).toEqual({ entfernen: [] });
    expect(pruefeFotoAenderung({ vorhanden, entfernt: [], neu: 2, max: 5 })).toEqual({
      error: "Höchstens 5 Fotos je Fehler.",
    });
  });

  it("ein entferntes Foto macht Platz für ein neues", () => {
    const vorhanden = ["a", "b", "c", "d", "e"];
    expect(pruefeFotoAenderung({ vorhanden, entfernt: ["b"], neu: 1, max: 5 })).toEqual({ entfernen: ["b"] });
  });

  it("fremde und doppelte ids entfernen nichts und schaffen keinen Platz", () => {
    const vorhanden = ["a", "b", "c", "d", "e"];
    expect(pruefeFotoAenderung({ vorhanden, entfernt: ["fremd"], neu: 0, max: 5 })).toEqual({ entfernen: [] });
    expect(pruefeFotoAenderung({ vorhanden, entfernt: ["fremd"], neu: 1, max: 5 })).toHaveProperty("error");
    expect(pruefeFotoAenderung({ vorhanden, entfernt: ["a", "a"], neu: 2, max: 5 })).toHaveProperty("error");
  });
});
