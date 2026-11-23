import type { AiNutzung } from "@/lib/ai/types";

/*
  Kostenbremse für den Handbuch-Lauf (lib/handbuch-lauf.ts) — rein, ohne
  DB und ohne Netz.

  Die App selbst kennt kein Budget: jede Auswertung kostet, was sie kostet. Ein
  Lauf über viele Handbücher braucht aber eine Grenze, die hält, bevor sie
  gerissen wird. Gebucht werden die echten Tokens, die Claude meldet; ob das
  NÄCHSTE Handbuch noch passt, entscheidet die Schätzung je Seite — mit Luft,
  weil sie nur aus zwei gemessenen Handbüchern stammt.

  Und kalibriert: die E2E-Probe kostete 2–4× die Schätzung (kleine Operator-
  Handbücher sind fast nur Tabellen, die Ausgabe dominiert). Der Faktor aus
  allen bisher gemessenen Handbüchern hebt die Schätzung an, bevor die Luft
  dazukommt — so stimmt auch die Summe einer Auswahl schon vor dem Start.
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

/** Wie viel teurer als geschätzt die Handbücher bisher waren — nie unter 1. */
export function kalibrierFaktor(werte: { schaetzung: number; ist: number }[]): number {
  const schaetzung = werte.reduce((s, w) => s + w.schaetzung, 0);
  const ist = werte.reduce((s, w) => s + w.ist, 0);
  return schaetzung > 0 ? Math.max(1, ist / schaetzung) : 1;
}

/** Darf das nächste Handbuch starten? Nur wenn auch eine um 25 % zu niedrige
    (kalibrierte) Schätzung die Grenze nicht reißt. */
export function darfWeiter(opts: {
  bisher: number;
  schaetzung: number;
  grenze: number;
  faktor: number;
}): boolean {
  return opts.bisher + LUFT * opts.faktor * opts.schaetzung <= opts.grenze + 1e-9;
}

/** Wie viele der Handbücher passen der Reihe nach noch durch die Bremse,
    wenn jedes so viel kostet wie seine kalibrierte Schätzung? */
export function reichtFuer(opts: {
  bisher: number;
  grenze: number;
  faktor: number;
  schaetzungen: number[];
}): number {
  let bisher = opts.bisher;
  let n = 0;
  for (const schaetzung of opts.schaetzungen) {
    if (!darfWeiter({ bisher, schaetzung, grenze: opts.grenze, faktor: opts.faktor })) break;
    bisher += opts.faktor * schaetzung;
    n++;
  }
  return n;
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
