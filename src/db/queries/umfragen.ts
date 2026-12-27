import { and, asc, count, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import { umfrageAntwortFeedback, umfrageAntworten, umfrageFragen, umfragen, umfrageTeilnahmen } from "@/db/schema";
import { antwortWertSchema, einstellungenSchema, effektiverStatus, type AntwortWert, type Frage, type UmfrageStatus } from "@/lib/umfrage";
import { auswerten, fuerVeroeffentlichung, ohneNamen, type AntwortZeile, type Auswertung, type TeilnahmeZeile } from "@/lib/umfrage-auswertung";
import { juengsteVeroeffentlichte, parseZusammenfassung } from "@/lib/umfrage-zusammenfassung";

/*
  Laden für Umfragen — Admin (Liste, Detail, Auswertung, Nutzerauswahl) und die
  Teilnehmer-Seite /u/<token>. Die Entscheidungen trifft lib/umfrage.ts; hier
  wird nur gelesen. Abfragen nacheinander, nie als Salve (Supabase-Pooler).
*/

export type UmfrageZeile = typeof umfragen.$inferSelect & { status: UmfrageStatus };

type FrageRow = typeof umfrageFragen.$inferSelect;

/** DB-Zeile → Frage; die Einstellungen werden geprüft, nicht blind gecastet. */
export function alsFrage(r: FrageRow): Frage {
  return {
    id: r.id,
    position: r.position,
    abschnitt: r.abschnitt,
    titel: r.titel,
    hinweis: r.hinweis,
    ausklappTitel: r.ausklappTitel,
    ausklappText: r.ausklappText,
    mitNamen: r.mitNamen,
    einstellungen: einstellungenSchema.parse(r.einstellungen),
  };
}

const mitStatus = (u: typeof umfragen.$inferSelect): UmfrageZeile => ({
  ...u,
  status: effektiverStatus({ status: u.status as UmfrageStatus, endetAm: u.endetAm }, new Date()),
});

export async function ladeFragen(umfrageId: string): Promise<Frage[]> {
  const rows = await db
    .select()
    .from(umfrageFragen)
    .where(eq(umfrageFragen.umfrageId, umfrageId))
    .orderBy(asc(umfrageFragen.position));
  return rows.map(alsFrage);
}

export async function ladeUmfragenListe(): Promise<(UmfrageZeile & { eingeladen: number; fertig: number })[]> {
  const liste = await db.select().from(umfragen).orderBy(desc(umfragen.createdAt));
  const eingeladen = await db
    .select({ umfrageId: umfrageTeilnahmen.umfrageId, n: count() })
    .from(umfrageTeilnahmen)
    .where(eq(umfrageTeilnahmen.test, false))
    .groupBy(umfrageTeilnahmen.umfrageId);
  const fertig = await db
    .select({ umfrageId: umfrageTeilnahmen.umfrageId, n: count() })
    .from(umfrageTeilnahmen)
    .where(and(eq(umfrageTeilnahmen.test, false), isNotNull(umfrageTeilnahmen.fertigAm)))
    .groupBy(umfrageTeilnahmen.umfrageId);
  const zahl = (rows: { umfrageId: string; n: number }[], id: string) => rows.find((r) => r.umfrageId === id)?.n ?? 0;
  return liste.map((u) => ({ ...mitStatus(u), eingeladen: zahl(eingeladen, u.id), fertig: zahl(fertig, u.id) }));
}

export async function ladeTeilnahmen(umfrageId: string): Promise<(TeilnahmeZeile & { userId: string; email: string; eingeladenAm: Date | null })[]> {
  return db
    .select({
      id: umfrageTeilnahmen.id,
      userId: umfrageTeilnahmen.userId,
      name: user.name,
      email: user.email,
      test: umfrageTeilnahmen.test,
      eingeladenAm: umfrageTeilnahmen.eingeladenAm,
      begonnenAm: umfrageTeilnahmen.begonnenAm,
      fertigAm: umfrageTeilnahmen.fertigAm,
      erinnertAm: umfrageTeilnahmen.erinnertAm,
    })
    .from(umfrageTeilnahmen)
    .innerJoin(user, eq(user.id, umfrageTeilnahmen.userId))
    .where(eq(umfrageTeilnahmen.umfrageId, umfrageId))
    .orderBy(asc(user.name));
}

export async function ladeUmfrage(id: string) {
  const u = await db.query.umfragen.findFirst({ where: eq(umfragen.id, id) });
  if (!u) return null;
  const fragen = await ladeFragen(id);
  const teilnahmen = await ladeTeilnahmen(id);
  return { umfrage: mitStatus(u), fragen, teilnahmen };
}

/** Wen Frank einladen kann: Konten mit bestätigter Adresse; schon (echt)
    Eingeladene sind markiert. */
export async function ladeEinladbareNutzer(umfrageId: string) {
  const nutzer = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.emailVerified, true))
    .orderBy(asc(user.name));
  const schon = await db
    .select({ userId: umfrageTeilnahmen.userId, eingeladenAm: umfrageTeilnahmen.eingeladenAm })
    .from(umfrageTeilnahmen)
    .where(and(eq(umfrageTeilnahmen.umfrageId, umfrageId), eq(umfrageTeilnahmen.test, false)));
  const am = new Map(schon.map((s) => [s.userId, s.eingeladenAm]));
  return nutzer.map((n) => ({ ...n, eingeladen: am.has(n.id), eingeladenAm: am.get(n.id) ?? null }));
}

