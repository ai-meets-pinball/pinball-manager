import { z } from "zod";

/*
  Zusammenfassung einer Umfrage für die Präsentation — Kernaussagen, Themen
  aus den Freitexten und vorgeschlagene Maßnahmen. Sie ist ANONYM: keine
  Namen, keine wörtlichen Zitate (in einer kleinen Runde verrät ein Zitat die
  Person). Geschrieben wird sie außerhalb der App (scripts/umfrage-
  zusammenfassung.mts) und landet in umfragen.zusammenfassung.
*/

const text = z.string().trim().min(1);

export const zusammenfassungSchema = z.object({
  stand: z.iso.date(),
  kernaussagen: z.array(text),
  themen: z.array(z.object({ titel: text, text, nennungen: z.number().int().min(0) })),
  massnahmen: z.array(z.object({ titel: text, warum: text, prioritaet: z.enum(["hoch", "mittel", "niedrig"]) })),
});

export type Zusammenfassung = z.infer<typeof zusammenfassungSchema>;

/** Spaltenwert → Zusammenfassung; fehlt sie oder passt sie nicht, null —
    die Seite zeigt dann „noch keine Zusammenfassung". */
export function parseZusammenfassung(wert: unknown): Zusammenfassung | null {
  const r = zusammenfassungSchema.safeParse(wert);
  return r.success ? r.data : null;
}
