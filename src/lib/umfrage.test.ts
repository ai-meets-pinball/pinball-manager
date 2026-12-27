import { describe, expect, it } from "vitest";
import {
  bewertbareOptionen,
  effektiverStatus,
  ergebnisseFuerTeilnahme,
  einladenSperre,
  endeSpeichern,
  einstellungenSchema,
  erinnernSperre,
  fortschritt,
  fragenSperre,
  istBeantwortet,
  kopiereFragen,
  optionsSchluessel,
  optionenAlsText,
  optionenAusText,
  loeschSperre,
  pruefeSpeichern,
  relevant,
  SPERR,
  startProbleme,
  teilnahmeOffen,
  validiereAntwort,
  type AntwortWert,
  type Einstellungen,
  type Frage,
} from "@/lib/umfrage";

const frage = (id: string, position: number, einstellungen: Einstellungen, extra: Partial<Frage> = {}): Frage => ({
  id,
  position,
  abschnitt: null,
  titel: `Frage ${id}`,
  hinweis: null,
  ausklappTitel: null,
  ausklappText: null,
  mitNamen: false,
  einstellungen,
  ...extra,
});

const nutzung = frage("f1", 1, {
  typ: "mehrfach",
  optionen: ["Maschinen", "Fehler", "kaum"],
  max: 2,
  exklusiv: "kaum",
  exklusivFrage: "Was hält dich ab?",
  sonstiges: "Etwas anderes?",
});
const wie = frage("f2", 2, { typ: "einzel", optionen: [{ label: "oft" }, { label: "selten" }] });
const beitrag = frage("f3", 3, {
  typ: "einzel",
  optionen: [
    { label: "0 €", gruppe: "monatlich" },
    { label: "anderer Betrag", gruppe: "einmalig", mitFeld: true },
  ],
});
const skala = frage("f4", 4, { typ: "skala", von: 0, bis: 10, linksText: "nie", rechtsText: "sicher" });
const bewertung = frage("f5", 5, { typ: "bewertung", bezugFrageId: "f1" });
const text = frage("f6", 6, { typ: "freitext" });
const FRAGEN = [nutzung, wie, beitrag, skala, bewertung, text];

const map = (e: Record<string, AntwortWert>) => new Map(Object.entries(e));
const JETZT = new Date("2026-11-23T12:00:00Z");
const MORGEN = new Date("2026-11-24T12:00:00Z");
const GESTERN = new Date("2026-11-22T12:00:00Z");

describe("einstellungenSchema", () => {
  it("nimmt jede Frage-Art an und lehnt einen unbekannten Typ ab", () => {
    for (const f of FRAGEN) expect(einstellungenSchema.safeParse(f.einstellungen).success).toBe(true);
    expect(einstellungenSchema.safeParse({ typ: "matrix" }).success).toBe(false);
  });
});

