import { describe, expect, it } from "vitest";
import {
  ausgegeben,
  bucheErgebnis,
  parseKatalog,
  serialisiereKatalog,
  waehlbarkeit,
  type KatalogZeile,
} from "@/lib/handbuch-katalog";

const KOPF = "ziel;art;model_id;charge;umwandlung;datum_umwandlung;kosten_schaetzung;kosten_usd";

/** Eine wählbare Zeile — Abweichungen je Test darüberlegen. */
const zeile = (z: Partial<KatalogZeile>): KatalogZeile => ({
  ziel: "Williams/Gorgar (1979)/Operator-Handbuch.pdf",
  art: "Operator-Handbuch",
  model_id: "m1",
  charge: "1a",
  umwandlung: "offen",
  datum_umwandlung: "",
  kosten_schaetzung: "0.07",
  kosten_usd: "",
  ...z,
});

describe("parseKatalog / serialisiereKatalog", () => {
  it("liest Semikolon + CRLF und schreibt byte-gleich zurück", () => {
    const text = `${KOPF};frei\r\na.pdf;Handbuch;m1;1a;offen;;0.07;;x\r\nb.pdf;Schaltplan;;;übersprungen;;;;\r\n`;
    expect(serialisiereKatalog(parseKatalog(text))).toBe(text);
  });

  it("behält LF bei, wenn die Datei LF hat", () => {
    const text = `${KOPF}\na.pdf;Handbuch;m1;1a;offen;;0.07;\n`;
    const k = parseKatalog(text);
    expect(k.zeilenende).toBe("\n");
    expect(serialisiereKatalog(k)).toBe(text);
  });

  it("gibt unbekannte Spalten unverändert durch", () => {
    const k = parseKatalog(`${KOPF};sha1\r\na.pdf;Handbuch;m1;1a;offen;;0.07;;abc\r\n`);
    expect(k.zeilen[0].sha1).toBe("abc");
  });

  it("ersetzt ein Semikolon in einem Wert beim Schreiben", () => {
    const k = parseKatalog(`${KOPF}\na.pdf;Handbuch;m1;1a;offen;;0.07;\n`);
    k.zeilen[0].umwandlung = "Fehler: a; b";
    expect(serialisiereKatalog(k)).toContain("Fehler: a, b");
  });

  it("ersetzt Anführungszeichen beim Schreiben — eine API-Fehlermeldung ist JSON", () => {
    const k = parseKatalog(`${KOPF}\na.pdf;Handbuch;m1;1a;offen;;0.07;\n`);
    k.zeilen[0].umwandlung = 'Fehler: 400 {"type":"error"}';
    const text = serialisiereKatalog(k);
    expect(text).toContain("Fehler: 400 {'type':'error'}");
    expect(() => parseKatalog(text)).not.toThrow();
  });

  it("bricht bei Anführungszeichen ab", () => {
    expect(() => parseKatalog(`${KOPF}\n"a.pdf";Handbuch;m1;1a;offen;;0.07;\n`)).toThrow(/Anführungszeichen/);
  });

  it("bricht bei einem Komma-Betrag ab, statt ihn als 0 zu lesen (Bremse!)", () => {
    expect(() => parseKatalog(`${KOPF}\na.pdf;Handbuch;m1;1a;offen;;0.07;12,50\n`)).toThrow(/kosten_usd.*12,50/);
    expect(() => parseKatalog(`${KOPF}\na.pdf;Handbuch;m1;1a;offen;;0,07;\n`)).toThrow(/kosten_schaetzung/);
  });

  it("bricht ab, wenn eine Pflichtspalte fehlt", () => {
    expect(() => parseKatalog("ziel;model_id\na.pdf;m1\n")).toThrow(/kosten_usd/);
  });
});

