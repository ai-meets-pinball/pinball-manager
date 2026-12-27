import { z } from "zod";

/*
  Umfragen — reine Regeln, ohne DB und ohne Request (Plan:
  docs/superpowers/specs/2026-11-23-umfragen-design.md). Admin-Oberfläche,
  Admin-Actions, die Teilnehmer-Seite /u/<token> und ihr Speichern prüfen
  dieselben Funktionen: was eine Frage ist, welche Antwort zu ihr passt, welche
  Frage gerade dran ist, wann eine Umfrage läuft und was gesperrt ist (mit Grund).
*/

export type FrageTyp = "einzel" | "mehrfach" | "skala" | "bewertung" | "freitext";
export type UmfrageStatus = "entwurf" | "laufend" | "geschlossen";
export type EinzelOption = { label: string; gruppe?: string; mitFeld?: boolean };

const MAX_TEXT = 2000;
const text = z.string().max(MAX_TEXT);
const label = z.string().trim().min(1).max(200);

/** Woran eine Einzel-Option erkannt wird: Gruppe + Beschriftung — „10 €" kann
    es monatlich UND einmalig geben. Die Antwort speichert diesen Schlüssel. */
export function optionsSchluessel(o: EinzelOption): string {
  return o.gruppe ? `${o.gruppe} · ${o.label}` : o.label;
}

const FELD = " [Feld]";

/** Editor: eine Einzel-Option je Zeile — „Gruppe: Beschriftung", „[Feld]" am
    Ende für ein Text-/Betragsfeld. Leerzeilen zählen nicht. */
export function optionenAusText(text: string): EinzelOption[] {
  return text
    .split(/\r?\n/)
    .map((z) => z.trim())
    .filter(Boolean)
    .map((z) => {
      const mitFeld = z.endsWith(FELD.trim());
      const ohne = mitFeld ? z.slice(0, -FELD.trim().length).trim() : z;
      const i = ohne.indexOf(":");
      const o: EinzelOption = i > 0 ? { label: ohne.slice(i + 1).trim(), gruppe: ohne.slice(0, i).trim() } : { label: ohne };
      return mitFeld ? { ...o, mitFeld: true } : o;
    });
}

export function optionenAlsText(optionen: EinzelOption[]): string {
  return optionen.map((o) => `${o.gruppe ? `${o.gruppe}: ` : ""}${o.label}${o.mitFeld ? FELD : ""}`).join("\n");
}

export const einstellungenSchema = z.discriminatedUnion("typ", [
  z.object({
    typ: z.literal("einzel"),
    optionen: z
      .array(z.object({ label, gruppe: label.optional(), mitFeld: z.boolean().optional() }))
      .min(1)
      .refine((o) => new Set(o.map(optionsSchluessel)).size === o.length, "Eine Option steht doppelt in derselben Gruppe."),
  }),
  z
    .object({
      typ: z.literal("mehrfach"),
      optionen: z.array(label).min(1),
      max: z.number().int().min(1).optional(),
      exklusiv: label.optional(),
      exklusivFrage: label.optional(),
      sonstiges: label.optional(),
    })
    .refine((e) => !e.exklusiv || e.optionen.includes(e.exklusiv), "Die exklusive Option muss eine der Optionen sein.")
    .refine((e) => !e.max || e.max <= e.optionen.length, "„Höchstens“ ist größer als die Zahl der Optionen.")
    .refine((e) => new Set(e.optionen).size === e.optionen.length, "Eine Option steht doppelt."),
  z
    .object({
      typ: z.literal("skala"),
      von: z.number().int(),
      bis: z.number().int(),
      linksText: z.string().max(200),
      rechtsText: z.string().max(200),
    })
    .refine((e) => e.von < e.bis && e.bis - e.von <= 20, "Die Skala braucht „von“ kleiner als „bis“ (höchstens 20 Stufen)."),
  z.object({ typ: z.literal("bewertung"), bezugFrageId: z.string().min(1) }),
  z.object({ typ: z.literal("freitext"), platzhalter: z.string().max(200).optional() }),
]);
export type Einstellungen = z.infer<typeof einstellungenSchema>;

