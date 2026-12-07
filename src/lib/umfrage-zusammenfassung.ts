import { z } from "zod";

/*
  Zusammenfassung einer Umfrage für die Präsentation — Kernaussagen, Themen
  aus den Freitexten und vorgeschlagene Maßnahmen. Sie ist ANONYM: keine
  Namen, keine wörtlichen Zitate (in einer kleinen Runde verrät ein Zitat die
  Person). Geschrieben wird sie außerhalb der App (scripts/umfrage-
  zusammenfassung.mts) und landet in umfragen.zusammenfassung.

  ÖFFENTLICH (Seite /ergebnisse) wird eine Umfrage erst durch das Datum
  `veroeffentlicht` — ohne es bleibt sie beim Super-Admin. Je Maßnahme lässt
  sich nachtragen, was daraus geworden ist (`stand`, `kommentar`).
*/

const text = z.string().trim().min(1);

export const zusammenfassungSchema = z.object({
  stand: z.iso.date(),
  kernaussagen: z.array(text),
  themen: z.array(z.object({ titel: text, text, nennungen: z.number().int().min(0) })),
  massnahmen: z.array(
    z.object({
      titel: text,
      warum: text,
      prioritaet: z.enum(["hoch", "mittel", "niedrig"]),
      stand: z.enum(["erledigt", "laeuft", "offen"]).optional(),
      kommentar: text.optional(),
    }),
  ),
  veroeffentlicht: z.iso.date().optional(),
});

export type Zusammenfassung = z.infer<typeof zusammenfassungSchema>;

/** Spaltenwert → Zusammenfassung; fehlt sie oder passt sie nicht, null —
    die Seite zeigt dann „noch keine Zusammenfassung". */
export function parseZusammenfassung(wert: unknown): Zusammenfassung | null {
  const r = zusammenfassungSchema.safeParse(wert);
  return r.success ? r.data : null;
}

/** Welche Umfrage /ergebnisse zeigt: die mit dem jüngsten Datum
    `veroeffentlicht`. Ohne Datum (oder mit kaputter Zusammenfassung) ist eine
    Umfrage nicht öffentlich — null heißt, die Seite gibt es nicht. */
export function juengsteVeroeffentlichte<T extends { zusammenfassung: unknown }>(
  umfragen: T[],
): { umfrage: T; zusammenfassung: Zusammenfassung & { veroeffentlicht: string } } | null {
  let beste: ReturnType<typeof juengsteVeroeffentlichte<T>> = null;
  for (const umfrage of umfragen) {
    const z = parseZusammenfassung(umfrage.zusammenfassung);
    if (!z?.veroeffentlicht) continue;
    if (!beste || z.veroeffentlicht > beste.zusammenfassung.veroeffentlicht) {
      beste = { umfrage, zusammenfassung: { ...z, veroeffentlicht: z.veroeffentlicht } };
    }
  }
  return beste;
}
