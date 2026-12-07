import { describe, expect, it } from "vitest";
import { auswerten, feedbackSchluessel, fuerVeroeffentlichung, nachrichtGruppen, ohneNamen, type TeilnahmeZeile } from "@/lib/umfrage-auswertung";
import type { AntwortWert, Einstellungen, Frage } from "@/lib/umfrage";

const frage = (id: string, position: number, einstellungen: Einstellungen, mitNamen = false): Frage => ({
  id,
  position,
  abschnitt: null,
  titel: `Titel ${id}`,
  hinweis: null,
  ausklappTitel: null,
  ausklappText: null,
  mitNamen,
  einstellungen,
});

const nutzung = frage("f1", 1, { typ: "mehrfach", optionen: ["A", "B", "kaum"], exklusiv: "kaum", sonstiges: "Sonst?" });
const beitrag = frage(
  "f2",
  2,
  {
    typ: "einzel",
    optionen: [
      { label: "0 €", gruppe: "monatlich" },
      { label: "5 €", gruppe: "monatlich" },
      { label: "anderer Betrag", gruppe: "einmalig", mitFeld: true },
    ],
  },
  true,
);
const skala = frage("f3", 3, { typ: "skala", von: 0, bis: 10, linksText: "", rechtsText: "" });
const bewertung = frage("f4", 4, { typ: "bewertung", bezugFrageId: "f1" });
const genervt = frage("f5", 5, { typ: "freitext" });
const FRAGEN = [nutzung, beitrag, skala, bewertung, genervt];

const t = (id: string, name: string, extra: Partial<TeilnahmeZeile> = {}): TeilnahmeZeile => ({
  id,
  name,
  test: false,
  begonnenAm: null,
  fertigAm: null,
  erinnertAm: null,
  ...extra,
});

let n = 0;
const a = (teilnahmeId: string, frageId: string, wert: AntwortWert) => ({
  id: `a${++n}`,
  teilnahmeId,
  frageId,
  wert,
  feedback: {},
});

const TEILNAHMEN = [
  t("t1", "Sabine", { begonnenAm: new Date(), fertigAm: new Date() }),
  t("t2", "Jonas", { begonnenAm: new Date() }),
  t("t3", "Olaf"),
  t("tx", "Frank (Test)", { test: true, begonnenAm: new Date(), fertigAm: new Date() }),
];
const ANTWORTEN = [
  a("t1", "f1", { typ: "mehrfach", optionen: ["A", "B"], sonstiges: "Export" }),
  a("t1", "f2", { typ: "einzel", option: "monatlich · 5 €" }),
  a("t1", "f3", { typ: "skala", zahl: 8 }),
  a("t1", "f4", { typ: "bewertung", je: { A: { urteil: "gut", satz: "prima" }, B: { urteil: "schlecht" } } }),
  a("t1", "f5", { typ: "freitext", text: "Zeta nervt" }),
  // Jonas hat A bewertet und A danach in Frage 1 abgewählt.
  a("t2", "f1", { typ: "mehrfach", optionen: ["B"] }),
  a("t2", "f2", { typ: "einzel", option: "einmalig · anderer Betrag", text: "25" }),
  a("t2", "f3", { typ: "skala", zahl: 7 }),
  a("t2", "f4", { typ: "bewertung", je: { A: { urteil: "schlecht", satz: "weg" }, B: { urteil: "geht so" } } }),
  a("t2", "f5", { typ: "freitext", text: "Alpha nervt" }),
  a("t2", "f5", { typ: "freitext", text: "   " }),
  // Testlauf: darf nirgends auftauchen.
  a("tx", "f1", { typ: "mehrfach", optionen: ["A"], sonstiges: "TESTTEXT" }),
  a("tx", "f2", { typ: "einzel", option: "monatlich · 0 €" }),
  a("tx", "f3", { typ: "skala", zahl: 0 }),
  a("tx", "f5", { typ: "freitext", text: "TESTTEXT" }),
];

const r = auswerten(FRAGEN, TEILNAHMEN, ANTWORTEN);
const ergebnis = (id: string) => r.fragen.find((f) => f.frageId === id)!;

