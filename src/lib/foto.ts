/*
  Welche Fassung eines Maschinenfotos eine LISTE zeigt. Fast alle Fotos sind
  Katalogbilder von OPDB (gemessen 11/2026: 282 von 287), gespeichert als
  „…-medium.jpg" (≈ 50–120 KB). OPDB liefert dasselbe Bild als „…-small.jpg"
  (≈ 15–30 KB) — für die 48–64 px einer Listenzeile reicht das. Die
  Maschinenseite zeigt weiter die mittlere Fassung.
*/

const OPDB_MITTEL = /^(https:\/\/img\.opdb\.org\/.+)-medium\.jpg$/;

export function listenFoto(fotoUrl: string | null): string | null {
  if (!fotoUrl) return null;
  const opdb = OPDB_MITTEL.exec(fotoUrl);
  return opdb ? `${opdb[1]}-small.jpg` : fotoUrl;
}