describe("validiereAntwort", () => {
  it("nimmt gültige Antworten an", () => {
    expect(validiereAntwort(wie, { typ: "einzel", option: "oft" }, FRAGEN)).toBeNull();
    expect(validiereAntwort(beitrag, { typ: "einzel", option: "einmalig · anderer Betrag", text: "25" }, FRAGEN)).toBeNull();
    expect(validiereAntwort(nutzung, { typ: "mehrfach", optionen: ["kaum"], grund: "keine Zeit" }, FRAGEN)).toBeNull();
    expect(validiereAntwort(skala, { typ: "skala", zahl: 10 }, FRAGEN)).toBeNull();
    expect(validiereAntwort(bewertung, { typ: "bewertung", je: { Maschinen: { urteil: "gut" } } }, FRAGEN)).toBeNull();
  });

  it("lehnt einen Wert vom falschen Typ ab", () => {
    expect(validiereAntwort(wie, { typ: "skala", zahl: 3 }, FRAGEN)).not.toBeNull();
  });

  it("einzel: unbekannte Option", () => {
    expect(validiereAntwort(wie, { typ: "einzel", option: "nie" }, FRAGEN)).not.toBeNull();
  });

  it("einzel: Text an einer Option ohne Feld", () => {
    expect(validiereAntwort(beitrag, { typ: "einzel", option: "monatlich · 0 €", text: "5" }, FRAGEN)).not.toBeNull();
  });

  it("mehrfach: unbekannte Option", () => {
    expect(validiereAntwort(nutzung, { typ: "mehrfach", optionen: ["Club"] }, FRAGEN)).not.toBeNull();
  });

  it("mehrfach: mehr als max", () => {
    const f = frage("m", 1, { typ: "mehrfach", optionen: ["a", "b", "c"], max: 2 });
    expect(validiereAntwort(f, { typ: "mehrfach", optionen: ["a", "b", "c"] }, [f])).not.toBeNull();
  });

  it("mehrfach: exklusive Option zusammen mit anderen", () => {
    expect(validiereAntwort(nutzung, { typ: "mehrfach", optionen: ["kaum", "Fehler"] }, FRAGEN)).not.toBeNull();
  });

  it("mehrfach: Grund ohne die exklusive Option", () => {
    expect(validiereAntwort(nutzung, { typ: "mehrfach", optionen: ["Fehler"], grund: "x" }, FRAGEN)).not.toBeNull();
  });

  it("skala: außerhalb der Grenzen oder nicht ganzzahlig", () => {
    expect(validiereAntwort(skala, { typ: "skala", zahl: 11 }, FRAGEN)).not.toBeNull();
    expect(validiereAntwort(skala, { typ: "skala", zahl: -1 }, FRAGEN)).not.toBeNull();
    expect(validiereAntwort(skala, { typ: "skala", zahl: 2.5 }, FRAGEN)).not.toBeNull();
  });

  it("bewertung: Option, die die Bezugsfrage nicht hat oder die exklusiv ist", () => {
    expect(validiereAntwort(bewertung, { typ: "bewertung", je: { Club: { urteil: "gut" } } }, FRAGEN)).not.toBeNull();
    expect(validiereAntwort(bewertung, { typ: "bewertung", je: { kaum: { urteil: "gut" } } }, FRAGEN)).not.toBeNull();
  });

  it("Texte über 2000 Zeichen", () => {
    expect(validiereAntwort(text, { typ: "freitext", text: "x".repeat(2001) }, FRAGEN)).not.toBeNull();
    expect(validiereAntwort(text, { typ: "freitext", text: "x".repeat(2000) }, FRAGEN)).toBeNull();
  });
});

describe("relevant / bewertbareOptionen", () => {
  it("bewertung nur, wenn die Bezugsfrage eine nicht-exklusive Option gewählt hat", () => {
    expect(relevant(bewertung, map({}), FRAGEN)).toBe(false);
    expect(relevant(bewertung, map({ f1: { typ: "mehrfach", optionen: ["kaum"] } }), FRAGEN)).toBe(false);
    const a = map({ f1: { typ: "mehrfach", optionen: ["Maschinen", "Fehler"] } });
    expect(relevant(bewertung, a, FRAGEN)).toBe(true);
    expect(bewertbareOptionen(bewertung, a, FRAGEN)).toEqual(["Maschinen", "Fehler"]);
  });

  it("alle anderen Typen sind immer relevant", () => {
    for (const f of [nutzung, wie, beitrag, skala, text]) expect(relevant(f, map({}), FRAGEN)).toBe(true);
  });
});

describe("istBeantwortet / fortschritt", () => {
  it("eine Bewertung einer abgewählten Option zählt nicht", () => {
    const wert: AntwortWert = { typ: "bewertung", je: { Maschinen: { urteil: "gut" } } };
    const vorher = map({ f1: { typ: "mehrfach", optionen: ["Maschinen"] }, f5: wert });
    expect(istBeantwortet(bewertung, wert, vorher, FRAGEN)).toBe(true);
    const nachher = map({ f1: { typ: "mehrfach", optionen: ["Fehler"] }, f5: wert });
    expect(istBeantwortet(bewertung, wert, nachher, FRAGEN)).toBe(false);
  });

  it("leere Texte und leere Auswahl gelten als unbeantwortet", () => {
    expect(istBeantwortet(text, { typ: "freitext", text: "  " }, map({}), FRAGEN)).toBe(false);
    expect(istBeantwortet(nutzung, { typ: "mehrfach", optionen: [] }, map({}), FRAGEN)).toBe(false);
    expect(istBeantwortet(nutzung, { typ: "mehrfach", optionen: [], sonstiges: "Export" }, map({}), FRAGEN)).toBe(true);
  });

  it("fortschritt zählt nur relevante Fragen", () => {
    const a = map({ f2: { typ: "einzel", option: "oft" } });
    expect(fortschritt(FRAGEN, a)).toEqual({ beantwortet: 1, relevant: 5 });
    const b = map({ f1: { typ: "mehrfach", optionen: ["Fehler"] }, f2: { typ: "einzel", option: "oft" } });
    expect(fortschritt(FRAGEN, b)).toEqual({ beantwortet: 2, relevant: 6 });
  });
});

