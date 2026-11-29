"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNotNull, isNull, lt, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { user } from "@/db/auth-schema";
import type { FormState } from "@/db/actions/form-state";
import { ladeFragen, vornameVon } from "@/db/queries/umfragen";
import { feedback, umfrageAntwortFeedback, umfrageAntworten, umfrageFragen, umfragen, umfrageTeilnahmen } from "@/db/schema";
import { sendUmfrageMail, sendUmfrageNachricht } from "@/lib/email";
import { baseUrl } from "@/lib/qr-code";
import { requireSuperAdmin } from "@/lib/session";
import {
  effektiverStatus,
  einladenSperre,
  einstellungenSchema,
  endeSpeichern,
  erinnernSperre,
  fragenSperre,
  kopiereFragen,
  loeschSperre,
  optionenAusText,
  startProbleme,
  type Einstellungen,
  type UmfrageStatus,
} from "@/lib/umfrage";
import { feedbackSchluessel, type FreitextEintrag } from "@/lib/umfrage-auswertung";
import { fragenAusVorlage, VORLAGEN } from "@/lib/umfrage-vorlagen";
import { APP_VERSION } from "@/lib/version";

/*
  Admin-Befehle für Umfragen (nur Super-Admin). Jede Entscheidung — gesperrt?
  startbereit? wer wird erinnert? — kommt aus lib/umfrage.ts; hier wird geladen,
  geprüft und geschrieben. Versand nur hier, per Knopf mit Rückfrage; Mails
  nacheinander, nie als Salve.
*/

const PFAD = "/admin/umfragen";
const neu = () => revalidatePath(PFAD, "layout");

async function ladeKopf(id: string) {
  const u = await db.query.umfragen.findFirst({ where: eq(umfragen.id, id) });
  if (!u) throw new Error("Umfrage nicht gefunden");
  return { ...u, effektiv: effektiverStatus({ status: u.status as UmfrageStatus, endetAm: u.endetAm }, new Date()) };
}

async function ladeFrageMitUmfrage(frageId: string) {
  const f = await db.query.umfrageFragen.findFirst({ where: eq(umfrageFragen.id, frageId) });
  if (!f) throw new Error("Frage nicht gefunden");
  return { frage: f, kopf: await ladeKopf(f.umfrageId) };
}

