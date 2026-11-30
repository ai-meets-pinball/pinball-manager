import { upload } from "@vercel/blob/client";
import { FOTO_FASSUNGEN, fassungMasse, fassungPfad, type FotoFassung } from "@/lib/foto";
import { FASSUNG_TYP, UPLOAD_ZWECKE, type UploadZweck } from "@/lib/upload-zweck";

/*
  Verkleinerte Fassungen eines Fotos — im BROWSER erzeugt (Canvas), nicht auf
  dem Server: so kostet es nichts, und es lässt sich lokal und in der
  E2E-Suite prüfen (Vercels Bild-Dienst läuft nur in einem Vercel-Deployment).
  Welche Fassungen es gibt und wie sie heißen, steht in lib/foto.ts.

  Nur im Browser aufrufbar (createImageBitmap, document).
*/

/** Verkleinert ein Bild auf die längste Kante `kante` (JPEG) — null, wenn es
    schon klein genug ist. Wirft, wenn der Browser das Bild nicht lesen kann. */
export async function verkleinere(quelle: Blob, kante: number): Promise<Blob | null> {
  // Dreht nach der EXIF-Angabe der Kamera (Standard „from-image").
  const bild = await createImageBitmap(quelle);
  try {
    const masse = fassungMasse(bild.width, bild.height, kante);
    if (!masse) return null;
    const canvas = document.createElement("canvas");
    canvas.width = masse.breite;
    canvas.height = masse.hoehe;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Kein Canvas verfügbar.");
    // JPEG kennt keine Transparenz — weiß statt schwarz darunter.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, masse.breite, masse.hoehe);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bild, 0, 0, masse.breite, masse.hoehe);
    return await new Promise<Blob | null>((fertig) => canvas.toBlob(fertig, FASSUNG_TYP, 0.82));
  } finally {
    bild.close();
  }
}

/*
  Erzeugt die Fassungen, die es für den Zweck gibt, und lädt sie neben das
  Original (`originalPfad` = sein Pfad im Speicher). `felder` ist dieselbe
  Nutzlast wie beim Original — die Berechtigung ist dieselbe (/api/upload).
  Wirft bei jedem Fehler; der Aufrufer entscheidet, ob das Foto auch ohne
  Fassungen gilt. Liefert, welche Fassungen wirklich hochgeladen wurden (ein
  kleines Bild bekommt keine).
*/
export async function ladeFassungen(
  zweck: UploadZweck,
  originalPfad: string,
  quelle: Blob,
  felder: Record<string, string>,
): Promise<FotoFassung[]> {
  const erzeugt: FotoFassung[] = [];
  for (const fassung of UPLOAD_ZWECKE[zweck].fassungen) {
    const bild = await verkleinere(quelle, FOTO_FASSUNGEN[fassung]);
    if (!bild) continue;
    await upload(fassungPfad(originalPfad, fassung), bild, {
      access: "public",
      handleUploadUrl: "/api/upload",
      clientPayload: JSON.stringify(felder),
      contentType: FASSUNG_TYP,
    });
    erzeugt.push(fassung);
  }
  return erzeugt;
}