describe("Status", () => {
  it("effektiverStatus: laufend mit vergangenem Ende ist geschlossen", () => {
    expect(effektiverStatus({ status: "laufend", endetAm: GESTERN }, JETZT)).toBe("geschlossen");
    expect(effektiverStatus({ status: "laufend", endetAm: MORGEN }, JETZT)).toBe("laufend");
    expect(effektiverStatus({ status: "entwurf", endetAm: GESTERN }, JETZT)).toBe("entwurf");
    expect(effektiverStatus({ status: "geschlossen", endetAm: MORGEN }, JETZT)).toBe("geschlossen");
  });

  it("teilnahmeOffen: laufend für alle, Entwurf nur im Testlauf, geschlossen für niemanden", () => {
    expect(teilnahmeOffen("laufend", false)).toBe(true);
    expect(teilnahmeOffen("entwurf", true)).toBe(true);
    expect(teilnahmeOffen("entwurf", false)).toBe(false);
    expect(teilnahmeOffen("geschlossen", true)).toBe(false);
  });

  it("ergebnisseFuerTeilnahme: nur wer mitgemacht hat, nur nach dem Ende, nur mit Zusammenfassung", () => {
    const echt = { test: false, begonnen: true };
    expect(ergebnisseFuerTeilnahme("geschlossen", echt, true)).toBe(true);
    expect(ergebnisseFuerTeilnahme("geschlossen", echt, false)).toBe(false);
    expect(ergebnisseFuerTeilnahme("laufend", echt, true)).toBe(false);
    expect(ergebnisseFuerTeilnahme("entwurf", echt, true)).toBe(false);
    expect(ergebnisseFuerTeilnahme("geschlossen", { test: false, begonnen: false }, true)).toBe(false);
    expect(ergebnisseFuerTeilnahme("geschlossen", { test: true, begonnen: true }, true)).toBe(false);
  });
});