describe("auswerten", () => {
  it("Testläufe fehlen überall", () => {
    expect(JSON.stringify(r)).not.toContain("TESTTEXT");
    expect(JSON.stringify(r)).not.toContain("Frank (Test)");
    const e = ergebnis("f2");
    if (e.typ !== "einzel") throw new Error();
    expect(e.je.find((o) => o.option === "0 €")!.anzahl).toBe(0);
    expect(e.antworten).toBe(2);
  });

  it("einzel zählt je Option, behält Gruppen, nennt Namen nur bei mitNamen", () => {
    const e = ergebnis("f2");
    if (e.typ !== "einzel") throw new Error();
    expect(e.je).toEqual([
      { option: "0 €", gruppe: "monatlich", anzahl: 0 },
      { option: "5 €", gruppe: "monatlich", anzahl: 1 },
      { option: "anderer Betrag", gruppe: "einmalig", anzahl: 1 },
    ]);
    expect(e.namen).toEqual({ "monatlich · 5 €": ["Sabine"], "einmalig · anderer Betrag": ["Jonas"] });
    const ohne = auswerten([{ ...beitrag, mitNamen: false }], TEILNAHMEN, ANTWORTEN).fragen[0];
    if (ohne.typ !== "einzel") throw new Error();
    expect(ohne.namen).toBeUndefined();
  });

  it("mehrfach zählt je Option", () => {
    const e = ergebnis("f1");
    if (e.typ !== "mehrfach") throw new Error();
    expect(e.antworten).toBe(2);
    expect(e.je).toEqual([
      { option: "A", anzahl: 1 },
      { option: "B", anzahl: 2 },
      { option: "kaum", anzahl: 0 },
    ]);
  });

  it("skala: Schnitt auf eine Stelle, Verteilung über den ganzen Bereich, ohne Antworten null", () => {
    const e = ergebnis("f3");
    if (e.typ !== "skala") throw new Error();
    expect(e.schnitt).toBe(7.5);
    expect(e.verteilung).toHaveLength(11);
    expect(e.verteilung[7]).toBe(1);
    expect(e.verteilung[8]).toBe(1);
    const leer = auswerten([skala], TEILNAHMEN, []).fragen[0];
    if (leer.typ !== "skala") throw new Error();
    expect(leer.schnitt).toBeNull();
  });

  it("bewertung zählt nur, was die Person gerade gewählt hat", () => {
    const e = ergebnis("f4");
    if (e.typ !== "bewertung") throw new Error();
    expect(e.je).toEqual([
      { option: "A", gut: 1, gehtSo: 0, schlecht: 0 },
      { option: "B", gut: 0, gehtSo: 1, schlecht: 1 },
    ]);
    expect(r.freitexte.map((f) => f.text)).not.toContain("weg");
  });

  it("Freitexte: ohne Namen außer bei mitNamen, alle Quellen, keine leeren, sortiert nach Frage und Text", () => {
    expect(r.freitexte.map((f) => [f.frageId, f.art, f.text, f.von])).toEqual([
      ["f1", "sonstiges", "Export", null],
      ["f2", "betrag", "25", "Jonas"],
      ["f4", "satz", "prima", null],
      ["f5", "freitext", "Alpha nervt", null],
      ["f5", "freitext", "Zeta nervt", null],
    ]);
    expect(r.freitexte.find((f) => f.art === "satz")!.option).toBe("A");
    expect(r.freitexte.find((f) => f.art === "betrag")!.option).toBe("anderer Betrag");
  });

  it("Teilnahme: Status je Person und Antworten der mitNamen-Fragen", () => {
    expect(r.teilnahme).toEqual([
      { name: "Jonas", status: "angefangen", mitNamen: { f2: "einmalig anderer Betrag: 25" } },
      { name: "Olaf", status: "offen", mitNamen: {} },
      { name: "Sabine", status: "fertig", mitNamen: { f2: "monatlich 5 €" } },
    ]);
  });
});

describe("einzel mit gleicher Beschriftung in zwei Gruppen", () => {
  it("zählt die Gruppen getrennt", () => {
    const g = frage("g", 1, {
      typ: "einzel",
      optionen: [
        { label: "10 €", gruppe: "monatlich" },
        { label: "10 €", gruppe: "einmalig" },
      ],
    }, true);
    const e = auswerten([g], [t("t1", "Sabine")], [a("t1", "g", { typ: "einzel", option: "einmalig · 10 €" })]);
    const f = e.fragen[0];
    if (f.typ !== "einzel") throw new Error();
    expect(f.je.map((o) => o.anzahl)).toEqual([0, 1]);
    expect(f.namen).toEqual({ "einmalig · 10 €": ["Sabine"] });
    expect(e.teilnahme[0].mitNamen).toEqual({ g: "einmalig 10 €" });
  });
});