export type Frage = {
  id: string;
  position: number;
  abschnitt: string | null;
  titel: string;
  hinweis: string | null;
  ausklappTitel: string | null;
  ausklappText: string | null;
  mitNamen: boolean;
  einstellungen: Einstellungen;
};

export const URTEILE = ["gut", "geht so", "schlecht"] as const;
export type Urteil = (typeof URTEILE)[number];

export const antwortWertSchema = z.discriminatedUnion("typ", [
  z.object({ typ: z.literal("einzel"), option: z.string(), text: text.optional() }),
  z.object({
    typ: z.literal("mehrfach"),
    optionen: z.array(z.string()),
    sonstiges: text.optional(),
    grund: text.optional(),
  }),
  z.object({ typ: z.literal("skala"), zahl: z.number() }),
  z.object({
    typ: z.literal("bewertung"),
    je: z.record(z.string(), z.object({ urteil: z.enum(URTEILE).optional(), satz: text.optional() })),
  }),
  z.object({ typ: z.literal("freitext"), text }),
]);
export type AntwortWert = z.infer<typeof antwortWertSchema>;

export const SPERR = {
  laeuft: "Die Umfrage läuft — Fragen sind gesperrt, damit Antworten zu ihren Fragen passen.",
  beendet: "Diese Umfrage ist beendet. Danke!",
} as const;
const GESCHLOSSEN = "Die Umfrage ist beendet.";

const voll = (s: string | undefined) => (s ?? "").trim().length > 0;

function bezugsfrage(frage: Frage, fragen: Frage[]): Frage | undefined {
  if (frage.einstellungen.typ !== "bewertung") return undefined;
  const id = frage.einstellungen.bezugFrageId;
  return fragen.find((f) => f.id === id);
}

/** Alle Optionen, die eine Bewertung überhaupt bewerten kann: die nicht-exklusiven
    der Bezugsfrage — unabhängig davon, was gerade gewählt ist. */
function moeglicheBewertungsOptionen(frage: Frage, fragen: Frage[]): string[] {
  const bezug = bezugsfrage(frage, fragen);
  if (!bezug || bezug.einstellungen.typ !== "mehrfach") return [];
  const { optionen, exklusiv } = bezug.einstellungen;
  return optionen.filter((o) => o !== exklusiv);
}

function texteIn(wert: AntwortWert): string[] {
  switch (wert.typ) {
    case "einzel":
      return [wert.text ?? ""];
    case "mehrfach":
      return [wert.sonstiges ?? "", wert.grund ?? ""];
    case "bewertung":
      return Object.values(wert.je).map((b) => b.satz ?? "");
    case "freitext":
      return [wert.text];
    case "skala":
      return [];
  }
}

/** Passt dieser Wert zu dieser Frage? null = ja, sonst der Grund. */
export function validiereAntwort(frage: Frage, wert: AntwortWert, fragen: Frage[]): string | null {
  const e = frage.einstellungen;
  if (wert.typ !== e.typ) return "Die Antwort passt nicht zur Frage.";
  if (texteIn(wert).some((t) => t.length > MAX_TEXT)) return `Höchstens ${MAX_TEXT} Zeichen je Text.`;
  switch (wert.typ) {
    case "einzel": {
      if (e.typ !== "einzel") return null;
      const opt = e.optionen.find((o) => optionsSchluessel(o) === wert.option);
      if (!opt) return "Unbekannte Auswahl.";
      if (voll(wert.text) && !opt.mitFeld) return "Zu dieser Auswahl gehört kein Textfeld.";
      return null;
    }
    case "mehrfach": {
      if (e.typ !== "mehrfach") return null;
      if (wert.optionen.some((o) => !e.optionen.includes(o))) return "Unbekannte Auswahl.";
      if (new Set(wert.optionen).size !== wert.optionen.length) return "Eine Auswahl ist doppelt.";
      if (e.max && wert.optionen.length > e.max) return `Höchstens ${e.max} auswählen.`;
      const exklusivGewaehlt = !!e.exklusiv && wert.optionen.includes(e.exklusiv);
      if (exklusivGewaehlt && wert.optionen.length > 1) return `„${e.exklusiv}" schließt die anderen aus.`;
      if (voll(wert.grund) && !exklusivGewaehlt) return "Der Grund gehört zu einer anderen Auswahl.";
      if (voll(wert.sonstiges) && !e.sonstiges) return "Diese Frage hat kein Freitextfeld.";
      return null;
    }
    case "skala": {
      if (e.typ !== "skala") return null;
      if (!Number.isInteger(wert.zahl) || wert.zahl < e.von || wert.zahl > e.bis) {
        return `Bitte eine ganze Zahl von ${e.von} bis ${e.bis}.`;
      }
      return null;
    }
    case "bewertung": {
      const moeglich = moeglicheBewertungsOptionen(frage, fragen);
      if (Object.keys(wert.je).some((o) => !moeglich.includes(o))) return "Unbekannte Funktion.";
      return null;
    }
    case "freitext":
      return null;
  }
}

