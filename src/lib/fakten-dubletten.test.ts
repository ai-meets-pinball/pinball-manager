import { describe, expect, it } from "vitest";
import { ohneDubletten } from "@/lib/fakten-dubletten";
import { FACT_COLUMNS } from "@/lib/validators";

/*
  Anlass: Sonnet las das LOTR-Handbuch in zwei Paketen und lieferte Spulen,
  Lampen und Schalter zweimal — dieselbe Zeile, nur anders geschrieben
  („TROUGH UP-KICKER" / „Trough Up-Kicker", „01" / „1"). Gleiche Nummer allein
  reicht aber nicht: zwei Einstellungsgruppen haben beide eine „01".
*/
const SPULEN = FACT_COLUMNS.coils; // Sol/No, Funktion, Typ, Drive Q, Wire, Board

describe("ohneDubletten", () => {
  it("führt dieselbe Spule in anderer Schreibweise zusammen", () => {
    const rows = [
      ["#1", "TROUGH UP-KICKER", "26-1200 / 090-5044-00T", "Q1", "BRN-BLK", "I/O Power Driver"],
      ["#2", "AUTO LAUNCH", "24-9400", "Q2", "BRN-RED", "I/O Power Driver"],
      ["#1", "Trough Up-Kicker", "26-1200 (090-5044-00T)", "Q1", "BRN-BLK", "I/O Power Driver"],
    ];
    expect(ohneDubletten("coils", SPULEN, rows)).toEqual([rows[0], rows[1]]);
  });

  it("»01« und »1« sind dieselbe Nummer", () => {
    const rows = [
      ["1", "Replay Type", ""],
      ["01", "REPLAY TYPE", "AUTO"],
    ];
    expect(ohneDubletten("rules", FACT_COLUMNS.rules, rows)).toEqual([["1", "Replay Type", "AUTO"]]);
  });

  it("gleiche Nummer, andere Bezeichnung bleibt getrennt (zwei Einstellungsgruppen)", () => {
    const rows = [
      ["01", "REPLAY TYPE", "AUTO"],
      ["01", "NUM. RING COMBOS-LEVEL", "10"],
    ];
    expect(ohneDubletten("rules", FACT_COLUMNS.rules, rows)).toEqual(rows);
  });

  it("verschiedene Nummern verschmelzen nie, auch nicht 1 und 11", () => {
    const rows = [
      ["1", "1", "1", "Start"],
      ["11", "1", "1", "Start"],
    ];
    expect(ohneDubletten("lamps", FACT_COLUMNS.lamps, rows)).toEqual(rows);
  });

  it("Sicherungen: Platine UND Sicherung bilden den Schlüssel", () => {
    const rows = [
      ["I/O Power Driver Board", "F8", "5A", "12v DC Logic Power"],
      ["I/O Power Driver Board", "F9", "5A", "12v DC Logic Power"],
      ["I / O POWER DRIVER BOARD", "F8", "5A", "12v DC Logic Power"],
    ];
    expect(ohneDubletten("fuses", FACT_COLUMNS.fuses, rows)).toEqual([rows[0], rows[1]]);
  });

  it("die ausführlichere Bezeichnung gewinnt, leere Zellen füllt die Dublette", () => {
    const rows = [
      ["7", "", "", "#555 Bulb"],
      ["7", "1", "7", "#555 Bulb Frodo Arrow"],
    ];
    expect(ohneDubletten("lamps", FACT_COLUMNS.lamps, rows)).toEqual([["7", "1", "7", "#555 Bulb Frodo Arrow"]]);
  });

  it("widersprechen sich andere Zellen, bleibt die erste Fassung", () => {
    const rows = [
      ["#2", "Auto Launch", "24-9400", "Q2", "", ""],
      ["#2", "AUTO LAUNCH", "24-940", "Q2", "BRN-RED", ""],
    ];
    expect(ohneDubletten("coils", SPULEN, rows)).toEqual([["#2", "Auto Launch", "24-9400", "Q2", "BRN-RED", ""]]);
  });

  it("fremde Spalten: nur wortgleiche Zeilen fallen weg", () => {
    const spalten = ["Nr", "Name"];
    const rows = [
      ["1", "Flipper"],
      ["1", "FLIPPER"],
      ["1", "Flipper"],
    ];
    expect(ohneDubletten("coils", spalten, rows)).toEqual([rows[0], rows[1]]);
  });

  it("leere Tabelle bleibt leer", () => {
    expect(ohneDubletten("parts", FACT_COLUMNS.parts, [])).toEqual([]);
  });

  it("derselbe Gummi an zwei Einbauorten bleibt zweimal", () => {
    const rows = [
      ["Rubber Bumper (Grommet)", "545-5105-00", "1", "30° Eject (Saucer) Assembly"],
      ["Rubber Bumper (Grommet)", "545-5105-00", "1", "Ball Deflector Assembly (UK Only)"],
    ];
    expect(ohneDubletten("rubbers", FACT_COLUMNS.rubbers, rows)).toEqual(rows);
  });
});