export async function ladeAntwortZeilen(teilnahmeIds: string[]): Promise<AntwortZeile[]> {
  if (teilnahmeIds.length === 0) return [];
  const rows = await db
    .select()
    .from(umfrageAntworten)
    .where(inArray(umfrageAntworten.teilnahmeId, teilnahmeIds));
  const links = rows.length
    ? await db.select().from(umfrageAntwortFeedback).where(inArray(umfrageAntwortFeedback.antwortId, rows.map((r) => r.id)))
    : [];
  return rows.flatMap((r) => {
    const w = antwortWertSchema.safeParse(r.wert);
    const feedback = Object.fromEntries(links.filter((l) => l.antwortId === r.id).map((l) => [l.schluessel, l.feedbackId]));
    return w.success ? [{ id: r.id, teilnahmeId: r.teilnahmeId, frageId: r.frageId, wert: w.data, feedback }] : [];
  });
}

export async function ladeAuswertung(id: string): Promise<Auswertung> {
  const fragen = await ladeFragen(id);
  const teilnahmen = await ladeTeilnahmen(id);
  const antworten = await ladeAntwortZeilen(teilnahmen.map((t) => t.id));
  return auswerten(fragen, teilnahmen, antworten);
}

/** Was die öffentliche Seite /ergebnisse zeigt: die zuletzt veröffentlichte
    Umfrage (Regel: juengsteVeroeffentlichte) mit ihren anonymen Zählungen —
    Namen, Freitexte und die Aufschlüsselung der Fragen „mit Namen" verlassen
    diese Funktion nicht. null = nichts öffentlich. */
export async function ladeVeroeffentlichteUmfrage() {
  const kandidaten = await db
    .select({ id: umfragen.id, titel: umfragen.titel, zusammenfassung: umfragen.zusammenfassung })
    .from(umfragen)
    .where(isNotNull(umfragen.zusammenfassung));
  const treffer = juengsteVeroeffentlichte(kandidaten);
  if (!treffer) return null;
  const { id, titel } = treffer.umfrage;
  return { titel, zusammenfassung: treffer.zusammenfassung, ...(await ladeAnonymeErgebnisse(id)) };
}

/** Die anonymen Zählungen einer Umfrage, so wie /ergebnisse sie zeigt — auch
    für die Teilnehmenden über ihren Link, vor der Veröffentlichung. */
export async function ladeAnonymeErgebnisse(id: string) {
  const fragen = await ladeFragen(id);
  const teilnahmen = await ladeTeilnahmen(id);
  const antworten = await ladeAntwortZeilen(teilnahmen.map((t) => t.id));
  return { fragen, anonym: fuerVeroeffentlichung(ohneNamen(auswerten(fragen, teilnahmen, antworten)), fragen) };
}

/** Alles für die Teilnehmer-Seite — nur über den Token. */
export async function ladeTeilnahme(token: string) {
  const [t] = await db
    .select({
      id: umfrageTeilnahmen.id,
      umfrageId: umfrageTeilnahmen.umfrageId,
      test: umfrageTeilnahmen.test,
      fertigAm: umfrageTeilnahmen.fertigAm,
      begonnenAm: umfrageTeilnahmen.begonnenAm,
      name: user.name,
      vorname: user.firstName,
    })
    .from(umfrageTeilnahmen)
    .innerJoin(user, eq(user.id, umfrageTeilnahmen.userId))
    .where(eq(umfrageTeilnahmen.token, token));
  if (!t) return null;
  const u = await db.query.umfragen.findFirst({ where: eq(umfragen.id, t.umfrageId) });
  if (!u) return null;
  const fragen = await ladeFragen(u.id);
  const zeilen = await ladeAntwortZeilen([t.id]);
  const antworten = new Map<string, AntwortWert>(zeilen.map((z) => [z.frageId, z.wert]));
  return {
    umfrage: mitStatus(u),
    fragen,
    antworten,
    teilnahmeId: t.id,
    test: t.test,
    fertig: !!t.fertigAm,
    begonnen: !!t.begonnenAm,
    zusammenfassung: parseZusammenfassung(u.zusammenfassung),
    vorname: vornameVon(t.vorname, t.name),
  };
}

export function vornameVon(vorname: string | null, name: string): string {
  return vorname?.trim() || name.trim().split(/\s+/)[0] || name;
}
