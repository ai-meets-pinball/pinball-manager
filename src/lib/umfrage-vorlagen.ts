import type { Einstellungen, Frage } from "@/lib/umfrage";

/*
  Vorlagen für „Neue Umfrage" — eine Vorlage erzeugt einen ENTWURF, den Frank
  im Editor weiter anpasst. Die erste ist die Umfrage aus dem Prototyp vom
  2026-11-23 (Spec: docs/superpowers/specs/2026-11-23-umfragen-design.md).
  Eine Bewertung zeigt hier per Index auf ihre Bezugsfrage; beim Anlegen wird
  daraus die id.
*/

export type VorlageFrage = Omit<Frage, "id" | "position" | "einstellungen"> & {
  einstellungen: Exclude<Einstellungen, { typ: "bewertung" }> | { typ: "bewertung"; bezugIndex: number };
};

export type Vorlage = {
  key: string;
  titel: string;
  einleitung: string;
  mailBetreff: string;
  mailText: string;
  erinnerungBetreff: string;
  erinnerungText: string;
  fragen: VorlageFrage[];
};

const f = (
  titel: string,
  einstellungen: VorlageFrage["einstellungen"],
  extra: Partial<Omit<VorlageFrage, "titel" | "einstellungen">> = {},
): VorlageFrage => ({
  abschnitt: null,
  hinweis: null,
  ausklappTitel: null,
  ausklappText: null,
  mitNamen: false,
  ...extra,
  titel,
  einstellungen,
});

const einzel = (...labels: string[]) => ({ typ: "einzel" as const, optionen: labels.map((label) => ({ label })) });

