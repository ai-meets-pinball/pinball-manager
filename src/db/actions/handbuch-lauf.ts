"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/db/actions/form-state";
import { nurImDevBetrieb, runner, schreibeGrenze } from "@/lib/handbuch-lauf-server";
import { requireSuperAdmin } from "@/lib/session";

/*
  Befehle der Admin-Seite „Handbuch-Lauf" (nur Dev-Betrieb, nur Super-Admin).
  Der Klick auf „Umwandeln" ist der Auslöser des bezahlten Laufs — Frank
  allein (Entscheidung 2026-11-22). Den Stand liest die Seite per GET
  /api/admin/handbuch-lauf.
*/

const PFAD = "/admin/handbuch-lauf";
const zieleSchema = z.array(z.string().min(1).max(500)).max(1000);

async function wache() {
  nurImDevBetrieb();
  return requireSuperAdmin();
}

const OHNE_RECHTE: FormState = {
  error: "Bitte bestätigen, dass du die Handbücher besitzt bzw. die Rechte daran hast.",
};

export async function laufStarten(ziele: string[], rechteBestaetigt: boolean): Promise<FormState> {
  const me = await wache();
  if (!rechteBestaetigt) return OHNE_RECHTE;
  const parsed = zieleSchema.safeParse(ziele);
  if (!parsed.success) return { error: "Ungültige Auswahl." };
  runner().starten({ userId: me.id, ziele: parsed.data });
  return { ok: true };
}

/** Auch beim Dazunehmen gilt die Rechtebestätigung — jedes Handbuch braucht sie. */
export async function laufDazunehmen(ziele: string[], rechteBestaetigt: boolean): Promise<FormState> {
  await wache();
  if (!rechteBestaetigt) return OHNE_RECHTE;
  const parsed = zieleSchema.safeParse(ziele);
  if (!parsed.success) return { error: "Ungültige Auswahl." };
  runner().dazunehmen(parsed.data);
  return { ok: true };
}

export async function laufEntfernen(ziel: string): Promise<FormState> {
  await wache();
  runner().entfernen(ziel);
  return { ok: true };
}

export async function laufAnhalten(): Promise<FormState> {
  await wache();
  runner().anhalten();
  return { ok: true };
}

export async function grenzeSetzen(usd: number): Promise<FormState> {
  await wache();
  if (!Number.isFinite(usd) || usd <= 0 || usd > 10_000) return { error: "Grenze muss ein Betrag über $0 sein." };
  await schreibeGrenze(Math.round(usd * 100) / 100);
  revalidatePath(PFAD);
  return { ok: true };
}
