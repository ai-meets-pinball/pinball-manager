/*
  Fotos in drei Größen. Ein hochgeladenes Foto (Fehler, Maschine, Profilbild)
  bleibt als ORIGINAL liegen; der Browser erzeugt gleich nach dem Hochladen
  zwei verkleinerte Fassungen und legt sie daneben (components/blob-upload.tsx):

    fault-images/u1/abc-XyZ.jpg          Original (oft 2–4 MB)
    fault-images/u1/abc-XyZ.mittel.jpg   1600 px — öffnet sich beim Antippen
    fault-images/u1/abc-XyZ.klein.jpg     512 px — Listen, Kacheln, Kopfzeile

  Beim Speichern prüft der Server die Fassungen und merkt sich ihre Adressen
  (lib/storage.ts, fassungenZu). Fehlt eine — altes Foto, Browser konnte nicht
  verkleinern —, zeigt die Ansicht die nächstgrößere. Diese Datei ist die reine
  Regel dazu: Namen, Maße, und welche Fassung eine Ansicht nimmt.

  Maschinenfotos sind meist gar keine Uploads, sondern Katalogbilder von OPDB
  (gemessen 11/2026: 282 von 287), gespeichert als „…-medium.jpg"
  (≈ 50–120 KB). OPDB liefert dasselbe Bild als „…-small.jpg" (≈ 15–30 KB) —
  das nimmt eine Liste.
*/

/** Längste Kante je Fassung in Pixeln. */
export const FOTO_FASSUNGEN = { klein: 512, mittel: 1600 } as const;

export type FotoFassung = keyof typeof FOTO_FASSUNGEN;

/** Pfad (oder URL) einer Fassung: die Endung des Originals weicht „.klein.jpg". */
export function fassungPfad(original: string, fassung: FotoFassung): string {
  return `${original.replace(/\.[A-Za-z0-9]+$/, "")}.${fassung}.jpg`;
}

/** Ist dieser Pfad eine Fassung — und welche? */
export function fassungVon(pfad: string): FotoFassung | null {
  const m = /\.(klein|mittel)\.jpg$/.exec(pfad);
  return m ? (m[1] as FotoFassung) : null;
}

/** Maße der Fassung, Seitenverhältnis erhalten — null, wenn das Bild schon
    höchstens so groß ist (dann lohnt keine Fassung). */
export function fassungMasse(
  breite: number,
  hoehe: number,
  kante: number,
): { breite: number; hoehe: number } | null {
  const laengste = Math.max(breite, hoehe);
  if (laengste <= kante) return null;
  const faktor = kante / laengste;
  return {
    breite: Math.max(1, Math.round(breite * faktor)),
    hoehe: Math.max(1, Math.round(hoehe * faktor)),
  };
}

const OPDB_MITTEL = /^(https:\/\/img\.opdb\.org\/.+)-medium\.jpg$/;

/** Das Foto für eine Listenzeile: die kleine Fassung, sonst bei einem
    Katalogbild die kleine von OPDB, sonst das Foto selbst. */
export function listenFoto(fotoUrl: string | null, kleinUrl?: string | null): string | null {
  if (!fotoUrl) return null;
  if (kleinUrl) return kleinUrl;
  const opdb = OPDB_MITTEL.exec(fotoUrl);
  return opdb ? `${opdb[1]}-small.jpg` : fotoUrl;
}
