import { bewertbareOptionen, optionsSchluessel, type AntwortWert, type Frage } from "@/lib/umfrage";

/*
  Auswertung einer Umfrage — rein. Die DB verknüpft Antworten mit der Teilnahme
  (sonst wäre Ändern unmöglich); ANONYM ist deshalb, was diese Funktion
  herausgibt: Namen erscheinen nur an Fragen mit `mitNamen` und in der
  Teilnahme-Liste. Freitexte stehen nach Frage und Text sortiert, nicht nach
  Teilnahme — sonst ließe sich die Person aus der Reihenfolge ablesen.
  Testläufe zählen nirgends.
*/

export type TeilnahmeZeile = {
  id: string;
  name: string;
  test: boolean;
  begonnenAm: Date | null;
  fertigAm: Date | null;
  erinnertAm: Date | null;
};

export type FreitextEintrag = {
  antwortId: string;
  frageId: string;
  frageTitel: string;
  art: "freitext" | "sonstiges" | "grund" | "satz" | "betrag";
  option?: string;
  text: string;
  von: string | null;
  feedbackId: string | null;
};

export type FrageErgebnis =
  | { typ: "einzel"; frageId: string; antworten: number; je: { option: string; gruppe?: string; anzahl: number }[]; namen?: Record<string, string[]> }
  | { typ: "mehrfach"; frageId: string; antworten: number; je: { option: string; anzahl: number }[] }
  | { typ: "skala"; frageId: string; antworten: number; schnitt: number | null; verteilung: number[] }
  | { typ: "bewertung"; frageId: string; je: { option: string; gut: number; gehtSo: number; schlecht: number }[] }
  | { typ: "freitext"; frageId: string; antworten: number };

/** `feedback`: je übernommenem Text (Schlüssel aus feedbackSchluessel) die
    id des angelegten Feedback-Eintrags — eine Antwort kann mehrere Texte tragen
    (Sätze einer Bewertung, „Etwas anderes?" und Grund einer Mehrfachauswahl). */
export type AntwortZeile = { id: string; teilnahmeId: string; frageId: string; wert: AntwortWert; feedback: Record<string, string> };

export function feedbackSchluessel(art: FreitextEintrag["art"], option?: string): string {
  return `${art}:${option ?? ""}`;
}

export type Auswertung = {
  fragen: FrageErgebnis[];
  freitexte: FreitextEintrag[];
  teilnahme: { name: string; status: "offen" | "angefangen" | "fertig"; mitNamen: Record<string, string> }[];
};

const voll = (s: string | undefined): s is string => (s ?? "").trim().length > 0;

/** Kurzform einer Antwort für die Teilnahme-Liste (nur mitNamen-Fragen). */
function alsText(frage: Frage, wert: AntwortWert): string {
  switch (wert.typ) {
    case "einzel": {
      const opt = frage.einstellungen.typ === "einzel" ? frage.einstellungen.optionen.find((o) => optionsSchluessel(o) === wert.option) : undefined;
      const basis = opt ? (opt.gruppe ? `${opt.gruppe} ${opt.label}` : opt.label) : wert.option;
      return voll(wert.text) ? `${basis}: ${wert.text.trim()}` : basis;
    }
    case "mehrfach":
      return [...wert.optionen, ...(voll(wert.sonstiges) ? [wert.sonstiges.trim()] : [])].join(", ");
    case "skala":
      return String(wert.zahl);
    case "bewertung":
      return Object.entries(wert.je)
        .filter(([, b]) => b.urteil)
        .map(([o, b]) => `${o}: ${b.urteil}`)
        .join(", ");
    case "freitext":
      return wert.text.trim();
  }
}

