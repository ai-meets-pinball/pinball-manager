import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  Die Befehle der Seite „Handbuch-Lauf" — nur die Regel, die vor Geld steht:
  ohne Rechtebestätigung kommt kein Handbuch in den Lauf, auch nicht per
  „Dazunehmen" in einen laufenden.
*/

const fake = vi.hoisted(() => ({ starten: vi.fn(), dazunehmen: vi.fn() }));
vi.mock("@/lib/handbuch-lauf-server", () => ({
  nurImDevBetrieb: () => {},
  runner: () => fake,
  schreibeGrenze: vi.fn(),
}));
vi.mock("@/lib/session", () => ({ requireSuperAdmin: async () => ({ id: "u1" }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { laufDazunehmen, laufStarten } = await import("@/db/actions/handbuch-lauf");

beforeEach(() => {
  fake.starten.mockReset();
  fake.dazunehmen.mockReset();
});

describe("Rechtebestätigung", () => {
  it("laufStarten ohne Bestätigung startet nichts", async () => {
    expect((await laufStarten(["a.pdf"], false)).error).toMatch(/Rechte/);
    expect(fake.starten).not.toHaveBeenCalled();
  });

  it("laufDazunehmen ohne Bestätigung nimmt nichts dazu", async () => {
    expect((await laufDazunehmen(["a.pdf"], false)).error).toMatch(/Rechte/);
    expect(fake.dazunehmen).not.toHaveBeenCalled();
  });

  it("laufDazunehmen mit Bestätigung reicht die Auswahl weiter", async () => {
    expect(await laufDazunehmen(["a.pdf"], true)).toEqual({ ok: true });
    expect(fake.dazunehmen).toHaveBeenCalledWith(["a.pdf"]);
  });
});
