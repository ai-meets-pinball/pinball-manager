"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import type { FormState } from "@/db/actions/form-state";
import { vornameVon } from "@/db/queries/umfragen";
import { sendNutzerNachricht } from "@/lib/email";
import { requireSuperAdmin } from "@/lib/session";
import { nachrichtSchema } from "@/lib/validators";

/*
  Nachricht an alle Nutzer (Admin → Nachricht an alle; nur Super-Admin). Geht
  nur an Konten mit bestätigter Adresse — wen die Seite auch schickt, hier
  wird nicht über diesen Kreis hinaus verschickt. Der Text wird nicht
  gespeichert; das Mail-Protokoll ist der Beleg.
*/

export async function nutzerNachrichtSenden(userIds: string[], betreff: string, text: string): Promise<FormState> {
  await requireSuperAdmin();
  const ids = z.array(z.string().min(1)).min(1, "Bitte mindestens eine Person auswählen.").max(2000).safeParse(userIds);
  if (!ids.success) return { error: ids.error.issues[0]?.message ?? "Ungültige Auswahl." };
  const n = nachrichtSchema.safeParse({ betreff, text });
  if (!n.success) return { error: n.error.issues[0]?.message ?? "Ungültige Nachricht." };
  const personen = await db
    .select({ name: user.name, email: user.email, vorname: user.firstName })
    .from(user)
    .where(and(eq(user.emailVerified, true), inArray(user.id, ids.data)));
  if (personen.length === 0) return { error: "Niemand aus der Auswahl hat eine bestätigte Adresse." };
  const zeilen: string[] = [];
  for (const p of personen) {
    try {
      await sendNutzerNachricht(p.email, { ...n.data, vorname: vornameVon(p.vorname, p.name) });
      zeilen.push(`${p.name} — verschickt`);
    } catch (e) {
      console.error("[nachricht] an alle:", (e as Error).message);
      zeilen.push(`${p.name} — Versand fehlgeschlagen`);
    }
  }
  return { message: zeilen.join("\n") };
}

/** Testmail der Nachricht an die eigene Adresse. */
export async function nutzerNachrichtTestmail(betreff: string, text: string): Promise<FormState> {
  const me = await requireSuperAdmin();
  const n = nachrichtSchema.safeParse({ betreff, text });
  if (!n.success) return { error: n.error.issues[0]?.message ?? "Ungültige Nachricht." };
  try {
    await sendNutzerNachricht(me.email, { ...n.data, vorname: vornameVon(null, me.name) }, true);
  } catch (e) {
    console.error("[nachricht] testmail:", (e as Error).message);
    return { error: "Testmail konnte nicht gesendet werden (siehe Mail-Protokoll)." };
  }
  return { message: `Testmail an ${me.email} verschickt.` };
}