export function auswerten(fragen: Frage[], teilnahmen: TeilnahmeZeile[], antworten: AntwortZeile[]): Auswertung {
  const echte = teilnahmen.filter((t) => !t.test);
  const name = new Map(echte.map((t) => [t.id, t.name]));
  const gueltig = antworten.filter((a) => name.has(a.teilnahmeId));

  // Je Teilnahme ihre Antworten — die Bewertung braucht die aktuelle Wahl der Bezugsfrage.
  const jeTeilnahme = new Map<string, Map<string, AntwortWert>>();
  for (const a of gueltig) {
    if (!jeTeilnahme.has(a.teilnahmeId)) jeTeilnahme.set(a.teilnahmeId, new Map());
    jeTeilnahme.get(a.teilnahmeId)!.set(a.frageId, a.wert);
  }

  const freitexte: { position: number; eintrag: FreitextEintrag }[] = [];
  const ergebnisse: FrageErgebnis[] = fragen.map((frage) => {
    const zuFrage = gueltig.filter((a) => a.frageId === frage.id && a.wert.typ === frage.einstellungen.typ);
    const text = (a: AntwortZeile, art: FreitextEintrag["art"], t: string | undefined, option?: string) => {
      if (!voll(t)) return;
      freitexte.push({ position: frage.position, eintrag: {
        antwortId: a.id,
        frageId: frage.id,
        frageTitel: frage.titel,
        art,
        ...(option ? { option } : {}),
        text: t.trim(),
        von: frage.mitNamen ? name.get(a.teilnahmeId)! : null,
        feedbackId: a.feedback[feedbackSchluessel(art, option)] ?? null,
      } });
    };
    const e = frage.einstellungen;
    switch (e.typ) {
      case "einzel": {
        const namen: Record<string, string[]> = {};
        for (const a of zuFrage) {
          if (a.wert.typ !== "einzel") continue;
          const gewaehlt = a.wert.option;
          (namen[gewaehlt] ??= []).push(name.get(a.teilnahmeId)!);
          const opt = e.optionen.find((o) => optionsSchluessel(o) === gewaehlt);
          text(a, "betrag", a.wert.text, opt?.label ?? gewaehlt);
        }
        return {
          typ: "einzel",
          frageId: frage.id,
          antworten: zuFrage.length,
          je: e.optionen.map((o) => ({
            option: o.label,
            ...(o.gruppe ? { gruppe: o.gruppe } : {}),
            anzahl: namen[optionsSchluessel(o)]?.length ?? 0,
          })),
          ...(frage.mitNamen ? { namen } : {}),
        };
      }
      case "mehrfach": {
        let antwortend = 0;
        const anzahl = new Map<string, number>();
        for (const a of zuFrage) {
          if (a.wert.typ !== "mehrfach") continue;
          if (a.wert.optionen.length > 0 || voll(a.wert.sonstiges)) antwortend++;
          for (const o of a.wert.optionen) anzahl.set(o, (anzahl.get(o) ?? 0) + 1);
          text(a, "sonstiges", a.wert.sonstiges);
          text(a, "grund", a.wert.grund);
        }
        return {
          typ: "mehrfach",
          frageId: frage.id,
          antworten: antwortend,
          je: e.optionen.map((o) => ({ option: o, anzahl: anzahl.get(o) ?? 0 })),
        };
      }
      case "skala": {
        const zahlen = zuFrage.flatMap((a) => (a.wert.typ === "skala" ? [a.wert.zahl] : []));
        const verteilung = Array.from({ length: e.bis - e.von + 1 }, (_, i) => zahlen.filter((z) => z === e.von + i).length);
        const schnitt = zahlen.length ? Math.round((zahlen.reduce((s, z) => s + z, 0) / zahlen.length) * 10) / 10 : null;
        return { typ: "skala", frageId: frage.id, antworten: zahlen.length, schnitt, verteilung };
      }
      case "bewertung": {
        const zaehler = new Map<string, { gut: number; gehtSo: number; schlecht: number }>();
        const reihenfolge: string[] = [];
        const bezug = fragen.find((f) => f.id === e.bezugFrageId);
        if (bezug?.einstellungen.typ === "mehrfach") {
          const { optionen, exklusiv } = bezug.einstellungen;
          for (const o of optionen) if (o !== exklusiv) reihenfolge.push(o);
        }
        for (const a of zuFrage) {
          if (a.wert.typ !== "bewertung") continue;
          // Nur was die Person JETZT in der Bezugsfrage gewählt hat.
          const jetzt = bewertbareOptionen(frage, jeTeilnahme.get(a.teilnahmeId)!, fragen);
          for (const o of jetzt) {
            const b = a.wert.je[o];
            if (!b) continue;
            if (b.urteil) {
              const z = zaehler.get(o) ?? { gut: 0, gehtSo: 0, schlecht: 0 };
              if (b.urteil === "gut") z.gut++;
              else if (b.urteil === "geht so") z.gehtSo++;
              else z.schlecht++;
              zaehler.set(o, z);
            }
            text(a, "satz", b.satz, o);
          }
        }
        return {
          typ: "bewertung",
          frageId: frage.id,
          je: reihenfolge.map((o) => ({ option: o, ...(zaehler.get(o) ?? { gut: 0, gehtSo: 0, schlecht: 0 }) })),
        };
      }
      case "freitext": {
        let antwortend = 0;
        for (const a of zuFrage) {
          if (a.wert.typ !== "freitext") continue;
          if (voll(a.wert.text)) antwortend++;
          text(a, "freitext", a.wert.text);
        }
        return { typ: "freitext", frageId: frage.id, antworten: antwortend };
      }
    }
  });

  freitexte.sort((x, y) => x.position - y.position || x.eintrag.text.localeCompare(y.eintrag.text, "de"));

  const teilnahme = echte
    .map((t) => {
      const eigene = jeTeilnahme.get(t.id);
      const mitNamen: Record<string, string> = {};
      for (const f of fragen) {
        const w = eigene?.get(f.id);
        if (f.mitNamen && w && w.typ === f.einstellungen.typ) {
          const s = alsText(f, w);
          if (s) mitNamen[f.id] = s;
        }
      }
      const status: "offen" | "angefangen" | "fertig" = t.fertigAm ? "fertig" : eigene?.size ? "angefangen" : "offen";
      return { name: t.name, status, mitNamen };
    })
    .sort((x, y) => x.name.localeCompare(y.name, "de"));

  return {
    fragen: ergebnisse,
    freitexte: freitexte.map((f) => f.eintrag),
    teilnahme,
  };
}