/** „Ende" aus dem Datumsfeld: der ganze Tag zählt noch. */
function endeAusDatum(d: string): Date | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T23:59:59`) : null;
}

async function fragenEinfuegen(umfrageId: string, fragen: ReturnType<typeof fragenAusVorlage>) {
  if (fragen.length === 0) return;
  await db.insert(umfrageFragen).values(
    fragen.map((f) => ({
      id: f.id,
      umfrageId,
      position: f.position,
      abschnitt: f.abschnitt,
      titel: f.titel,
      hinweis: f.hinweis,
      ausklappTitel: f.ausklappTitel,
      ausklappText: f.ausklappText,
      einstellungen: f.einstellungen,
      mitNamen: f.mitNamen,
    })),
  );
}

export async function umfrageAnlegen(vorlageKey: string | null): Promise<{ id: string }> {
  const me = await requireSuperAdmin();
  const v = vorlageKey ? VORLAGEN.find((x) => x.key === vorlageKey) : undefined;
  if (vorlageKey && !v) throw new Error("Unbekannte Vorlage");
  const [u] = await db
    .insert(umfragen)
    .values({
      titel: v?.titel ?? "Neue Umfrage",
      einleitung: v?.einleitung ?? "",
      mailBetreff: v?.mailBetreff ?? "",
      mailText: v?.mailText ?? "",
      erinnerungBetreff: v?.erinnerungBetreff ?? "",
      erinnerungText: v?.erinnerungText ?? "",
      createdBy: me.id,
    })
    .returning({ id: umfragen.id });
  if (v) await fragenEinfuegen(u.id, fragenAusVorlage(v, randomUUID));
  neu();
  return { id: u.id };
}

const kopfSchema = z.object({
  id: z.string().uuid(),
  titel: z.string().trim().min(1, "Bitte einen Titel angeben.").max(200),
  einleitung: z.string().max(2000),
  endetAm: z.string(),
  mailBetreff: z.string().max(200),
  mailText: z.string().max(5000),
  erinnerungBetreff: z.string().max(200),
  erinnerungText: z.string().max(5000),
});

/** Kopf und Texte — auch während die Umfrage läuft. Ein neues Ende in der
    Zukunft öffnet eine geschlossene Umfrage wieder (endeSpeichern). */
export async function umfrageSpeichern(_p: FormState, fd: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const p = kopfSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Ungültige Eingabe." };
  const kopf = await ladeKopf(p.data.id);
  const ende = p.data.endetAm ? endeAusDatum(p.data.endetAm) : null;
  if (p.data.endetAm && !ende) return { error: "Ungültiges Datum." };
  const ergebnis = endeSpeichern({ status: kopf.status as UmfrageStatus, gestartetAm: kopf.gestartetAm, endetAm: kopf.endetAm }, ende, new Date());
  if (!ergebnis.ok) return { error: ergebnis.grund };
  const status = ergebnis.status;
  await db
    .update(umfragen)
    .set({
      titel: p.data.titel,
      einleitung: p.data.einleitung,
      endetAm: ende,
      status,
      mailBetreff: p.data.mailBetreff,
      mailText: p.data.mailText,
      erinnerungBetreff: p.data.erinnerungBetreff,
      erinnerungText: p.data.erinnerungText,
      updatedAt: new Date(),
    })
    .where(eq(umfragen.id, p.data.id));
  neu();
  return { message: status === "laufend" && kopf.effektiv === "geschlossen" ? "Gespeichert — die Umfrage läuft wieder." : "Gespeichert." };
}

const nl = (s: FormDataEntryValue | null) =>
  String(s ?? "")
    .split(/\r?\n/)
    .map((z) => z.trim())
    .filter(Boolean);
const leerZuUndef = (s: FormDataEntryValue | null) => (String(s ?? "").trim() || undefined);
const leerZuNull = (s: FormDataEntryValue | null) => String(s ?? "").trim() || null;

/** Formularfelder des Frage-Dialogs → Einstellungen (geprüft vom Schema). */
function einstellungenAus(fd: FormData): unknown {
  const typ = String(fd.get("typ"));
  switch (typ) {
    case "einzel":
      return { typ, optionen: optionenAusText(String(fd.get("optionen") ?? "")) };
    case "mehrfach":
      return {
        typ,
        optionen: nl(fd.get("optionen")),
        max: fd.get("max") ? Number(fd.get("max")) : undefined,
        exklusiv: leerZuUndef(fd.get("exklusiv")),
        exklusivFrage: leerZuUndef(fd.get("exklusivFrage")),
        sonstiges: leerZuUndef(fd.get("sonstiges")),
      };
    case "skala":
      return {
        typ,
        von: Number(fd.get("von") ?? 0),
        bis: Number(fd.get("bis") ?? 10),
        linksText: String(fd.get("linksText") ?? ""),
        rechtsText: String(fd.get("rechtsText") ?? ""),
      };
    case "bewertung":
      return { typ, bezugFrageId: String(fd.get("bezugFrageId") ?? "") };
    case "freitext":
      return { typ, platzhalter: leerZuUndef(fd.get("platzhalter")) };
    default:
      return { typ };
  }
}

/** Neue Frage (ohne `id`) oder Änderung — nur im Entwurf. Testantworten zu
    einer geänderten Frage verfallen (im Entwurf gibt es nur Testläufe). */
export async function frageSpeichern(_p: FormState, fd: FormData): Promise<FormState> {
  await requireSuperAdmin();
  const umfrageId = String(fd.get("umfrageId") ?? "");
  const frageId = leerZuUndef(fd.get("id"));
  const kopf = await ladeKopf(umfrageId);
  const sperre = fragenSperre(kopf.effektiv);
  if (sperre) return { error: sperre };

  const titel = String(fd.get("titel") ?? "").trim();
  if (!titel) return { error: "Bitte die Frage eingeben." };
  const e = einstellungenSchema.safeParse(einstellungenAus(fd));
  if (!e.success) return { error: e.error.issues[0]?.message ?? "Die Einstellungen passen nicht." };
  const einstellungen: Einstellungen = e.data;
  if (einstellungen.typ === "bewertung") {
    const bezug = (await ladeFragen(umfrageId)).find((f) => f.id === einstellungen.bezugFrageId);
    if (!bezug || bezug.einstellungen.typ !== "mehrfach") return { error: "Bitte eine Mehrfachauswahl zum Bewerten wählen." };
  }
  const werte = {
    titel,
    abschnitt: leerZuNull(fd.get("abschnitt")),
    hinweis: leerZuNull(fd.get("hinweis")),
    ausklappTitel: leerZuNull(fd.get("ausklappTitel")),
    ausklappText: leerZuNull(fd.get("ausklappText")),
    mitNamen: fd.get("mitNamen") === "on",
    einstellungen,
  };

  if (frageId) {
    const { frage } = await ladeFrageMitUmfrage(frageId);
    if (frage.umfrageId !== umfrageId) return { error: "Frage gehört zu einer anderen Umfrage." };
    await db.update(umfrageFragen).set(werte).where(eq(umfrageFragen.id, frageId));
    await db.delete(umfrageAntworten).where(eq(umfrageAntworten.frageId, frageId));
  } else {
    const [{ hoechste }] = await db
      .select({ hoechste: max(umfrageFragen.position) })
      .from(umfrageFragen)
      .where(eq(umfrageFragen.umfrageId, umfrageId));
    await db.insert(umfrageFragen).values({ ...werte, umfrageId, position: (hoechste ?? 0) + 1 });
  }
  neu();
  return { ok: true };
}

export async function frageVerschieben(frageId: string, richtung: "hoch" | "runter"): Promise<FormState> {
  await requireSuperAdmin();
  const { frage, kopf } = await ladeFrageMitUmfrage(frageId);
  const sperre = fragenSperre(kopf.effektiv);
  if (sperre) return { error: sperre };
  const nachbar = await db.query.umfrageFragen.findFirst({
    where: and(
      eq(umfrageFragen.umfrageId, frage.umfrageId),
      richtung === "hoch" ? lt(umfrageFragen.position, frage.position) : gt(umfrageFragen.position, frage.position),
    ),
    orderBy: (f, { asc, desc }) => [richtung === "hoch" ? desc(f.position) : asc(f.position)],
  });
  if (!nachbar) return { ok: true };
  await db.update(umfrageFragen).set({ position: nachbar.position }).where(eq(umfrageFragen.id, frage.id));
  await db.update(umfrageFragen).set({ position: frage.position }).where(eq(umfrageFragen.id, nachbar.id));
  neu();
  return { ok: true };
}

export async function frageLoeschen(frageId: string): Promise<FormState> {
  await requireSuperAdmin();
  const { frage, kopf } = await ladeFrageMitUmfrage(frageId);
  const sperre = fragenSperre(kopf.effektiv) ?? loeschSperre({ ...frage, einstellungen: einstellungenSchema.parse(frage.einstellungen) }, await ladeFragen(frage.umfrageId));
  if (sperre) return { error: sperre };
  await db.delete(umfrageFragen).where(eq(umfrageFragen.id, frageId));
  await db
    .update(umfrageFragen)
    .set({ position: sql`${umfrageFragen.position} - 1` })
    .where(and(eq(umfrageFragen.umfrageId, frage.umfrageId), gt(umfrageFragen.position, frage.position)));
  neu();
  return { ok: true };
}

/** Nächste Runde: gleiche Fragen und Texte als neuer Entwurf. */
export async function umfrageKopieren(id: string): Promise<{ id: string }> {
  const me = await requireSuperAdmin();
  const kopf = await ladeKopf(id);
  const [u] = await db
    .insert(umfragen)
    .values({
      titel: `${kopf.titel} (Kopie)`,
      einleitung: kopf.einleitung,
      mailBetreff: kopf.mailBetreff,
      mailText: kopf.mailText,
      erinnerungBetreff: kopf.erinnerungBetreff,
      erinnerungText: kopf.erinnerungText,
      createdBy: me.id,
    })
    .returning({ id: umfragen.id });
  await fragenEinfuegen(u.id, kopiereFragen(await ladeFragen(id), randomUUID));
  neu();
  return { id: u.id };
}

export async function umfrageSchliessen(id: string): Promise<FormState> {
  await requireSuperAdmin();
  await db.update(umfragen).set({ status: "geschlossen", updatedAt: new Date() }).where(eq(umfragen.id, id));
  neu();
  return { message: "Umfrage geschlossen." };
}

/** Nur ein Entwurf darf weg — eine gestartete Umfrage hat Antworten anderer. */
export async function umfrageLoeschen(id: string): Promise<FormState> {
  await requireSuperAdmin();
  const kopf = await ladeKopf(id);
  if (kopf.status !== "entwurf") return { error: "Nur Entwürfe lassen sich löschen." };
  await db.delete(umfragen).where(eq(umfragen.id, id));
  neu();
  return { ok: true };
}

const link = (token: string) => `${baseUrl()}/u/${token}`;

/** Testlauf im Entwurf: Test-Teilnahme für sich selbst (anlegen oder wiederverwenden). */
export async function testlauf(umfrageId: string): Promise<{ url: string } | { error: string }> {
  const me = await requireSuperAdmin();
  const kopf = await ladeKopf(umfrageId);
  if (kopf.effektiv !== "entwurf") return { error: "Einen Testlauf gibt es nur im Entwurf." };
  const da = await db.query.umfrageTeilnahmen.findFirst({
    where: and(eq(umfrageTeilnahmen.umfrageId, umfrageId), eq(umfrageTeilnahmen.userId, me.id), eq(umfrageTeilnahmen.test, true)),
  });
  if (da) return { url: link(da.token) };
  const token = randomBytes(24).toString("hex");
  await db.insert(umfrageTeilnahmen).values({ umfrageId, userId: me.id, token, test: true });
  return { url: link(token) };
}

/** Einladen: je Person eine Teilnahme mit eigenem Link + Mail. Die erste echte
    Einladung startet die Umfrage und räumt die Testläufe weg. */
export async function einladen(umfrageId: string, userIds: string[]): Promise<FormState> {
  await requireSuperAdmin();
  const ids = z.array(z.string().min(1)).min(1, "Bitte mindestens eine Person auswählen.").max(500).safeParse(userIds);
  if (!ids.success) return { error: ids.error.issues[0]?.message ?? "Ungültige Auswahl." };
  const kopf = await ladeKopf(umfrageId);
  const sperre = einladenSperre(kopf.effektiv, startProbleme({ endetAm: kopf.endetAm }, await ladeFragen(umfrageId), new Date()));
  if (sperre) return { error: sperre };

  if (kopf.status === "entwurf") {
    await db.delete(umfrageTeilnahmen).where(and(eq(umfrageTeilnahmen.umfrageId, umfrageId), eq(umfrageTeilnahmen.test, true)));
    await db.update(umfragen).set({ status: "laufend", gestartetAm: new Date(), updatedAt: new Date() }).where(eq(umfragen.id, umfrageId));
  }

  const personen = await db
    .select({ id: user.id, name: user.name, email: user.email, vorname: user.firstName })
    .from(user)
    .where(inArray(user.id, ids.data));
  const zeilen: string[] = [];
  for (const p of personen) {
    const schon = await db.query.umfrageTeilnahmen.findFirst({
      where: and(eq(umfrageTeilnahmen.umfrageId, umfrageId), eq(umfrageTeilnahmen.userId, p.id), eq(umfrageTeilnahmen.test, false)),
    });
    if (schon) {
      zeilen.push(`${p.name} — übersprungen (schon eingeladen)`);
      continue;
    }
    const token = randomBytes(24).toString("hex");
    await db.insert(umfrageTeilnahmen).values({ umfrageId, userId: p.id, token, eingeladenAm: new Date() });
    try {
      await sendUmfrageMail(p.email, "einladung", {
        betreff: kopf.mailBetreff,
        text: kopf.mailText,
        url: link(token),
        vorname: vornameVon(p.vorname, p.name),
        endetAm: kopf.endetAm!,
      });
      zeilen.push(`${p.name} — eingeladen`);
    } catch (e) {
      console.error("[umfrage] einladung:", (e as Error).message);
      zeilen.push(`${p.name} — Teilnahme angelegt, Versand fehlgeschlagen (Erinnerung schickt den Link erneut)`);
    }
  }
  neu();
  return { message: zeilen.join("\n") };
}

/** Erinnerung an alle, die nicht fertig sind (ohne Testläufe). */
export async function erinnern(umfrageId: string): Promise<FormState> {
  await requireSuperAdmin();
  const kopf = await ladeKopf(umfrageId);
  const offen = await db
    .select({ id: umfrageTeilnahmen.id, token: umfrageTeilnahmen.token, name: user.name, email: user.email, vorname: user.firstName })
    .from(umfrageTeilnahmen)
    .innerJoin(user, eq(user.id, umfrageTeilnahmen.userId))
    .where(and(eq(umfrageTeilnahmen.umfrageId, umfrageId), eq(umfrageTeilnahmen.test, false), isNull(umfrageTeilnahmen.fertigAm)));
  const sperre = erinnernSperre(kopf.effektiv, offen.length);
  if (sperre) return { error: sperre };
  const zeilen: string[] = [];
  for (const p of offen) {
    try {
      await sendUmfrageMail(p.email, "erinnerung", {
        betreff: kopf.erinnerungBetreff,
        text: kopf.erinnerungText,
        url: link(p.token),
        vorname: vornameVon(p.vorname, p.name),
        endetAm: kopf.endetAm!,
      });
      await db.update(umfrageTeilnahmen).set({ erinnertAm: new Date() }).where(eq(umfrageTeilnahmen.id, p.id));
      zeilen.push(`${p.name} — erinnert`);
    } catch (e) {
      console.error("[umfrage] erinnerung:", (e as Error).message);
      zeilen.push(`${p.name} — Versand fehlgeschlagen`);
    }
  }
  neu();
  return { message: zeilen.join("\n") };
}

/** Testmail an die eigene Adresse — mit Beispiel-Link, ohne Teilnahme. */
export async function umfrageTestmail(umfrageId: string, art: "einladung" | "erinnerung"): Promise<FormState> {
  const me = await requireSuperAdmin();
  const kopf = await ladeKopf(umfrageId);
  try {
    await sendUmfrageMail(
      me.email,
      art,
      {
        betreff: art === "einladung" ? kopf.mailBetreff : kopf.erinnerungBetreff,
        text: art === "einladung" ? kopf.mailText : kopf.erinnerungText,
        url: `${baseUrl()}/u/BEISPIEL`,
        vorname: vornameVon(null, me.name),
        endetAm: kopf.endetAm ?? new Date(),
      },
      true,
    );
  } catch (e) {
    console.error("[umfrage] testmail:", (e as Error).message);
    return { error: "Testmail konnte nicht gesendet werden (siehe Mail-Protokoll)." };
  }
  return { message: `Testmail an ${me.email} verschickt.` };
}

const nachrichtSchema = z.object({
  betreff: z.string().trim().min(1, "Bitte einen Betreff eintragen.").max(300),
  text: z.string().trim().min(1, "Bitte einen Text eintragen.").max(20_000),
});

/** Nachricht an Teilnehmende (Einladung zum Stammtisch, Danke …): nur an
    Personen, die in DIESER Umfrage echt teilgenommen (angefangen) haben —
    wen die Seite vorschlägt, entscheidet lib/umfrage-auswertung.ts
    (nachrichtGruppen); hier wird nur nicht über diesen Kreis hinaus verschickt. */
export async function nachrichtSenden(umfrageId: string, userIds: string[], betreff: string, text: string): Promise<FormState> {
  await requireSuperAdmin();
  const ids = z.array(z.string().min(1)).min(1, "Bitte mindestens eine Person auswählen.").max(500).safeParse(userIds);
  if (!ids.success) return { error: ids.error.issues[0]?.message ?? "Ungültige Auswahl." };
  const n = nachrichtSchema.safeParse({ betreff, text });
  if (!n.success) return { error: n.error.issues[0]?.message ?? "Ungültige Nachricht." };
  const personen = await db
    .select({ name: user.name, email: user.email, vorname: user.firstName })
    .from(umfrageTeilnahmen)
    .innerJoin(user, eq(user.id, umfrageTeilnahmen.userId))
    .where(
      and(
        eq(umfrageTeilnahmen.umfrageId, umfrageId),
        eq(umfrageTeilnahmen.test, false),
        isNotNull(umfrageTeilnahmen.begonnenAm),
        inArray(umfrageTeilnahmen.userId, ids.data),
      ),
    );
  if (personen.length === 0) return { error: "Niemand aus der Auswahl hat an dieser Umfrage teilgenommen." };
  const zeilen: string[] = [];
  for (const p of personen) {
    try {
      await sendUmfrageNachricht(p.email, { ...n.data, vorname: vornameVon(p.vorname, p.name) });
      zeilen.push(`${p.name} — verschickt`);
    } catch (e) {
      console.error("[umfrage] nachricht:", (e as Error).message);
      zeilen.push(`${p.name} — Versand fehlgeschlagen`);
    }
  }
  return { message: zeilen.join("\n") };
}

/** Testmail der Nachricht an die eigene Adresse. */
export async function nachrichtTestmail(betreff: string, text: string): Promise<FormState> {
  const me = await requireSuperAdmin();
  const n = nachrichtSchema.safeParse({ betreff, text });
  if (!n.success) return { error: n.error.issues[0]?.message ?? "Ungültige Nachricht." };
  try {
    await sendUmfrageNachricht(me.email, { ...n.data, vorname: vornameVon(null, me.name) }, true);
  } catch (e) {
    console.error("[umfrage] nachricht-testmail:", (e as Error).message);
    return { error: "Testmail konnte nicht gesendet werden (siehe Mail-Protokoll)." };
  }
  return { message: `Testmail an ${me.email} verschickt.` };
}

/** Freitext aus der Auswertung als Feedback-Eintrag (Verbesserung) anlegen. */
export async function alsFeedback(antwortId: string, art: FreitextEintrag["art"], option?: string): Promise<FormState> {
  const me = await requireSuperAdmin();
  const a = await db.query.umfrageAntworten.findFirst({ where: eq(umfrageAntworten.id, antwortId) });
  if (!a) return { error: "Antwort nicht gefunden." };
  const schluessel = feedbackSchluessel(art, option);
  const schon = await db.query.umfrageAntwortFeedback.findFirst({
    where: and(eq(umfrageAntwortFeedback.antwortId, antwortId), eq(umfrageAntwortFeedback.schluessel, schluessel)),
  });
  if (schon) return { message: "Schon als Feedback angelegt." };
  const f = await db.query.umfrageFragen.findFirst({ where: eq(umfrageFragen.id, a.frageId) });
  const kopf = await ladeKopf(f!.umfrageId);
  const w = a.wert as Record<string, unknown>;
  const text = String(
    art === "freitext"
      ? w.text
      : art === "sonstiges"
        ? w.sonstiges
        : art === "grund"
          ? w.grund
          : art === "betrag"
            ? w.text
            : ((w.je as Record<string, { satz?: string }>)?.[option ?? ""]?.satz ?? ""),
  ).trim();
  if (!text) return { error: "Kein Text zu dieser Antwort." };
  const [fb] = await db
    .insert(feedback)
    .values({
      typ: "verbesserung",
      titel: text.length > 60 ? `${text.slice(0, 57)}…` : text,
      beschreibung: `${text}\n\nAus Umfrage „${kopf.titel}“, Frage „${f!.titel}“${option ? ` (${option})` : ""}.`,
      seite: `${PFAD}/${kopf.id}`,
      appVersion: APP_VERSION,
      createdBy: me.id,
    })
    .returning({ id: feedback.id });
  await db.insert(umfrageAntwortFeedback).values({ antwortId, schluessel, feedbackId: fb.id });
  neu();
  return { message: "Als Feedback angelegt." };
}
