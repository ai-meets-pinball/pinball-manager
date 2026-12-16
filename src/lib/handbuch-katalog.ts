/*
  Franks Handbuch-Katalog (input/manuals/_katalog.csv) — rein, ohne Datei-
  zugriff und ohne DB. Der Katalog ist die Quelle der Auswahl auf der Seite
  „Handbuch-Lauf" und zugleich ihr Fortschritt: nach jedem Handbuch wird die
  eine Zeile fortgeschrieben (Plan: docs/superpowers/specs/2026-11-22-handbuch-lauf-admin-design.md).

  Format: `;`-getrennt, ohne Anführungszeichen, Zeilenende wie vorgefunden
  (Python schreibt \r\n). Unbekannte Spalten gehen unverändert durch — der
  Katalog gehört Frank, die Seite fasst nur Umwandlung, Datum und Kosten an.
*/

export type KatalogZeile = Record<string, string>;

export type Katalog = {
  spalten: string[];
  zeilen: KatalogZeile[];
  zeilenende: "\n" | "\r\n";
};

const PFLICHT = [
  "ziel",
  "model_id",
  "charge",
  "umwandlung",
  "datum_umwandlung",
  "kosten_schaetzung",
  "kosten_usd",
];

export function parseKatalog(text: string): Katalog {
  if (text.includes('"')) {
    throw new Error("Der Katalog enthält Anführungszeichen — dafür ist der Leser nicht gebaut.");
  }
  const zeilenende = text.includes("\r\n") ? "\r\n" : "\n";
  const [kopf, ...rest] = text.replace(/(\r?\n)+$/, "").split(/\r?\n/);
  const spalten = kopf.split(";");
  const fehlt = PFLICHT.filter((s) => !spalten.includes(s));
  if (fehlt.length) throw new Error(`Spalte fehlt im Katalog: ${fehlt.join(", ")}`);
  const zeilen = rest.map((l) => {
    const zellen = l.split(";");
    return Object.fromEntries(spalten.map((s, i) => [s, zellen[i] ?? ""]));
  });
  // Beträge laut prüfen: ein „12,50" aus Numbers würde sonst still als 0 gelesen
  // — und die Kostenbremse sähe nichts.
  zeilen.forEach((z, i) => {
    for (const s of ["kosten_usd", "kosten_schaetzung"]) {
      if (z[s] && !/^\d+(\.\d+)?$/.test(z[s])) {
        throw new Error(`Katalog Zeile ${i + 2}, Spalte ${s}: „${z[s]}" ist kein Betrag (Punkt als Dezimaltrenner).`);
      }
    }
  });
  return { spalten, zeilen, zeilenende };
}

export function serialisiereKatalog(k: Katalog): string {
  // Beides kann in einer Fehlermeldung stehen (die der KI-Schnittstelle ist JSON)
  // und würde die Datei für parseKatalog unlesbar machen.
  const zelle = (v: string) => v.replaceAll(";", ",").replaceAll('"', "'");
  const zeile = (z: KatalogZeile) => k.spalten.map((s) => zelle(z[s] ?? "")).join(";");
  return [k.spalten.join(";"), ...k.zeilen.map(zeile)].join(k.zeilenende) + k.zeilenende;
}

/** Ein Handbuch-Fakten-Eintrag an einem Modell derselben Familie — von wem auch immer. */
export type FamilienTreffer = {
  von: string;
  sichtbarkeit: "privat" | "club" | "oeffentlich";
};

export type Waehlbarkeit = { waehlbar: true } | { waehlbar: false; grund: string };

const SICHTBAR = { privat: "privat", club: "Club", oeffentlich: "öffentlich" } as const;

/** Darf diese Zeile in einen Lauf? Wenn nicht: warum — der Grund steht an der ausgegrauten Zeile. */
export function waehlbarkeit(z: KatalogZeile, treffer: FamilienTreffer | undefined): Waehlbarkeit {
  const nein = (grund: string): Waehlbarkeit => ({ waehlbar: false, grund });
  const u = z.umwandlung;
  if (u === "erledigt") return nein(`erledigt am ${z.datum_umwandlung}`);
  if (u === "übersprungen") return nein(`übersprungen: ${z.art}`);
  if (u.startsWith("offen (über 50 MB")) return nein("über 50 MB");
  if (treffer) return nein(`hat schon Fakten (${treffer.von}, ${SICHTBAR[treffer.sichtbarkeit]})`);
  // Ein Fehler darf wiederholt werden — gebucht bleibt, was er gekostet hat.
  if (u !== "offen" && !u.startsWith("Fehler:")) return nein(u);
  if (!z.model_id) return nein("kein Modell in der App");
  if (!z.charge) return nein("keine Charge");
  // Ohne Schätzung greift die Bremse nicht — lieber nicht wählbar.
  if (!(Number(z.kosten_schaetzung) > 0)) return nein("keine Schätzung");
  return { waehlbar: true };
}

/** Bucht das Ergebnis eines Handbuchs in seine Zeile. Kosten werden ADDIERT:
    ein wiederholter Fehler hat beim ersten Mal schon Geld gekostet. */
export function bucheErgebnis(
  z: KatalogZeile,
  e:
    | { ok: true; datum: string; kosten: number }
    | { ok: false; fehler: string; datum: string; kosten: number },
): KatalogZeile {
  const kosten = (Number(z.kosten_usd) || 0) + e.kosten;
  return {
    ...z,
    umwandlung: e.ok ? "erledigt" : `Fehler: ${e.fehler.replaceAll(";", ",").replace(/\s*\r?\n\s*/g, " ")}`,
    datum_umwandlung: e.datum,
    kosten_usd: kosten.toFixed(2),
  };
}

/** Was insgesamt schon ausgegeben wurde — die Grenze gilt für diese Summe. */
export function ausgegeben(zeilen: KatalogZeile[]): number {
  return zeilen.reduce((s, z) => s + (Number(z.kosten_usd) || 0), 0);
}
