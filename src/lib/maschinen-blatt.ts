/*
  Die Blätter (Reiter, ?bereich=) der Maschinen-Detailseite und die Regel,
  welches aktiv ist. Rein, damit Seite UND Lader (db/machine-detail.ts)
  dieselbe Antwort bekommen: der Lader holt nur die Daten des aktiven Blatts.
*/
export const MASCHINEN_BLAETTER = [
  "uebersicht",
  "fehler",
  "wartung",
  "termine",
  "reparaturen",
  "handbuch",
  "guide",
  "tipps",
  "dokumente",
] as const;
export type MaschinenBlatt = (typeof MASCHINEN_BLAETTER)[number];

/** Aktives Blatt aus dem Wunsch der URL. Unbekanntes → Übersicht; der Guide
    nur, wenn sein Reiter sichtbar ist (Bearbeiter immer, Nur-Leser erst mit
    Inhalten). */
export function aktivesBlatt(
  gewuenscht: string | undefined,
  guideSichtbar: boolean,
): MaschinenBlatt {
  const blatt = MASCHINEN_BLAETTER.find((b) => b === gewuenscht);
  if (!blatt || (blatt === "guide" && !guideSichtbar)) return "uebersicht";
  return blatt;
}
