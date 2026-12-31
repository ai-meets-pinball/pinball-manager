/*
  Fotos eines Fehlers nachträglich ändern (Feedback Averell 12/2026): beim
  Bearbeiten kommen neue dazu, vorhandene lassen sich entfernen. Reine Regel:
  welche Zeilen fallen weg, und passt der Rest zusammen mit den neuen noch
  unter die Höchstzahl? Entfernt wird nur, was wirklich am Fehler hängt — eine
  fremde id aus dem Formular bewirkt nichts und schafft auch keinen Platz.
*/
export function pruefeFotoAenderung({
  vorhanden,
  entfernt,
  neu,
  max,
}: {
  /** ids der Fotos, die jetzt am Fehler hängen. */
  vorhanden: readonly string[];
  /** ids aus dem Formular, die weg sollen. */
  entfernt: readonly string[];
  /** Zahl der neu hochgeladenen Fotos. */
  neu: number;
  max: number;
}): { entfernen: string[] } | { error: string } {
  const entfernen = vorhanden.filter((id) => entfernt.includes(id));
  if (neu > 0 && vorhanden.length - entfernen.length + neu > max) {
    return { error: `Höchstens ${max} Fotos je Fehler.` };
  }
  return { entfernen };
}