describe("→ Feedback je Text, nicht je Antwort", () => {
  it("nur der übernommene Satz trägt die Feedback-id, der andere Satz derselben Antwort nicht", () => {
    const zeilen = [
      a("t1", "f1", { typ: "mehrfach", optionen: ["A", "B"] }),
      {
        ...a("t1", "f4", { typ: "bewertung", je: { A: { urteil: "gut", satz: "eins" }, B: { urteil: "gut", satz: "zwei" } } }),
        feedback: { [feedbackSchluessel("satz", "A")]: "fb1" },
      },
    ];
    const e = auswerten(FRAGEN, [t("t1", "Sabine")], zeilen);
    expect(e.freitexte.map((f) => [f.text, f.feedbackId])).toEqual([
      ["eins", "fb1"],
      ["zwei", null],
    ]);
  });

  it("Schlüssel aus Art und Option", () => {
    expect(feedbackSchluessel("satz", "A")).toBe("satz:A");
    expect(feedbackSchluessel("freitext")).toBe("freitext:");
  });
});

describe("ohneNamen — was die Präsentation zeigen darf", () => {
  const anonym = ohneNamen(r);

  it("enthält keinen Namen und keinen Freitext", () => {
    const json = JSON.stringify(anonym);
    for (const name of ["Sabine", "Jonas", "Olaf"]) expect(json).not.toContain(name);
    for (const text of ["Zeta nervt", "Alpha nervt", "Export", "prima", "25"]) expect(json).not.toContain(text);
  });

  it("behält die Zählungen und nennt die Teilnahme als Zahlen", () => {
    const e = anonym.fragen.find((f) => f.frageId === "f2")!;
    if (e.typ !== "einzel") throw new Error();
    expect(e.je.map((o) => o.anzahl)).toEqual([0, 1, 1]);
    expect(anonym.teilnahme).toEqual({ eingeladen: 3, begonnen: 2, fertig: 1 });
  });
});

describe("fuerVeroeffentlichung — was öffentlich stehen darf", () => {
  const anonym = ohneNamen(r);
  const fragenMitNamen = anonym.fragen.map((e) => ({ id: e.frageId, mitNamen: e.frageId === "f2" }));
  const oeffentlich = fuerVeroeffentlichung(anonym, fragenMitNamen);

  it("eine Frage „mit Namen“ verliert ihre Aufschlüsselung, die Zahl der Antworten bleibt", () => {
    const e = oeffentlich.fragen.find((f) => f.frageId === "f2")!;
    expect(e).toEqual({ typ: "verdeckt", frageId: "f2", antworten: 2 });
  });

  it("alle anderen Fragen und die Teilnahme bleiben unverändert", () => {
    expect(oeffentlich.fragen.filter((f) => f.frageId !== "f2")).toEqual(anonym.fragen.filter((f) => f.frageId !== "f2"));
    expect(oeffentlich.teilnahme).toEqual(anonym.teilnahme);
  });

  it("ohne Fragen „mit Namen“ ändert sich nichts", () => {
    expect(fuerVeroeffentlichung(anonym, fragenMitNamen.map((f) => ({ ...f, mitNamen: false })))).toEqual(anonym);
  });
});

describe("nachrichtGruppen", () => {
  const stammtisch = frage("f9", 9, { typ: "einzel", optionen: [{ label: "ja, gerne" }, { label: "nein danke" }] }, true);
  const teilnahmen = [
    t("t1", "Sabine", { begonnenAm: new Date(), fertigAm: new Date() }),
    t("t2", "Jonas", { begonnenAm: new Date() }),
    t("t3", "Olaf"),
    t("t4", "Uwe", { begonnenAm: new Date(), fertigAm: new Date() }),
    t("tx", "Frank (Test)", { test: true, begonnenAm: new Date() }),
  ];
  const antworten = [
    a("t1", "f9", { typ: "einzel", option: "ja, gerne" }),
    a("t4", "f9", { typ: "einzel", option: "nein danke" }),
    a("tx", "f9", { typ: "einzel", option: "ja, gerne" }),
  ];

  it("teilt die Teilnehmenden in Treffer und alle anderen — ohne Testlauf und ohne Nie-Begonnene", () => {
    const g = nachrichtGruppen(stammtisch, teilnahmen, antworten, "ja, gerne");
    expect(g.treffer.map((x) => x.id)).toEqual(["t1"]);
    // Jonas hat angefangen, die Frage aber nicht beantwortet — er gehört zu „alle anderen".
    expect(g.andere.map((x) => x.id)).toEqual(["t2", "t4"]);
  });

  it("verweigert Fragen ohne Namen — sonst ließe sich eine anonyme Antwort zuordnen", () => {
    expect(() => nachrichtGruppen({ ...stammtisch, mitNamen: false }, teilnahmen, antworten, "ja, gerne")).toThrow();
  });
});
