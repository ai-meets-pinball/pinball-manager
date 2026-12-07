/*
  Übersicht „zu welchen Modellen gibt es Handbuch-Fakten" für die öffentliche
  Seite /ergebnisse — rein. Die Abfrage liefert die Modelle, hier werden sie
  nach Generation (Board-System) geordnet.
*/

export type HandbuchModell = { generation: string | null; hersteller: string; modell: string; baujahr: number | null };

/** Modelle je Generation; Gruppen und Modelle alphabetisch, Modelle ohne
    Generation (`null`) gesammelt am Ende. */
export function nachGeneration(modelle: HandbuchModell[]): { generation: string | null; modelle: HandbuchModell[] }[] {
  const gruppen = new Map<string | null, HandbuchModell[]>();
  for (const m of modelle) gruppen.set(m.generation, [...(gruppen.get(m.generation) ?? []), m]);
  return [...gruppen]
    .map(([generation, liste]) => ({ generation, modelle: liste.sort((a, b) => a.modell.localeCompare(b.modell, "de")) }))
    .sort((a, b) => (a.generation === null ? 1 : b.generation === null ? -1 : a.generation.localeCompare(b.generation, "de")));
}
