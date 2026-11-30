/*
  Session-Cache im Cookie (Better Auth `cookieCache`, lib/auth.ts): die Sitzung
  samt Nutzerprofil liegt signiert in einem zweiten Cookie, das fünf Minuten
  gilt. Solange es gilt, fragt eine Seite dafür NICHT die Datenbank — das spart
  je Seitenaufruf zwei Abfragen.

  Eine Seite (Server Component) kann das Cookie nicht selbst erneuern, nur ein
  Formular oder eine API-Route kann das. Deshalb frischt der Browser es im
  Hintergrund auf (components/session-cache.tsx), sobald es vier Minuten alt
  ist — beim nächsten Seitenwechsel, nie im Leerlauf. Jedes Auffrischen liest
  die Datenbank: ein entzogenes oder gelöschtes Konto kann also höchstens fünf
  Minuten weiter LESEN. Schreiben nicht: ein Formular (Server Action) liest die
  Sitzung immer aus der Datenbank (istSchreibzugriff). Rollen kommen ohnehin
  bei jedem Aufruf aus der Datenbank.
*/

export const SESSION_CACHE_SEKUNDEN = 300;

/** Eine Minute Abstand zum Ablauf, damit der nächste Aufruf das Cookie noch hat. */
const AUFFRISCHEN_NACH_MS = (SESSION_CACHE_SEKUNDEN - 60) * 1000;

/** Soll der Browser den Session-Cache jetzt erneuern? `zuletztMs` = null:
    Stand unbekannt (Seite frisch geladen). */
export function cacheAuffrischen(zuletztMs: number | null, jetztMs: number): boolean {
  return zuletztMs === null || jetztMs - zuletztMs >= AUFFRISCHEN_NACH_MS;
}

/** Kommt die Anfrage von einem Formular (Server Action)? Dann gilt der Cache
    nicht — Next schickt dafür den Header `next-action`. */
export function istSchreibzugriff(kopf: { has(name: string): boolean }): boolean {
  return kopf.has("next-action");
}
