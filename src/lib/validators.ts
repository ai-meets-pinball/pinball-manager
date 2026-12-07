import { z } from "zod";
import {
  CLUB_ROLES,
  validatePassword,
  MAINTENANCE_PRIORITAETEN,
  MAINTENANCE_INTERVALL_TYPEN,
} from "@/lib/konstanten";

// Die zod-freien Konstanten (lib/konstanten.ts) — hier weitergereicht, damit
// Server-Code beim gewohnten Import bleiben kann.
export * from "@/lib/konstanten";
import { BETRIEBSSTATUS } from "@/lib/betriebsstatus";

/*
  Eingabevalidierung mit zod — bewusst explizit und an einem Ort,
  damit in den Server Actions sichtbar bleibt, was erwartet wird.
*/

/** Wandelt leere Strings (aus FormData) in undefined. */
const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined));

const optionalInt = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? Number(v) : undefined))
  .pipe(z.number().int().optional());

const optionalUuid = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : undefined))
  .pipe(z.string().uuid().optional());

export const machineSchema = z.object({
  // Längenlimit bewusst: beide Felder landen als Zeile in KI-Prompts
  // (lib/prompt-sicher kappt zusätzlich) — 80 Zeichen reichen jedem Namen.
  hersteller: z.string().trim().min(1, "Hersteller ist erforderlich").max(80, "Hersteller: höchstens 80 Zeichen"),
  modell: z.string().trim().min(1, "Modell ist erforderlich").max(80, "Modell: höchstens 80 Zeichen"),
  baujahr: optionalInt,
  // <input type="date"> liefert JJJJ-MM-TT (oder leer).
  kaufdatum: optionalString.pipe(
    z.iso.date("Kaufdatum: ungültiges Datum").optional(),
  ),
  opdbRef: optionalString,
  ipdbRef: optionalString,
  clubId: optionalUuid,
});

export const faultSchema = z.object({
  beschreibung: z.string().trim().min(1, "Beschreibung ist erforderlich"),
  kategorie: optionalString,
  prioritaet: z.enum(["niedrig", "mittel", "hoch", "kritisch"]),
  status: z.enum(["offen", "quittiert", "in Arbeit", "behoben"]),
});

/** Beim Bearbeiten zusätzlich der Melder: eine Nutzer-ID oder "gast" (dann
    mit Namen). Fehlt das Feld, bleibt der Melder unverändert. */
export const faultEditSchema = faultSchema.extend({
  gemeldetVon: optionalString,
  gemeldetVonName: optionalString,
});

/** Maschinen-Betriebsstatus manuell setzen (Dashboard). Die Werte kommen aus
    lib/betriebsstatus.ts, damit Schema, Auswahlfeld und Regel nicht driften. */
export const machineStatusSchema = z.object({
  status: z.enum(BETRIEBSSTATUS),
  grund: optionalString,
});

export const repairSchema = z.object({
  faultId: optionalUuid,
  diagnose: optionalString,
  massnahme: optionalString,
  teile: optionalString,
  kosten: optionalString, // numeric → als String an Drizzle
  zeit: optionalInt,
  status: z.enum(["offen", "in Arbeit", "erledigt"]),
});

export const clubSchema = z.object({
  name: z.string().trim().min(1, "Name ist erforderlich"),
});

/* ── Feedback / Bug-Reports ───────────────────────────────────────────────── */



export const feedbackSchema = z.object({
  typ: z.enum(["fehler", "verbesserung"]),
  titel: z.string().trim().min(1, "Titel ist erforderlich"),
  beschreibung: z.string().trim().min(1, "Beschreibung ist erforderlich"),
});

/* ── Rollen & Einladungen ─────────────────────────────────────────────────── */


/** Einladung / Rollenzuweisung. Owner-Rolle wird zusätzlich in der Action geprüft
    (nur ein Owner darf zum Owner befördern). */
export const inviteSchema = z.object({
  email: z.string().trim().email("Gültige E-Mail erforderlich"),
  rolle: z.enum(CLUB_ROLES),
});

export const roleChangeSchema = z.object({
  rolle: z.enum(CLUB_ROLES),
});

/* ── WhatsApp-Benachrichtigung ────────────────────────────────────────────── */

/** Globale WhatsApp-Nummer im E.164-Format (internationale Vorwahl, 8–15
    Ziffern). Leerer Wert = Nummer löschen (globales Opt-out). Leerzeichen und
    übliche Trenner werden toleriert und entfernt; der Regex ist bewusst simpel —
    Twilio validiert beim Versand endgültig, ungültige Nummern landen sichtbar im
    whatsapp_log. */
export const whatsappNummerSchema = z.object({
  nummer: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s\-()/.]/g, ""))
    .refine((v) => v === "" || /^\+[1-9]\d{7,14}$/.test(v), {
      message: "Bitte im Format +49151… angeben (mit internationaler Vorwahl).",
    }),
});

/* ── Passwort-Policy (eine Quelle der Wahrheit, client + server) ───────────── */


