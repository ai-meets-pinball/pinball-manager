"use server";

import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { ladeTeilnahme } from "@/db/queries/umfragen";
import { umfrageAntworten, umfrageTeilnahmen } from "@/db/schema";
import { pruefeSpeichern, SPERR, teilnahmeOffen } from "@/lib/umfrage";

/*
  Speichern über den persönlichen Link /u/<token> — OHNE Login. Der Token ist
  die einzige Berechtigung: er bestimmt Teilnahme und Umfrage; alles andere
  (läuft sie? gehört die Frage dazu? passt der Wert?) prüft pruefeSpeichern.
  Jede Antwort ist ein eigener Aufruf (Upsert je Frage).
*/

type Ergebnis = { ok: true } | { ok: false; grund: string };
const UNGUELTIG: Ergebnis = { ok: false, grund: "Dieser Link ist ungültig." };
const tokenOk = (t: string) => /^[0-9a-f]{48}$/.test(t);

export async function antwortSpeichern(token: string, frageId: string, wert: unknown): Promise<Ergebnis> {
  if (!tokenOk(token)) return UNGUELTIG;
  const t = await ladeTeilnahme(token);
  if (!t) return UNGUELTIG;
  const frage = t.fragen.find((f) => f.id === frageId);
  const r = pruefeSpeichern({
    status: t.umfrage.status,
    test: t.test,
    frage,
    fragen: t.fragen,
    umfrageId: t.umfrage.id,
    frageUmfrageId: frage ? t.umfrage.id : undefined,
    wert,
  });
  if (!r.ok) return r;
  await db
    .insert(umfrageAntworten)
    .values({ teilnahmeId: t.teilnahmeId, frageId, wert: r.wert })
    .onConflictDoUpdate({
      target: [umfrageAntworten.teilnahmeId, umfrageAntworten.frageId],
      set: { wert: r.wert, updatedAt: new Date() },
    });
  await db
    .update(umfrageTeilnahmen)
    .set({ begonnenAm: new Date() })
    .where(and(eq(umfrageTeilnahmen.id, t.teilnahmeId), isNull(umfrageTeilnahmen.begonnenAm)));
  return { ok: true };
}

export async function fertigMelden(token: string): Promise<Ergebnis> {
  if (!tokenOk(token)) return UNGUELTIG;
  const t = await ladeTeilnahme(token);
  if (!t) return UNGUELTIG;
  if (!teilnahmeOffen(t.umfrage.status, t.test)) return { ok: false, grund: SPERR.beendet };
  await db.update(umfrageTeilnahmen).set({ fertigAm: new Date() }).where(eq(umfrageTeilnahmen.id, t.teilnahmeId));
  return { ok: true };
}