export type AnonymeAuswertung = {
  fragen: FrageErgebnis[];
  teilnahme: { eingeladen: number; begonnen: number; fertig: number };
};

/** Was Präsentation und öffentliche Seite (/ergebnisse) zeigen dürfen: nur
    Zählungen. Namen (auch an Fragen „mit Namen") und Freitexte fallen weg —
    die Datenschutzerklärung erlaubt, zusammengefasste Ergebnisse ohne Namen
    und Zitate zu veröffentlichen; einzelne Antworten sieht nur der Betreiber. */
export function ohneNamen(a: Auswertung): AnonymeAuswertung {
  return {
    fragen: a.fragen.map((e) => {
      if (e.typ !== "einzel") return e;
      return { typ: e.typ, frageId: e.frageId, antworten: e.antworten, je: e.je };
    }),
    teilnahme: {
      eingeladen: a.teilnahme.length,
      begonnen: a.teilnahme.filter((t) => t.status !== "offen").length,
      fertig: a.teilnahme.filter((t) => t.status === "fertig").length,
    },
  };
}

export type OeffentlicheAuswertung = {
  fragen: (FrageErgebnis | { typ: "verdeckt"; frageId: string; antworten: number | null })[];
  teilnahme: AnonymeAuswertung["teilnahme"];
};

/** Was die ÖFFENTLICHE Seite (/ergebnisse) zeigen darf: wie ohneNamen, aber
    Fragen „mit Namen" ohne Aufschlüsselung je Antwort. Wer dort geantwortet
    hat, tat es im Wissen, dass der Betreiber den Namen sieht (Beitrag,
    Interesse) — in einer kleinen Runde verrät eine Einer-Zählung die Person.
    Es bleibt die Zahl der Antworten; die Aussage dazu steht in der
    Zusammenfassung. */
export function fuerVeroeffentlichung(a: AnonymeAuswertung, fragen: Pick<Frage, "id" | "mitNamen">[]): OeffentlicheAuswertung {
  const mitNamen = new Set(fragen.filter((f) => f.mitNamen).map((f) => f.id));
  return {
    fragen: a.fragen.map((e) =>
      mitNamen.has(e.frageId) ? { typ: "verdeckt", frageId: e.frageId, antworten: "antworten" in e ? e.antworten : null } : e,
    ),
    teilnahme: a.teilnahme,
  };
}

/** Empfänger einer Nachricht an Teilnehmende: wer in einer Einzelauswahl-Frage
    „mit Namen" die Option gewählt hat (`treffer`), und alle anderen, die
    angefangen haben (`andere`). Testläufe und Nie-Begonnene fehlen. Nur Fragen
    mit Namen — eine anonyme Antwort darf niemanden in eine Gruppe sortieren. */
export function nachrichtGruppen<T extends Pick<TeilnahmeZeile, "id" | "test" | "begonnenAm">>(
  frage: Frage,
  teilnahmen: T[],
  antworten: Pick<AntwortZeile, "teilnahmeId" | "frageId" | "wert">[],
  optionSchluessel: string,
): { treffer: T[]; andere: T[] } {
  if (!frage.mitNamen || frage.einstellungen.typ !== "einzel") {
    throw new Error("Gruppen nur nach einer Einzelauswahl-Frage „mit Namen“.");
  }
  const gewaehlt = new Set(
    antworten
      .filter((a) => a.frageId === frage.id && a.wert.typ === "einzel" && a.wert.option === optionSchluessel)
      .map((a) => a.teilnahmeId),
  );
  const dabei = teilnahmen.filter((t) => !t.test && t.begonnenAm);
  return { treffer: dabei.filter((t) => gewaehlt.has(t.id)), andere: dabei.filter((t) => !gewaehlt.has(t.id)) };
}