/** Zod-Variante derselben Policy (für Schemas). */
export const passwordSchema = z.string().superRefine((v, ctx) => {
  const problem = validatePassword(v);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});

/*
  Phase-2-Fakten aus Handbüchern. Bewusst generische Tabellenform (Spalten +
  Zeilen), robust gegenüber unterschiedlichen Handbuch-Layouts und passend zur
  „Service-Console"-Darstellung. Es werden nur Fakten gespeichert, nie der Text.
*/


/** Eine Faktentabelle: Spaltenüberschriften + Zeilen (jede Zeile = Zellen).
    Zellen werden tolerant zu Strings gecoerct, damit eine Zahl/Null in einer
    Zelle nicht die ganze Extraktion scheitern lässt. */
export const factTableSchema = z.object({
  columns: z.array(z.coerce.string()),
  rows: z.array(z.array(z.coerce.string())),
});
export type FactTable = z.infer<typeof factTableSchema>;

/** Extraktionsergebnis: je Typ eine Tabelle (leere Tabellen = nicht vorhanden). */
export const extractSchema = z.object({
  coils: factTableSchema,
  switches: factTableSchema,
  lamps: factTableSchema,
  fuses: factTableSchema,
  parts: factTableSchema,
  rules: factTableSchema,
  screws: factTableSchema,
  rubbers: factTableSchema,
  electronics: factTableSchema,
});


/*
  Phase-3-Troubleshooting-Guide (lib/troubleshooting.ts). Wie bei den Fakten
  bewusst eine strukturierte Form statt Freitext/Markdown: ein Guide besteht aus
  Abschnitten, jeder Abschnitt aus Blöcken. Ein Block ist Fließtext, ein
  Warnhinweis oder eine Symptom-Diagnose-Tabelle. So lässt sich der Guide mit
  eigenen Komponenten (themebar, ohne Markdown-Abhängigkeit) rendern.
*/

/** Ein Baustein eines Guide-Abschnitts (discriminated union über `typ`). Zellen/
    Texte werden tolerant zu Strings gecoerct, damit eine Zahl nicht scheitert. */
export const guideBlockSchema = z.discriminatedUnion("typ", [
  z.object({ typ: z.literal("text"), text: z.coerce.string() }),
  z.object({ typ: z.literal("warnung"), text: z.coerce.string() }),
  z.object({
    typ: z.literal("tabelle"),
    titel: z.coerce.string(),
    spalten: z.array(z.coerce.string()),
    zeilen: z.array(z.array(z.coerce.string())),
  }),
]);
export type GuideBlock = z.infer<typeof guideBlockSchema>;

export const guideSectionSchema = z.object({
  titel: z.coerce.string(),
  bloecke: z.array(guideBlockSchema),
});
export type GuideSection = z.infer<typeof guideSectionSchema>;

/** Vollständiger Guide: identifizierte Plattform + Abschnitte + Quellen. */
export const troubleshootingGuideSchema = z.object({
  plattform: z.coerce.string(),
  abschnitte: z.array(guideSectionSchema),
  quellen: z.array(z.coerce.string()),
});
export type TroubleshootingGuide = z.infer<typeof troubleshootingGuideSchema>;

/* JSON-Schema für Claudes Structured Output — spiegelt die zod-Schemas oben.
   Structured Outputs verlangen additionalProperties:false und dass jede
   Eigenschaft in `required` steht; darum ist `titel` bei Tabellen Pflicht
   (leerer String, wenn ohne Titel). */
const guideBlockJsonSchema = {
  anyOf: [
    {
      type: "object",
      properties: { typ: { const: "text" }, text: { type: "string" } },
      required: ["typ", "text"],
      additionalProperties: false,
    },
    {
      type: "object",
      properties: { typ: { const: "warnung" }, text: { type: "string" } },
      required: ["typ", "text"],
      additionalProperties: false,
    },
    {
      type: "object",
      properties: {
        typ: { const: "tabelle" },
        titel: { type: "string" },
        spalten: { type: "array", items: { type: "string" } },
        zeilen: {
          type: "array",
          items: { type: "array", items: { type: "string" } },
        },
      },
      required: ["typ", "titel", "spalten", "zeilen"],
      additionalProperties: false,
    },
  ],
} as const;

export const troubleshootingGuideJsonSchema = {
  type: "object",
  properties: {
    plattform: { type: "string" },
    abschnitte: {
      type: "array",
      items: {
        type: "object",
        properties: {
          titel: { type: "string" },
          bloecke: { type: "array", items: guideBlockJsonSchema },
        },
        required: ["titel", "bloecke"],
        additionalProperties: false,
      },
    },
    quellen: { type: "array", items: { type: "string" } },
  },
  required: ["plattform", "abschnitte", "quellen"],
  additionalProperties: false,
} as const;

/* ── Wartungsplan (Phase „interaktiver Wartungsplan") ──────────────────────── */


