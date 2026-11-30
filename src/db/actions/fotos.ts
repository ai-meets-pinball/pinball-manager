"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { getFotosOhneFassungen } from "@/db/queries/dateien";
import { faultImages, machines, user } from "@/db/schema";
import { requireSuperAdmin } from "@/lib/session";
import { fassungenZu, storeHost } from "@/lib/storage";

/*
  Verkleinerte Fassungen NACHTRAGEN (Admin → Fotos): der Browser des
  Super-Admins hat sie gerade erzeugt und neben die Originale gelegt
  (components/fotos-nachtragen.tsx). Hier wird für jedes Foto ohne Fassung
  nachgesehen, geprüft (lib/storage.ts, fassungenZu — echtes JPEG, erlaubte
  Größe) und die Adresse eingetragen. Die Originale bleiben unangetastet.

  Ein Foto nach dem anderen: es sind wenige, und so belegt der Lauf nie mehr
  als eine Datenbank-Verbindung.
*/
export async function fassungenNachtragen(): Promise<{ nachgetragen: number; offen: number }> {
  await requireSuperAdmin();
  const host = storeHost();
  const fotos = (await getFotosOhneFassungen()).filter((f) => new URL(f.url).host === host);

  let nachgetragen = 0;
  for (const foto of fotos) {
    const { klein, mittel } = await fassungenZu(foto.zweck, foto.url);
    if (!klein) continue;
    if (foto.zweck === "fehlerfoto") {
      await db.update(faultImages).set({ kleinUrl: klein, mittelUrl: mittel }).where(eq(faultImages.id, foto.id));
    } else if (foto.zweck === "maschinenfoto") {
      await db
        .update(machines)
        .set({ fotoKleinUrl: klein, fotoMittelUrl: mittel })
        .where(eq(machines.id, foto.id));
    } else {
      await db.update(user).set({ imageKlein: klein }).where(eq(user.id, foto.id));
    }
    nachgetragen++;
  }

  revalidatePath("/admin/fotos");
  return { nachgetragen, offen: fotos.length - nachgetragen };
}
