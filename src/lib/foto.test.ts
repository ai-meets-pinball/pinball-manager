import { describe, expect, it } from "vitest";
import { listenFoto } from "@/lib/foto";

describe("listenFoto", () => {
  it("Katalogbild von OPDB: die kleine Fassung", () => {
    expect(listenFoto("https://img.opdb.org/abc-123-medium.jpg")).toBe(
      "https://img.opdb.org/abc-123-small.jpg",
    );
  });

  it("OPDB-Bild in anderer Größe bleibt, wie es ist", () => {
    expect(listenFoto("https://img.opdb.org/abc-large.jpg")).toBe("https://img.opdb.org/abc-large.jpg");
    expect(listenFoto("https://img.opdb.org/abc-small.jpg")).toBe("https://img.opdb.org/abc-small.jpg");
  });

  it("eigenes Foto bleibt — auch wenn es zufällig so endet", () => {
    const eigenes = "https://x.public.blob.vercel-storage.com/machine-photos/u/foto-medium.jpg";
    expect(listenFoto(eigenes)).toBe(eigenes);
  });

  it("ohne Foto: null", () => {
    expect(listenFoto(null)).toBeNull();
    expect(listenFoto("")).toBeNull();
  });
});