/** Ein Wartungspunkt (Anlegen/Bearbeiten). `intervallTage` ist nur bei
    `intervallTyp = "zeit"` sinnvoll (die Action berechnet daraus die Fälligkeit). */
export const maintenanceTaskSchema = z.object({
  titel: z.string().trim().min(1, "Titel ist erforderlich"),
  kategorie: optionalString,
  bauteil: optionalString,
  taetigkeit: optionalString,
  beschreibung: optionalString,
  prioritaet: z.enum(MAINTENANCE_PRIORITAETEN),
  intervallTyp: z.enum(MAINTENANCE_INTERVALL_TYPEN),
  intervallTage: optionalInt,
  intervallText: optionalString,
});

/** Eine Erledigung (Historien-Eintrag). `datum` als yyyy-mm-dd aus dem
    Date-Input; die Action wandelt es in ein Date (leer = heute). */
export const maintenanceLogSchema = z.object({
  datum: optionalString,
  notiz: optionalString,
});

/* ── Termine (datierte Ereignisse je Gerät, mit E-Mail-Erinnerung) ─────────── */

/** Ein Termin/Ereignis: Pflicht-Titel + Datum (yyyy-mm-dd aus dem Date-Input,
    in der Action zu Date geparst). `erinnerungTageVorher` (Vorlauf; Default 7 in
    der Action) und `wiederholenMonate` (leer = einmalig) sind optional. */
export const terminSchema = z.object({
  titel: z.string().trim().min(1, "Titel ist erforderlich"),
  datum: z.string().trim().min(1, "Datum ist erforderlich"),
  notiz: optionalString,
  erinnerungTageVorher: optionalInt,
  wiederholenMonate: optionalInt,
});

/*
  Ein Dokument je Gerät: Link, Notiz oder Datei (typ). `titel` ist immer Pflicht.
  Bei einem Link ist `url` Pflicht und muss eine http(s)-URL sein (fehlt das
  Schema, stellt die Action `https://` voran, bevor validiert wird). Bei einer
  Notiz ist `notiz` Pflicht. Die Datei selbst steckt nicht in FormData-Text und
  wird in der Action geprüft (uploadDocument).
*/
export const dokumentSchema = z
  .object({
    typ: z.enum(["link", "notiz", "datei"]),
    titel: z.string().trim().min(1, "Titel ist erforderlich"),
    notiz: optionalString,
    url: optionalString,
  })
  .superRefine((d, ctx) => {
    if (d.typ === "link") {
      const ok =
        !!d.url && /^https?:\/\/[^\s.]+\.[^\s]+/i.test(d.url);
      if (!ok) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["url"],
          message: "Bitte eine gültige Web-Adresse (URL) angeben.",
        });
      }
    }
    if (d.typ === "notiz" && !d.notiz) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["notiz"],
        message: "Bitte einen Notiztext eingeben.",
      });
    }
  });

/* JSON-Schema für den KI-Import aus dem Troubleshooting-Guide (Structured
   Output erzwingt gültige Enum-Werte; `intervallTage` 0 = kein Zeitintervall,
   weil nullable-Typen im Schema unnötig Komplexität brächten). */
export const maintenanceImportJsonSchema = {
  type: "object",
  properties: {
    punkte: {
      type: "array",
      items: {
        type: "object",
        properties: {
          titel: { type: "string" },
          kategorie: { type: "string" },
          bauteil: { type: "string" },
          taetigkeit: { type: "string" },
          intervallTyp: { enum: [...MAINTENANCE_INTERVALL_TYPEN] },
          intervallTage: { type: "integer" },
          prioritaet: { enum: [...MAINTENANCE_PRIORITAETEN] },
          beschreibung: { type: "string" },
        },
        required: [
          "titel",
          "kategorie",
          "bauteil",
          "taetigkeit",
          "intervallTyp",
          "intervallTage",
          "prioritaet",
          "beschreibung",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["punkte"],
  additionalProperties: false,
} as const;

/** zod-Gegenstück zum Import-Schema (tolerant zu Strings gecoerct). */
export const maintenanceImportSchema = z.object({
  punkte: z.array(
    z.object({
      titel: z.coerce.string(),
      kategorie: z.coerce.string(),
      bauteil: z.coerce.string(),
      taetigkeit: z.coerce.string(),
      intervallTyp: z.enum(MAINTENANCE_INTERVALL_TYPEN),
      intervallTage: z.coerce.number().int(),
      prioritaet: z.enum(MAINTENANCE_PRIORITAETEN),
      beschreibung: z.coerce.string(),
    }),
  ),
});

/** Betreff und Text einer Nachricht, die der Super-Admin per Knopf verschickt
    (an Umfrage-Teilnehmende oder an alle Nutzer). */
export const nachrichtSchema = z.object({
  betreff: z.string().trim().min(1, "Bitte einen Betreff eintragen.").max(300),
  text: z.string().trim().min(1, "Bitte einen Text eintragen.").max(20_000),
});
