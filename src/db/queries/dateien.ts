import { sql } from "drizzle-orm";
import { db } from "@/db";

/*
  Alle Datei-URLs, auf die irgendeine Zeile verweist — die Gegenprobe für den
  Aufräum-Job verwaister Uploads (lib/verwaiste-uploads.ts). EINE Abfrage
  (UNION) statt zwölf, damit sie nicht den Pool füllt. Lieber eine Spalte zu
  viel als eine zu wenig: was hier fehlt, würde gelöscht. Neue Spalte mit
  Datei-URL → hier ergänzen.
*/
export async function getReferenzierteDateiUrls(): Promise<Set<string>> {
  const zeilen = await db.execute<{ url: string }>(sql`
    select foto_url as url from machines where foto_url is not null
    union select foto_klein_url from machines where foto_klein_url is not null
    union select foto_mittel_url from machines where foto_mittel_url is not null
    union select url from fault_images
    union select klein_url from fault_images where klein_url is not null
    union select mittel_url from fault_images where mittel_url is not null
    union select image_klein from "user" where image_klein is not null
    union select url from machine_dokumente where url is not null
    union select screenshot_url from feedback where screenshot_url is not null
    union select image from "user" where image is not null
    union select logo_url from clubs where logo_url is not null
    union select logo_url from user_settings where logo_url is not null
  `);
  return new Set([...zeilen].map((z) => z.url));
}

export type FotoOhneFassung = {
  zweck: "fehlerfoto" | "maschinenfoto" | "avatar";
  id: string;
  url: string;
};

/*
  Hochgeladene Fotos, zu denen keine kleine Fassung verzeichnet ist (lib/foto.ts)
  — Fotos aus der Zeit vor den Fassungen, oder solche, bei denen der Browser
  nicht verkleinern konnte. Für das Nachtragen unter Admin → Fotos. Katalog-
  bilder von OPDB gehören nicht dazu; der Aufrufer filtert zusätzlich auf den
  eigenen Speicher. EINE Abfrage (UNION ALL).
*/
export async function getFotosOhneFassungen(): Promise<FotoOhneFassung[]> {
  const zeilen = await db.execute<FotoOhneFassung>(sql`
    select 'fehlerfoto' as zweck, id::text as id, url from fault_images where klein_url is null
    union all
    select 'maschinenfoto', id::text, foto_url from machines
      where foto_url is not null and foto_klein_url is null and foto_url not like 'https://img.opdb.org/%'
    union all
    select 'avatar', id, image from "user" where image is not null and image_klein is null
  `);
  return [...zeilen];
}
