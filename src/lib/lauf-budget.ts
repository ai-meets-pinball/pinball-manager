import type { AiNutzung } from "@/lib/ai/types";

/*
  Kostenbremse für den Handbuch-Lauf (scripts/handbuch-lauf.mts) — rein, ohne
  DB und ohne Netz.

  Die App selbst kennt kein Budget: jede Auswertung kostet, was sie kostet. Ein
  Lauf über viele Handbücher braucht aber eine Grenze, die hält, bevor sie
  gerissen wird. Gebucht werden die echten Tokens, die Claude meldet; ob das
  NÄCHSTE Handbuch noch passt, entscheidet die Schätzung je Seite — mit Luft,
  weil sie nur aus zwei gemessenen Handbüchern stammt.
*/

/** USD je Million Tokens. Quelle: Claude-API-Preise (Sonnet 5 und Sonnet 5.5
    kosten gleich viel). Ein neues Modell gehört erst hierher, bevor es läuft. */
const PREISE: Record<string, { eingabe: number; ausgabe: number }> = {
  "claude-sonnet-5": { eingabe: 2, ausgabe: 10 },
  "claude-sonnet-5-5": { eingabe: 2, ausgabe: 10 },
};

/** Aufschlag auf die Schätzung, bevor ein Handbuch gestartet wird. */
const LUFT = 1.25;

export type Preis = { eingabe: number; ausgabe: number };

export function preisFuer(modell: string): Preis {
  const p = PREISE[modell];
  if (!p) throw new Error(`Kein Preis für ${modell} hinterlegt (lib/lauf-budget.ts).`);
  return p;
}

export function kostenUsd(n: AiNutzung, preis: Preis): number {
  return (n.eingabe * preis.eingabe + n.ausgabe * preis.ausgabe) / 1_000_000;
}

/** Darf das nächste Handbuch starten? Nur wenn auch eine um 25 % zu niedrige
    Schätzung die Grenze nicht reißt. */
export function darfWeiter(opts: {
  bisher: number;
  schaetzung: number;
  grenze: number;
}): boolean {
  return opts.bisher + LUFT * opts.schaetzung <= opts.grenze + 1e-9;
}

/** Was ein Handbuch gekostet hat: der gemeldete Verbrauch — oder, wenn keiner
    kam (Absturz mitten im Lauf), die Schätzung mit Luft. Lieber zu früh
    anhalten als die Grenze reißen. */
export function gebuchteKosten(
  nutzung: AiNutzung | undefined,
  schaetzung: number,
  preis: Preis,
): number {
  return nutzung ? kostenUsd(nutzung, preis) : LUFT * schaetzung;
}