/** Was eine Bewertung JETZT bewertet: die aktuell gewählten, nicht-exklusiven
    Optionen der Bezugsfrage, in deren Reihenfolge. */
export function bewertbareOptionen(frage: Frage, antworten: Map<string, AntwortWert>, fragen: Frage[]): string[] {
  const bezug = bezugsfrage(frage, fragen);
  if (!bezug) return [];
  const a = antworten.get(bezug.id);
  if (!a || a.typ !== "mehrfach") return [];
  return moeglicheBewertungsOptionen(frage, fragen).filter((o) => a.optionen.includes(o));
}

/** Kommt diese Frage für diese Teilnahme dran? Nur die Bewertung hängt ab. */
export function relevant(frage: Frage, antworten: Map<string, AntwortWert>, fragen: Frage[]): boolean {
  if (frage.einstellungen.typ !== "bewertung") return true;
  return bewertbareOptionen(frage, antworten, fragen).length > 0;
}

export function istBeantwortet(
  frage: Frage,
  wert: AntwortWert | undefined,
  antworten: Map<string, AntwortWert>,
  fragen: Frage[],
): boolean {
  if (!wert) return false;
  switch (wert.typ) {
    case "einzel":
      return voll(wert.option);
    case "mehrfach":
      return wert.optionen.length > 0 || voll(wert.sonstiges);
    case "skala":
      return true;
    case "bewertung": {
      // Eine Bewertung einer inzwischen abgewählten Option zählt nicht.
      const jetzt = bewertbareOptionen(frage, antworten, fragen);
      return jetzt.some((o) => !!wert.je[o]?.urteil);
    }
    case "freitext":
      return voll(wert.text);
  }
}

export function fortschritt(fragen: Frage[], antworten: Map<string, AntwortWert>): { beantwortet: number; relevant: number } {
  const dran = fragen.filter((f) => relevant(f, antworten, fragen));
  return {
    beantwortet: dran.filter((f) => istBeantwortet(f, antworten.get(f.id), antworten, fragen)).length,
    relevant: dran.length,
  };
}

/** Eine laufende Umfrage, deren Ende vorbei ist, gilt als geschlossen — ohne Cron. */
export function effektiverStatus(u: { status: UmfrageStatus; endetAm: Date | null }, jetzt: Date): UmfrageStatus {
  if (u.status === "laufend" && u.endetAm && u.endetAm < jetzt) return "geschlossen";
  return u.status;
}

/** Ende im Kopf-Formular speichern. Nur ein GEÄNDERTES Ende in der Zukunft
    öffnet eine gestartete Umfrage wieder — sonst würde jedes Speichern der Texte
    (das Ende reist unverändert mit) „Umfrage schließen" rückgängig machen. Eine
    gestartete Umfrage braucht ein Ende, sonst liefe sie für immer. */
export function endeSpeichern(
  u: { status: UmfrageStatus; gestartetAm: Date | null; endetAm: Date | null },
  neuesEnde: Date | null,
  jetzt: Date,
): { ok: true; status: UmfrageStatus } | { ok: false; grund: string } {
  if (!neuesEnde) {
    return u.gestartetAm ? { ok: false, grund: "Eine gestartete Umfrage braucht ein Ende." } : { ok: true, status: u.status };
  }
  const geaendert = u.endetAm?.getTime() !== neuesEnde.getTime();
  if (u.gestartetAm && geaendert && neuesEnde > jetzt) return { ok: true, status: "laufend" };
  return { ok: true, status: u.status };
}