describe("Sperren", () => {
  it("fragenSperre: nur im Entwurf frei", () => {
    expect(fragenSperre("entwurf")).toBeNull();
    expect(fragenSperre("laufend")).toBe(SPERR.laeuft);
    expect(fragenSperre("geschlossen")).toBe("Die Umfrage ist beendet.");
  });

  it("loeschSperre: Bezugsfrage einer Bewertung", () => {
    expect(loeschSperre(nutzung, FRAGEN)).toBe("Frage 5 bewertet die Antworten dieser Frage — erst die Bewertung löschen.");
    expect(loeschSperre(wie, FRAGEN)).toBeNull();
  });

  it("startProbleme: keine Fragen, kein Ende, Ende vorbei", () => {
    expect(startProbleme({ endetAm: MORGEN }, [], JETZT)).toContain("Die Umfrage hat noch keine Fragen.");
    expect(startProbleme({ endetAm: null }, FRAGEN, JETZT)).toContain("Bitte ein Ende in der Zukunft setzen.");
    expect(startProbleme({ endetAm: GESTERN }, FRAGEN, JETZT)).toContain("Bitte ein Ende in der Zukunft setzen.");
    expect(startProbleme({ endetAm: MORGEN }, FRAGEN, JETZT)).toEqual([]);
  });

  it("startProbleme: Bewertung vor ihrer Bezugsfrage, ohne Bezug oder auf keine Mehrfachauswahl", () => {
    const grund = "Frage 1: die bewertete Frage muss eine Mehrfachauswahl davor sein.";
    const vorn = [{ ...bewertung, position: 1 }, { ...nutzung, position: 2 }];
    expect(startProbleme({ endetAm: MORGEN }, vorn, JETZT)).toContain(grund);
    const ohne = [{ ...bewertung, position: 1 }];
    expect(startProbleme({ endetAm: MORGEN }, ohne, JETZT)).toContain(grund);
    const aufEinzel = [{ ...wie, position: 1 }, frage("b", 2, { typ: "bewertung", bezugFrageId: "f2" })];
    expect(startProbleme({ endetAm: MORGEN }, aufEinzel, JETZT)).toContain(
      "Frage 2: die bewertete Frage muss eine Mehrfachauswahl davor sein.",
    );
  });

  it("einladenSperre", () => {
    expect(einladenSperre("geschlossen", [])).toBe("Die Umfrage ist beendet.");
    expect(einladenSperre("entwurf", ["A", "B"])).toBe("A");
    expect(einladenSperre("laufend", [])).toBeNull();
  });

  it("erinnernSperre", () => {
    expect(erinnernSperre("entwurf", 3)).not.toBeNull();
    expect(erinnernSperre("geschlossen", 3)).not.toBeNull();
    expect(erinnernSperre("laufend", 0)).toBe("Alle Eingeladenen sind fertig.");
    expect(erinnernSperre("laufend", 2)).toBeNull();
  });
});

describe("pruefeSpeichern", () => {
  const basis = { umfrageId: "u1", frageUmfrageId: "u1", frage: wie, fragen: FRAGEN, test: false, status: "laufend" as const };

  it("nimmt eine gültige Antwort an und gibt den geprüften Wert zurück", () => {
    expect(pruefeSpeichern({ ...basis, wert: { typ: "einzel", option: "oft" } })).toEqual({
      ok: true,
      wert: { typ: "einzel", option: "oft" },
    });
  });

  it("beendet oder Entwurf ohne Testlauf → beendet", () => {
    expect(pruefeSpeichern({ ...basis, status: "geschlossen", wert: { typ: "einzel", option: "oft" } })).toEqual({
      ok: false,
      grund: SPERR.beendet,
    });
    expect(pruefeSpeichern({ ...basis, status: "entwurf", wert: { typ: "einzel", option: "oft" } })).toEqual({
      ok: false,
      grund: SPERR.beendet,
    });
    expect(pruefeSpeichern({ ...basis, status: "entwurf", test: true, wert: { typ: "einzel", option: "oft" } }).ok).toBe(true);
  });

  it("Frage einer anderen Umfrage oder unbekannt → Unbekannte Frage.", () => {
    expect(pruefeSpeichern({ ...basis, frageUmfrageId: "u2", wert: { typ: "einzel", option: "oft" } })).toEqual({
      ok: false,
      grund: "Unbekannte Frage.",
    });
    expect(pruefeSpeichern({ ...basis, frage: undefined, frageUmfrageId: undefined, wert: {} })).toEqual({
      ok: false,
      grund: "Unbekannte Frage.",
    });
  });

  it("kaputter oder unpassender Wert → Grund", () => {
    expect(pruefeSpeichern({ ...basis, wert: { typ: "einzel" } }).ok).toBe(false);
    expect(pruefeSpeichern({ ...basis, wert: "x" }).ok).toBe(false);
    expect(pruefeSpeichern({ ...basis, wert: { typ: "einzel", option: "nie" } }).ok).toBe(false);
  });
});

describe("kopiereFragen", () => {
  it("vergibt neue ids und biegt die Bewertung auf die Kopie ihrer Bezugsfrage", () => {
    let n = 0;
    const kopie = kopiereFragen(FRAGEN, () => `neu${++n}`);
    expect(kopie.map((f) => f.id)).toEqual(["neu1", "neu2", "neu3", "neu4", "neu5", "neu6"]);
    expect(kopie.map((f) => f.position)).toEqual(FRAGEN.map((f) => f.position));
    expect(kopie[4].einstellungen).toEqual({ typ: "bewertung", bezugFrageId: "neu1" });
    expect(FRAGEN[4].einstellungen).toEqual({ typ: "bewertung", bezugFrageId: "f1" });
  });
});

