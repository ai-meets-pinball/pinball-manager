"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { getFotosOhneFassungen, type FotoOhneFassung } from "@/db/queries/dateien";
import { faultImages, machines, user } from "@/db/schema";
import type { FotoFassung } from "@/lib/foto";
import { requireSuperAdmin } from "@/lib/session";
import { fassungenZu, storeHost } from "@/lib/storage";

/*
  Verkleinerte Fassungen NACHTRAGEN (Admin → Fotos): der Browser des
  Super-Admins hat sie gerade erzeugt und neben die Originale gelegt
  (components/fotos-nachtragen.tsx) und meldet in `erzeugt`, welche. Hier wird
  jede gemeldete Fassung geprüft (lib/storage.ts, fassungenZu — echtes JPEG,
  erlaubte Größe) und ihre Adresse eingetragen. Die Originale bleiben
  unangetastet.

  Eingetragen wird NUR, was gemeldet ist — nie, was sonst unter dem Namen
  einer Fassung im Speicher liegt. Alle Gäste teilen sich den Ordner „gast":
  wer die Adresse eines alten Gast-Fotos kennt, könnte dort eine Datei mit dem
  Namen der Fassung ablegen. Was der Admin-Lauf selbst hochlädt, überschreibt
  eine solche Datei; was er nicht hochlädt (Bild zu klein für die Fassung),
  bleibt deshalb unbeachtet.

  Ein Foto nach dem anderen: es sind wenige, und so belegt der Lauf nie mehr
  als eine Datenbank-Verbindung.
*/
export type ErzeugteFassungen = { zweck: FotoOhneFassung["zweck"]; id: string; fassungen: FotoFassung[] };

export async function fassungenNachtragen(
  erzeugt: ErzeugteFassungen[],
): Promise<{ nachgetragen: number; offen: number }> {
  await requireSuperAdmin();
  const host = storeHost();
  const fotos = (await getFotosOhneFassungen()).filter((f) => new URL(f.url).host === host);
  const gemeldet = new Map(erzeugt.map((e) => [`${e.zweck}:${e.id}`, e.fassungen]));

  let nachgetragen = 0;
  for (const foto of fotos) {
    const fassungen = gemeldet.get(`${foto.zweck}:${foto.id}`);
    if (!Array.isArray(fassungen) || !fassungen.includes("klein")) continue;
    const gefunden = await fassungenZu(foto.zweck, foto.url);
    const klein = gefunden.klein;
    const mittel = fassungen.includes("mittel") ? gefunden.mittel : null;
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
