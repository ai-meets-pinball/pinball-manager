import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { getFamilie } from "@/db/queries/familie";
import { generations, knowledge, machineModels, user } from "@/db/schema";
import type { FamilienTreffer } from "@/lib/handbuch-katalog";

/*
  DB-Seite der Admin-Seite „Handbuch-Lauf": Generation und Familien-Treffer
  für alle Modelle des Katalogs — in drei Abfragen nacheinander, nicht in
  einer Salve (Supabase-Pooler, siehe Memory „DB-Pool").

  Familien-Treffer zählt JEDEN Handbuch-Fakten-Eintrag der Familie, egal von
  wem und wie sichtbar: sonst bekäme ein Modell neben Averells privatem
  Eintrag einen zweiten, öffentlichen.
*/

const familienSchluessel = (m: { id: string; opdbMachineRef: string | null }) => m.opdbMachineRef ?? m.id;

export async function ladeKatalogKontext(modelIds: string[]): Promise<{
  generation: Map<string, string>;
  treffer: Map<string, FamilienTreffer>;
}> {
  const generation = new Map<string, string>();
  const treffer = new Map<string, FamilienTreffer>();
  if (modelIds.length === 0) return { generation, treffer };

  const selbst = await db
    .select({ id: machineModels.id, opdbMachineRef: machineModels.opdbMachineRef })
    .from(machineModels)
    .where(inArray(machineModels.id, modelIds));
  const refs = [...new Set(selbst.map((m) => m.opdbMachineRef).filter((r): r is string => !!r))];

  // Alle Editionen der Familien (inkl. der Modelle selbst), mit Generation.
  const familie = await db
    .select({
      id: machineModels.id,
      opdbMachineRef: machineModels.opdbMachineRef,
      generation: generations.name,
    })
    .from(machineModels)
    .leftJoin(generations, eq(generations.id, machineModels.generationId))
    .where(
      refs.length > 0
        ? inArray(machineModels.opdbMachineRef, refs)
        : inArray(machineModels.id, modelIds),
    );
  const alleIds = [...new Set([...familie.map((m) => m.id), ...modelIds])];

  const eintraege = await db
    .select({
      modelId: knowledge.modelId,
      von: user.name,
      sichtbarkeit: knowledge.visibility,
    })
    .from(knowledge)
    .innerJoin(user, eq(user.id, knowledge.createdBy))
    .where(and(eq(knowledge.typ, "handbuch_fakten"), inArray(knowledge.modelId, alleIds)));

  const schluesselVon = new Map<string, string>();
  for (const m of [...selbst, ...familie]) schluesselVon.set(m.id, familienSchluessel(m));

  const genJeSchluessel = new Map<string, string>();
  for (const m of familie) {
    if (m.generation && !genJeSchluessel.has(familienSchluessel(m))) genJeSchluessel.set(familienSchluessel(m), m.generation);
  }
  const trefferJeSchluessel = new Map<string, FamilienTreffer>();
  for (const e of eintraege) {
    const s = e.modelId ? schluesselVon.get(e.modelId) : undefined;
    if (s && !trefferJeSchluessel.has(s)) {
      trefferJeSchluessel.set(s, { von: e.von, sichtbarkeit: e.sichtbarkeit as FamilienTreffer["sichtbarkeit"] });
    }
  }

  for (const id of modelIds) {
    const s = schluesselVon.get(id);
    if (!s) continue;
    // Eigene Generation zuerst, sonst die eines Geschwisters (Editionen sind baugleich).
    const eigene = familie.find((m) => m.id === id)?.generation;
    const g = eigene ?? genJeSchluessel.get(s);
    if (g) generation.set(id, g);
    const t = trefferJeSchluessel.get(s);
    if (t) treffer.set(id, t);
  }
  return { generation, treffer };
}

/** Für den Runner vor jedem Handbuch — live, nicht aus dem Seitenstand. */
export async function familienTreffer(modelId: string): Promise<FamilienTreffer | undefined> {
  const { ids } = await getFamilie(modelId);
  const [e] = await db
    .select({ von: user.name, sichtbarkeit: knowledge.visibility })
    .from(knowledge)
    .innerJoin(user, eq(user.id, knowledge.createdBy))
    .where(and(eq(knowledge.typ, "handbuch_fakten"), inArray(knowledge.modelId, ids)))
    .limit(1);
  return e ? { von: e.von, sichtbarkeit: e.sichtbarkeit as FamilienTreffer["sichtbarkeit"] } : undefined;
}

export async function ladeModell(modelId: string): Promise<{ hersteller: string; modell: string } | null> {
  const [m] = await db
    .select({ hersteller: machineModels.hersteller, modell: machineModels.modell })
    .from(machineModels)
    .where(eq(machineModels.id, modelId));
  return m ?? null;
}
