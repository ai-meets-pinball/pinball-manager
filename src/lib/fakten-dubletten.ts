import type { FactType } from "@/lib/validators";

/*
  Dubletten in einer Faktentabelle erkennen — rein, ohne DB.

  Ein großes Handbuch geht in mehreren Paketen ans Modell, und jedes Paket
  liefert die Tabellen, die es sieht. Steht die Spulentabelle in zwei Paketen,
  kommt sie zweimal zurück, nur anders geschrieben („TROUGH UP-KICKER" /
  „Trough Up-Kicker", „01" / „1"). Identische Zeilen wegzuwerfen reicht dafür
  nicht; die Nummer allein auch nicht — zwei Einstellungsgruppen haben beide
  eine „01".

  Regel: zwei Zeilen sind dieselbe, wenn ihre Schlüsselspalten UND ihre
  Bezeichnung dieselben Wörter tragen, wobei eine Fassung auch eine Teilmenge
  der anderen sein darf („#555 Bulb" ⊂ „#555 Bulb Frodo Arrow"). Groß/klein,
  Satzzeichen und führende Nullen zählen nicht. Die Dublette verschmilzt mit
  der ersten Fassung: leere Zellen werden gefüllt, eine ausführlichere
  Fassung derselben Wörter gewinnt, bei Widerspruch bleibt die erste.
*/

/** Je Tabelle: welche Spalten die Zeile ausmachen (Namen aus FACT_COLUMNS). */
const MERKMALE: Record<FactType, { schluessel: string[]; name: string }> = {
  coils: { schluessel: ["Sol/No"], name: "Funktion" },
  switches: { schluessel: ["Sw/No"], name: "Funktion" },
  lamps: { schluessel: ["Lamp/No"], name: "Funktion" },
  fuses: { schluessel: ["Board", "Fuse"], name: "Schützt" },
  parts: { schluessel: ["Part No"], name: "Beschreibung" },
  rules: { schluessel: ["Adj/No"], name: "Beschreibung" },
  screws: { schluessel: ["Schraube", "Größe/Gewinde"], name: "Einbauort" },
  rubbers: { schluessel: ["Gummi", "Größe"], name: "Einbauort" },
  electronics: { schluessel: ["Bauteil", "Wert/Typ"], name: "Position" },
};

/** Die Wörter einer Zelle: klein, ohne Satzzeichen, Zahlen ohne führende Nullen. */
function woerter(zelle: string): Set<string> {
  const teile = zelle.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(teile.map((w) => (/^\d+$/.test(w) ? String(Number(w)) : w)));
}

function teilmenge(a: Set<string>, b: Set<string>): boolean {
  for (const w of a) if (!b.has(w)) return false;
  return true;
}

/** Dieselben Wörter — oder die eine Fassung steckt ganz in der anderen. */
function vertraeglich(a: string, b: string): boolean {
  const wa = woerter(a);
  const wb = woerter(b);
  return teilmenge(wa, wb) || teilmenge(wb, wa);
}

/** Zelle aus der Dublette übernehmen? Nur wenn sie leer war oder die neue
    Fassung dieselben Wörter UND mehr trägt. */
function bessereZelle(alt: string, neu: string): string {
  if (alt.trim() === "") return neu;
  const wa = woerter(alt);
  const wn = woerter(neu);
  return wn.size > wa.size && teilmenge(wa, wn) ? neu : alt;
}

export function ohneDubletten(
  typ: FactType,
  columns: string[],
  rows: string[][],
): string[][] {
  const { schluessel, name } = MERKMALE[typ];
  const idx = [...schluessel, name].map((s) => columns.indexOf(s));

  // Fremde Spalten: wir wissen nicht, was die Zeile ausmacht → nur wortgleiche
  // Zeilen weg (das bisherige Verhalten).
  if (idx.some((i) => i < 0)) {
    const gesehen = new Set<string>();
    return rows.filter((r) => {
      const key = JSON.stringify(r);
      if (gesehen.has(key)) return false;
      gesehen.add(key);
      return true;
    });
  }

  const ergebnis: string[][] = [];
  for (const row of rows) {
    const treffer = ergebnis.find((vorhanden) =>
      idx.every((i) => vertraeglich(vorhanden[i] ?? "", row[i] ?? "")),
    );
    if (!treffer) {
      ergebnis.push([...row]);
      continue;
    }
    for (let i = 0; i < Math.max(treffer.length, row.length); i++) {
      treffer[i] = bessereZelle(treffer[i] ?? "", row[i] ?? "");
    }
  }
  return ergebnis;
}