export const VORLAGEN: Vorlage[] = [
  {
    key: "wie-laeufts-2026-11",
    titel: "Wie läuft's mit dem Pinball Manager?",
    einleitung: "Danke, dass du mitmachst.",
    mailBetreff: "Wie läuft's mit dem Pinball Manager? 5 Minuten für deine Meinung",
    mailText: [
      "Hallo {{vorname}},",
      "du nutzt den Pinball Manager seit ein paar Wochen — danke dafür! Bevor es mit den nächsten Funktionen weitergeht, möchte ich wissen, was dir hilft, was nervt und was fehlt.",
      "Die Umfrage hat 11 kurze Fragen, eine nach der anderen — meist reicht ein Tipp. Das dauert etwa 2 Minuten, mit ein paar Sätzen dazu etwa 5. Du kannst deine Antworten bis zum {{endet_am}} jederzeit ändern.",
      "Danke und viele Grüße\nFrank",
    ].join("\n\n"),
    erinnerungBetreff: "Erinnerung: Wie läuft's mit dem Pinball Manager?",
    erinnerungText: [
      "Hallo {{vorname}},",
      "falls du es noch nicht geschafft hast: die Umfrage zum Pinball Manager läuft noch bis zum {{endet_am}}. Meist reicht ein Tipp je Frage — etwa 2 Minuten. Was du schon beantwortet hast, ist gespeichert.",
      "Danke und viele Grüße\nFrank",
    ].join("\n\n"),
    fragen: [
      f(
        "Wofür nutzt du den Pinball Manager?",
        {
          typ: "mehrfach",
          optionen: [
            "Maschinen verwalten",
            "Fehler melden/verfolgen",
            "Reparaturen dokumentieren",
            "Wartungspläne & Termine",
            "Handbuch-Fakten nachschlagen",
            "QR-Codes/Scorecards drucken",
            "Club organisieren",
            "kaum/gar nicht",
          ],
          exklusiv: "kaum/gar nicht",
          exklusivFrage: "Was hält dich davon ab?",
        },
        { abschnitt: "Wie du ihn nutzt", hinweis: "Alles, was zutrifft." },
      ),
      f("Wie oft nutzt du ihn?", einzel("jede Woche", "jeden Monat", "seltener", "nur ausprobiert"), {
        abschnitt: "Wie du ihn nutzt",
      }),
      f("Wo nutzt du ihn meistens?", einzel("Handy an der Maschine", "am Rechner", "beides"), {
        abschnitt: "Wie du ihn nutzt",
      }),
      f(
        "Würdest du ihn einem Flipper-Freund empfehlen?",
        { typ: "skala", von: 0, bis: 10, linksText: "auf keinen Fall", rechtsText: "auf jeden Fall" },
        { abschnitt: "Wie gut er ist" },
      ),
      f(
        "Wie gut klappen deine Funktionen?",
        { typ: "bewertung", bezugIndex: 0 },
        {
          abschnitt: "Wie gut er ist",
          hinweis: "Das, was du eben angekreuzt hast. Ein Satz dazu hilft, ist aber freiwillig.",
        },
      ),
      f(
        "Was hat zuletzt genervt oder nicht geklappt?",
        { typ: "freitext", platzhalter: "Je konkreter, desto besser — welche Seite, was hast du erwartet?" },
        { abschnitt: "Wie gut er ist" },
      ),
      f("Was gefällt dir am meisten?", { typ: "freitext" }, { abschnitt: "Wie gut er ist" }),
      f(
        "Was soll als Nächstes kommen?",
        {
          typ: "mehrfach",
          optionen: [
            "Handbuch-Fakten für mehr Modelle",
            "Fehlerdiagnose per Foto",
            "Ersatzteile/Lager",
            "mehr Club-Funktionen",
            "Export/Druck",
            "offline an der Maschine",
          ],
          max: 2,
          sonstiges: "Etwas anderes? Schreib's hier hin.",
        },
        { abschnitt: "Was als Nächstes kommt", hinweis: "Bis zu zwei." },
      ),
      f(
        "Würdest du dich an den KI-Kosten beteiligen?",
        {
          typ: "einzel",
          optionen: [
            ...["0 €", "2 €", "5 €", "10 €"].map((label) => ({ label, gruppe: "monatlich" })),
            ...["10 €", "20 €", "50 €"].map((label) => ({ label, gruppe: "oder einmalig" })),
            { label: "anderer Betrag", gruppe: "oder einmalig", mitFeld: true },
          ],
        },
        {
          abschnitt: "Was als Nächstes kommt",
          hinweis:
            "KI-Fehlersuche, Handbücher umwandeln und andere KI-Hilfe in der App kosten bei jedem Durchlauf Geld — deshalb sind sie bisher dem Admin vorbehalten. Mit Beiträgen könnten wir sie für alle freischalten. Unverbindlich: es geht nur darum, ob sich das lohnt.",
          mitNamen: true,
        },
      ),
      f(
        "Hättest du Interesse an einer eigenen, selbst betriebenen Version?",
        einzel("ja, würde ich machen", "vielleicht, mit Hilfe", "nein, gehostet reicht mir"),
        {
          abschnitt: "Was als Nächstes kommt",
          hinweis:
            "Der Pinball Manager lässt sich auch selbst betreiben — mit deinen Daten auf deiner Datenbank und, wenn du magst, mit deinem eigenen KI-Schlüssel oder einem lokalen KI-Modell.",
          ausklappTitel: "Was du dafür brauchst",
          ausklappText: [
            "- einen Rechner oder Server, der dauerhaft läuft und Node.js 20 oder neuer kann — oder ein eigenes Vercel-Konto",
            "- eine Postgres-Datenbank (z. B. bei Supabase)",
            "- einen Vercel-Blob-Speicher für Fotos, Logos und Dokumente",
            "- optional E-Mail-Versand über ein Resend-Konto (für Einladungen und Passwort vergessen)",
            "- optional KI: einen eigenen Anthropic-Schlüssel (die Kosten trägst du) oder ein lokales Modell über Ollama auf eigener Hardware",
            "- etwas Übung mit der Kommandozeile (git, npm) — die Schritte stehen im README",
            "- Updates spielst du selbst ein",
          ].join("\n"),
          mitNamen: true,
        },
      ),
      f(
        "Der AI-Stammtisch geht bald weiter — möchtest du darüber informiert werden?",
        einzel("ja, gerne", "nein danke"),
        { abschnitt: "Zum Schluss", mitNamen: true },
      ),
    ],
  },
];

/** Fragen einer Vorlage als neue Fragen: ids vergeben, Bewertungen auf die id
    ihrer Bezugsfrage zeigen lassen. */
export function fragenAusVorlage(v: Vorlage, neueId: () => string): Frage[] {
  const ids = v.fragen.map(() => neueId());
  return v.fragen.map((vf, i) => ({
    ...vf,
    id: ids[i],
    position: i + 1,
    einstellungen:
      vf.einstellungen.typ === "bewertung"
        ? { typ: "bewertung", bezugFrageId: ids[vf.einstellungen.bezugIndex] }
        : vf.einstellungen,
  }));
}
