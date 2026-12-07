import { sortiereFehler } from "@/lib/fehler-sortierung";
import { modellName } from "@/lib/format";

/*
  Offene Fehler für die Druckliste (/dashboard/fehler-liste) — rein. Auf dem
  Papier sucht man das Gerät, nicht die Priorität: deshalb je Maschine eine
  Gruppe, Maschinen alphabetisch, darin die dringendsten Fehler zuerst.
*/
export function fehlerJeMaschine<T extends { machineId: string; hersteller: string; modell: string; prioritaet: string; datum: Date }>(
  fehler: readonly T[],
): { machineId: string; name: string; fehler: T[] }[] {
  const gruppen = new Map<string, T[]>();
  for (const f of fehler) gruppen.set(f.machineId, [...(gruppen.get(f.machineId) ?? []), f]);
  return [...gruppen]
    .map(([machineId, liste]) => ({ machineId, name: modellName(liste[0]), fehler: sortiereFehler(liste, "prioritaet") }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
}
