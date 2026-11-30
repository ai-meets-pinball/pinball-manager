import { describe, expect, it } from "vitest";
import { fassungMasse, fassungPfad, fassungVon, listenFoto } from "@/lib/foto";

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

  it("eigenes Foto mit kleiner Fassung: die Fassung", () => {
    expect(listenFoto("https://x/a.jpg", "https://x/a.klein.jpg")).toBe("https://x/a.klein.jpg");
    expect(listenFoto("https://x/a.jpg", null)).toBe("https://x/a.jpg");
  });

  it("ohne Foto: null — auch wenn eine Fassung übrig wäre", () => {
    expect(listenFoto(null)).toBeNull();
    expect(listenFoto("")).toBeNull();
    expect(listenFoto(null, "https://x/a.klein.jpg")).toBeNull();
  });
});

describe("fassungPfad / fassungVon", () => {
  it("die Endung des Originals weicht der Fassung", () => {
    expect(fassungPfad("fault-images/u1/abc-XyZ.png", "klein")).toBe("fault-images/u1/abc-XyZ.klein.jpg");
    expect(fassungPfad("fault-images/u1/abc-XyZ.jpeg", "mittel")).toBe("fault-images/u1/abc-XyZ.mittel.jpg");
  });

  it("geht auch mit einer ganzen URL", () => {
    expect(fassungPfad("https://h/avatars/u1/a.webp", "klein")).toBe("https://h/avatars/u1/a.klein.jpg");
  });

  it("erkennt eine Fassung am Ende des Pfads — und nur dort", () => {
    expect(fassungVon("a/b/c.klein.jpg")).toBe("klein");
    expect(fassungVon("a/b/c.mittel.jpg")).toBe("mittel");
    expect(fassungVon("a/b/c.jpg")).toBeNull();
    expect(fassungVon("a/b/c.klein.png")).toBeNull();
    // Ein Original bekommt vom Speicher ein Zufalls-Suffix VOR die Endung.
    expect(fassungVon("a/b/c.klein-AbC123.jpg")).toBeNull();
  });

  it("die Fassung einer Fassung ist wieder als Fassung erkennbar", () => {
    expect(fassungVon(fassungPfad("a/b/c.jpg", "klein"))).toBe("klein");
  });
});

describe("fassungMasse", () => {
  it("Querformat: die Breite wird zur Kante", () => {
    expect(fassungMasse(4000, 3000, 1600)).toEqual({ breite: 1600, hoehe: 1200 });
  });

  it("Hochformat: die Höhe wird zur Kante", () => {
    expect(fassungMasse(3000, 4000, 512)).toEqual({ breite: 384, hoehe: 512 });
  });

  it("schon klein genug: keine Fassung", () => {
    expect(fassungMasse(512, 300, 512)).toBeNull();
    expect(fassungMasse(1, 1, 512)).toBeNull();
  });

  it("ein Pixel über der Kante: Fassung", () => {
    expect(fassungMasse(513, 100, 512)).toEqual({ breite: 512, hoehe: 100 });
  });

  it("extrem schmal: keine Seite fällt auf null", () => {
    expect(fassungMasse(10000, 2, 512)).toEqual({ breite: 512, hoehe: 1 });
  });
});