describe("einzel: gleiche Beschriftung in zwei Gruppen", () => {
  const zwei = frage("g", 1, {
    typ: "einzel",
    optionen: [
      { label: "10 €", gruppe: "monatlich" },
      { label: "10 €", gruppe: "einmalig" },
    ],
  });

  it("unterscheidet die Optionen über Gruppe und Beschriftung", () => {
    expect(optionsSchluessel({ label: "10 €", gruppe: "einmalig" })).toBe("einmalig · 10 €");
    expect(optionsSchluessel({ label: "ja" })).toBe("ja");
    expect(validiereAntwort(zwei, { typ: "einzel", option: "einmalig · 10 €" }, [zwei])).toBeNull();
    expect(validiereAntwort(zwei, { typ: "einzel", option: "10 €" }, [zwei])).not.toBeNull();
  });

  it("lehnt doppelte Optionen in derselben Gruppe ab", () => {
    expect(
      einstellungenSchema.safeParse({ typ: "einzel", optionen: [{ label: "a" }, { label: "a" }] }).success,
    ).toBe(false);
  });
});

describe("optionenAusText / optionenAlsText (Editor)", () => {
  it("liest Gruppe, Beschriftung und [Feld], ignoriert Leerzeilen", () => {
    expect(optionenAusText("monatlich: 2 €\n\n  oder einmalig: anderer Betrag [Feld]  \nja")).toEqual([
      { label: "2 €", gruppe: "monatlich" },
      { label: "anderer Betrag", gruppe: "oder einmalig", mitFeld: true },
      { label: "ja" },
    ]);
  });

  it("schreibt zurück, was es liest", () => {
    const o = [{ label: "2 €", gruppe: "monatlich" }, { label: "anderer Betrag", gruppe: "einmalig", mitFeld: true }, { label: "ja" }];
    expect(optionenAusText(optionenAlsText(o))).toEqual(o);
  });
});

describe("einstellungenSchema: Plausibilität", () => {
  it("exklusive Option muss eine der Optionen sein", () => {
    expect(einstellungenSchema.safeParse({ typ: "mehrfach", optionen: ["a"], exklusiv: "b" }).success).toBe(false);
  });
  it("max höchstens so groß wie die Zahl der Optionen", () => {
    expect(einstellungenSchema.safeParse({ typ: "mehrfach", optionen: ["a", "b"], max: 3 }).success).toBe(false);
  });
  it("Skala: von kleiner als bis", () => {
    expect(einstellungenSchema.safeParse({ typ: "skala", von: 5, bis: 5, linksText: "", rechtsText: "" }).success).toBe(false);
  });
});

describe("endeSpeichern (Ende im Kopf-Formular)", () => {
  const lief = { status: "geschlossen" as const, gestartetAm: GESTERN, endetAm: MORGEN };

  it("gleiches Ende öffnet eine geschlossene Umfrage NICHT wieder", () => {
    expect(endeSpeichern(lief, new Date(MORGEN), JETZT)).toEqual({ ok: true, status: "geschlossen" });
  });

  it("neues Ende in der Zukunft öffnet wieder", () => {
    expect(endeSpeichern(lief, new Date("2026-12-24T23:59:59Z"), JETZT)).toEqual({ ok: true, status: "laufend" });
  });

  it("gestartete Umfrage braucht ein Ende", () => {
    expect(endeSpeichern(lief, null, JETZT)).toEqual({ ok: false, grund: "Eine gestartete Umfrage braucht ein Ende." });
  });

  it("Entwurf darf ohne Ende bleiben und bleibt Entwurf", () => {
    expect(endeSpeichern({ status: "entwurf", gestartetAm: null, endetAm: null }, null, JETZT)).toEqual({ ok: true, status: "entwurf" });
    expect(endeSpeichern({ status: "entwurf", gestartetAm: null, endetAm: null }, MORGEN, JETZT)).toEqual({ ok: true, status: "entwurf" });
  });
});