/** Nimmt diese Teilnahme Antworten an? Testläufe gehen schon im Entwurf. */
export function teilnahmeOffen(status: UmfrageStatus, test: boolean): boolean {
  return status === "laufend" || (status === "entwurf" && test);
}

/** Sieht diese Teilnahme über ihren Link die anonymen Ergebnisse? Nur wer
    mitgemacht hat, erst nach dem Ende und sobald es eine Zusammenfassung gibt —
    auch vor der Veröffentlichung, damit die Teilnehmenden sie zuerst sehen. */
export function ergebnisseFuerTeilnahme(
  status: UmfrageStatus,
  t: { test: boolean; begonnen: boolean },
  hatZusammenfassung: boolean,
): boolean {
  return status === "geschlossen" && !t.test && t.begonnen && hatZusammenfassung;
}

export function fragenSperre(status: UmfrageStatus): string | null {
  if (status === "entwurf") return null;
  return status === "laufend" ? SPERR.laeuft : GESCHLOSSEN;
}

export function loeschSperre(frage: Frage, fragen: Frage[]): string | null {
  const bewertet = fragen.find(
    (f) => f.einstellungen.typ === "bewertung" && f.einstellungen.bezugFrageId === frage.id,
  );
  return bewertet
    ? `Frage ${bewertet.position} bewertet die Antworten dieser Frage — erst die Bewertung löschen.`
    : null;
}

export function startProbleme(u: { endetAm: Date | null }, fragen: Frage[], jetzt: Date): string[] {
  const probleme: string[] = [];
  if (fragen.length === 0) probleme.push("Die Umfrage hat noch keine Fragen.");
  if (!u.endetAm || u.endetAm <= jetzt) probleme.push("Bitte ein Ende in der Zukunft setzen.");
  for (const f of fragen) {
    if (f.einstellungen.typ !== "bewertung") continue;
    const bezug = bezugsfrage(f, fragen);
    if (!bezug || bezug.einstellungen.typ !== "mehrfach" || bezug.position >= f.position) {
      probleme.push(`Frage ${f.position}: die bewertete Frage muss eine Mehrfachauswahl davor sein.`);
    }
  }
  return probleme;
}

export function einladenSperre(status: UmfrageStatus, probleme: string[]): string | null {
  if (status === "geschlossen") return GESCHLOSSEN;
  return probleme[0] ?? null;
}

export function erinnernSperre(status: UmfrageStatus, offene: number): string | null {
  if (status === "entwurf") return "Die Umfrage ist noch nicht gestartet.";
  if (status === "geschlossen") return GESCHLOSSEN;
  if (offene === 0) return "Alle Eingeladenen sind fertig.";
  return null;
}

/** Die eine Prüfung vor jedem Speichern über den persönlichen Link. */
export function pruefeSpeichern(a: {
  status: UmfrageStatus;
  test: boolean;
  frage: Frage | undefined;
  fragen: Frage[];
  umfrageId: string;
  frageUmfrageId: string | undefined;
  wert: unknown;
}): { ok: true; wert: AntwortWert } | { ok: false; grund: string } {
  if (!teilnahmeOffen(a.status, a.test)) return { ok: false, grund: SPERR.beendet };
  if (!a.frage || a.frageUmfrageId !== a.umfrageId) return { ok: false, grund: "Unbekannte Frage." };
  const parsed = antwortWertSchema.safeParse(a.wert);
  if (!parsed.success) return { ok: false, grund: "Die Antwort ist unvollständig oder zu lang." };
  const grund = validiereAntwort(a.frage, parsed.data, a.fragen);
  return grund ? { ok: false, grund } : { ok: true, wert: parsed.data };
}

/** Fragen für eine neue Umfrage: neue ids, Bewertungen zeigen auf die Kopie
    ihrer Bezugsfrage. */
export function kopiereFragen(fragen: Frage[], neueId: () => string): Frage[] {
  const neu = new Map(fragen.map((f) => [f.id, neueId()]));
  return fragen.map((f) => ({
    ...f,
    id: neu.get(f.id)!,
    einstellungen:
      f.einstellungen.typ === "bewertung"
        ? { ...f.einstellungen, bezugFrageId: neu.get(f.einstellungen.bezugFrageId) ?? f.einstellungen.bezugFrageId }
        : f.einstellungen,
  }));
}
