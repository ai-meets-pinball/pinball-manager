/*
  Konstanten und einfache Regeln OHNE zod — Rollen-Keys, Status-Listen,
  Passwort-Policy, Faktentypen und -spalten, Wartungs-Listen.

  Eigene Datei, damit Client-Komponenten sie importieren können, ohne zod ins
  Browser-Paket zu ziehen: lib/validators.ts importiert zod ganz oben, und wer
  dort nur eine Konstante holt, bekommt die ganze Bibliothek mit (≈ 64 KB
  gzip). validators.ts reicht alles von hier weiter — Server-Code kann beim
  gewohnten Import bleiben; CLIENT-Code importiert von hier.
*/

export const FEEDBACK_STATUS = [
  "offen",
  "in Arbeit",
  "erledigt",
  "zurückgestellt",
  "verworfen",
] as const;

/* Status, die einen Abschluss der Meldung bedeuten — nur bei diesen wird der
   Melder benachrichtigt (siehe feedback-core `sollBenachrichtigen`). */
export const FEEDBACK_ABSCHLUSS_STATUS = [
  "erledigt",
  "zurückgestellt",
  "verworfen",
] as const;

/* Rollen-Keys. Die Rollen selbst liegen als Daten im `roles`-Katalog (DB);
   diese Konstanten sind nur die stabilen Schlüssel, gegen die der Code prüft. */
export const CLUB_ROLES = ["owner", "admin", "member"] as const;
export type ClubRole = (typeof CLUB_ROLES)[number];

/** Globale Rolle mit Vollzugriff (scope "global" im Katalog). */
export const SUPERADMIN_ROLE = "superadmin";
/** Globale Moderations-Rolle: verbirgt geteilte Wissenseinträge für alle. */
export const KURATOR_ROLE = "kurator";

export const PASSWORD_MIN = 8;
/** Menschlich lesbarer Hinweis auf die Anforderungen (für Formulare). */
export const PASSWORD_HINT = `Mindestens ${PASSWORD_MIN} Zeichen, mit Groß- und Kleinbuchstaben sowie einer Zahl.`;

/** Prüft die Passwort-Policy. Liefert eine Fehlermeldung oder null (= ok).
    Bewusst eine simple Funktion, damit sie in Client-Formularen UND im
    Better-Auth-Before-Hook (lib/auth.ts) identisch genutzt werden kann. */
export function validatePassword(pw: unknown): string | null {
  if (typeof pw !== "string" || pw.length < PASSWORD_MIN) {
    return `Passwort muss mindestens ${PASSWORD_MIN} Zeichen lang sein.`;
  }
  if (!/[a-z]/.test(pw)) return "Passwort braucht mindestens einen Kleinbuchstaben.";
  if (!/[A-Z]/.test(pw)) return "Passwort braucht mindestens einen Großbuchstaben.";
  if (!/[0-9]/.test(pw)) return "Passwort braucht mindestens eine Zahl.";
  return null;
}

/** Die Faktentypen, die extrahiert werden (= machine_data.typ). */
export const FACT_TYPES = [
  "coils",
  "switches",
  "lamps",
  "fuses",
  "parts",
  "rules",
  "screws",
  "rubbers",
  "electronics",
] as const;
export type FactType = (typeof FACT_TYPES)[number];

/** Kanonische Spaltenüberschriften je Faktentyp — die EINE Quelle für den
    Extraktions-/Import-Prompt und den Spalten-Abgleich beim JSON-Import.
    Reihenfolge ist load-bearing: Spalte 0 = Nummer/ID, letzte = Bezeichnung;
    "Column"/"Row" (bei switches/lamps) steuern die Matrix-Ableitung im UI. */
export const FACT_COLUMNS: Record<FactType, string[]> = {
  coils: ["Sol/No", "Funktion", "Typ", "Drive Q", "Wire", "Board"],
  switches: ["Sw/No", "Column", "Row", "Typ", "Funktion"],
  lamps: ["Lamp/No", "Column", "Row", "Funktion"],
  fuses: ["Board", "Fuse", "Rating", "Schützt"],
  parts: ["Part No", "Beschreibung"],
  rules: ["Adj/No", "Beschreibung", "Bereich/Standard"],
  screws: ["Schraube", "Größe/Gewinde", "Anzahl", "Einbauort"],
  rubbers: ["Gummi", "Größe", "Anzahl", "Einbauort"],
  electronics: ["Bauteil", "Wert/Typ", "Position", "Hinweis"],
};

export const MAINTENANCE_PRIORITAETEN = [
  "niedrig",
  "mittel",
  "hoch",
  "sehr hoch",
  "kritisch",
] as const;
export const MAINTENANCE_INTERVALL_TYPEN = ["zeit", "spiele", "bedarf"] as const;