describe("waehlbarkeit", () => {
  it("offen, mit Charge und ohne Familien-Treffer → wählbar", () => {
    expect(waehlbarkeit(zeile({}), undefined)).toEqual({ waehlbar: true });
  });

  it("Familien-Treffer → gesperrt, mit Autor und Sichtbarkeit", () => {
    expect(waehlbarkeit(zeile({}), { von: "Averell Lee", sichtbarkeit: "privat" })).toEqual({
      waehlbar: false,
      grund: "hat schon Fakten (Averell Lee, privat)",
    });
    expect(waehlbarkeit(zeile({}), { von: "Frank", sichtbarkeit: "oeffentlich" })).toEqual({
      waehlbar: false,
      grund: "hat schon Fakten (Frank, öffentlich)",
    });
  });

  it("über 50 MB → gesperrt", () => {
    expect(waehlbarkeit(zeile({ umwandlung: "offen (über 50 MB, erst teilen)" }), undefined)).toEqual({
      waehlbar: false,
      grund: "über 50 MB",
    });
  });

  it("übersprungen → gesperrt mit der Art", () => {
    expect(waehlbarkeit(zeile({ umwandlung: "übersprungen", art: "Schaltplan", charge: "" }), undefined)).toEqual({
      waehlbar: false,
      grund: "übersprungen: Schaltplan",
    });
  });

  it("ohne Schätzung → gesperrt — ohne Schätzung greift keine Bremse", () => {
    expect(waehlbarkeit(zeile({ kosten_schaetzung: "" }), undefined)).toEqual({ waehlbar: false, grund: "keine Schätzung" });
    expect(waehlbarkeit(zeile({ kosten_schaetzung: "0" }), undefined)).toEqual({ waehlbar: false, grund: "keine Schätzung" });
  });

  it("ohne Charge → gesperrt", () => {
    expect(waehlbarkeit(zeile({ charge: "" }), undefined)).toEqual({ waehlbar: false, grund: "keine Charge" });
  });

  it("ohne Modell → gesperrt", () => {
    expect(waehlbarkeit(zeile({ model_id: "" }), undefined)).toEqual({
      waehlbar: false,
      grund: "kein Modell in der App",
    });
  });

  it("erledigt → gesperrt mit Datum, auch wenn die Familie jetzt (eigene) Fakten hat", () => {
    expect(
      waehlbarkeit(zeile({ umwandlung: "erledigt", datum_umwandlung: "2026-11-23" }), {
        von: "Frank",
        sichtbarkeit: "oeffentlich",
      }),
    ).toEqual({ waehlbar: false, grund: "erledigt am 2026-11-23" });
  });

  it("Fehler: … → wieder wählbar", () => {
    expect(waehlbarkeit(zeile({ umwandlung: "Fehler: Claude überlastet" }), undefined)).toEqual({ waehlbar: true });
  });

  it("„vorhanden in der App“ ohne Charge nennt den Status, nicht die fehlende Charge", () => {
    expect(waehlbarkeit(zeile({ umwandlung: "vorhanden in der App (privat)", charge: "" }), undefined)).toEqual({
      waehlbar: false,
      grund: "vorhanden in der App (privat)",
    });
  });

  it("unbekannter Status → gesperrt mit dem Status", () => {
    expect(waehlbarkeit(zeile({ umwandlung: "vorhanden in der App (privat)" }), undefined)).toEqual({
      waehlbar: false,
      grund: "vorhanden in der App (privat)",
    });
  });
});

describe("bucheErgebnis", () => {
  it("Erfolg setzt erledigt, Datum und Kosten", () => {
    const z = bucheErgebnis(zeile({}), { ok: true, datum: "2026-11-23", kosten: 0.131 });
    expect(z).toMatchObject({ umwandlung: "erledigt", datum_umwandlung: "2026-11-23", kosten_usd: "0.13" });
  });

  it("addiert die Kosten bei einer wiederholten Fehlerzeile, statt sie zu überschreiben", () => {
    const z = bucheErgebnis(zeile({ umwandlung: "Fehler: x", kosten_usd: "0.04" }), {
      ok: true,
      datum: "2026-11-23",
      kosten: 0.13,
    });
    expect(z.kosten_usd).toBe("0.17");
  });

  it("Fehler schreibt „Fehler: <Text>“ ohne Semikolon und ohne Zeilenumbruch", () => {
    const z = bucheErgebnis(zeile({}), { ok: false, fehler: "a; b\nc", datum: "2026-11-23", kosten: 0 });
    expect(z.umwandlung).toBe("Fehler: a, b c");
    expect(z.kosten_usd).toBe("0.00");
  });

  it("ändert die Eingabe nicht", () => {
    const vorher = zeile({});
    bucheErgebnis(vorher, { ok: true, datum: "2026-11-23", kosten: 1 });
    expect(vorher.umwandlung).toBe("offen");
  });
});

describe("ausgegeben", () => {
  it("summiert kosten_usd, leere Zellen zählen 0", () => {
    expect(ausgegeben([zeile({ kosten_usd: "0.13" }), zeile({ kosten_usd: "" }), zeile({ kosten_usd: "0.26" })])).toBeCloseTo(0.39);
  });

  it("leerer Katalog = 0", () => {
    expect(ausgegeben([])).toBe(0);
  });
});
