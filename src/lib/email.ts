import { Resend } from "resend";
import { db } from "@/db";
import { mailLog } from "@/db/schema";
import { getTemplate } from "@/db/queries";
import {
  escapeHtml,
  renderPlaceholders,
  renderUmfrageNachricht,
  textToHtml,
} from "@/lib/email-templates";
import { FEEDBACK_ABSCHLUSS_SATZ } from "@/lib/feedback-status";
import { datumDE, datumISO } from "@/lib/format";

/*
  E-Mail-Versand über Resend. ALLE Sender laufen über das zentrale `sendeMail`,
  das jeden Versuch in `mail_log` protokolliert (wann, an wen, welcher Text,
  Erfolg/Fehler) — sichtbar unter /admin/mails und je Feedback in der Triage.

  RESEND_API_KEY und EMAIL_FROM kommen aus der Umgebung. Der Client wird erst
  beim Senden erzeugt, damit ein fehlender Key nicht schon beim Import knallt.
*/

const FROM =
  process.env.EMAIL_FROM ?? "Pinball Manager <onboarding@resend.dev>";

export type MailKategorie =
  | "reset_password"
  | "verify_email"
  | "change_email"
  | "invite_club"
  | "invite_platform"
  | "maintenance_reminder"
  | "termin_erinnerung"
  | "feedback_neu"
  | "feedback_status"
  | "fehler_neu"
  | "umfrage_einladung"
  | "umfrage_erinnerung"
  | "umfrage_nachricht"
  | "nutzer_nachricht";

/* Zentraler Versand: EINE Stelle spricht Resend an UND schreibt eine
   `mail_log`-Zeile. Das Protokollieren ist „best effort" — ein Log-Fehler
   (oder eine noch fehlende Tabelle) darf den Mailversand nie brechen. */
async function sendeMail(opts: {
  kategorie: MailKategorie;
  to: string | string[];
  /** Kopie-Empfänger (z. B. Super-Admins bei Feedback-Antworten). */
  cc?: string | string[];
  subject: string;
  html: string;
  /** Klartext-Zusammenfassung fürs Protokoll (Default: Betreff). */
  logText?: string;
  /** Verknüpfung für die Feedback-Inline-Historie. */
  feedbackId?: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY ist nicht gesetzt");

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from: FROM,
    to: opts.to,
    cc: opts.cc,
    subject: opts.subject,
    html: opts.html,
  });

  const alsListe = (v: string | string[]) =>
    Array.isArray(v) ? v.join(", ") : v;
  const ccVorhanden =
    opts.cc != null && (Array.isArray(opts.cc) ? opts.cc.length > 0 : true);
  try {
    await db.insert(mailLog).values({
      kategorie: opts.kategorie,
      empfaenger: ccVorhanden
        ? `${alsListe(opts.to)} · CC: ${alsListe(opts.cc!)}`
        : alsListe(opts.to),
      betreff: opts.subject,
      inhalt: opts.logText ?? null,
      feedbackId: opts.feedbackId ?? null,
      erfolg: !error,
      fehler: error ? error.message : null,
    });
  } catch (e) {
    console.error("[mail-log] konnte nicht schreiben:", e);
  }

  if (error) throw new Error(`E-Mail-Versand fehlgeschlagen: ${error.message}`);
}

export async function sendResetPasswordEmail(to: string, url: string) {
  await sendeMail({
    kategorie: "reset_password",
    to,
    subject: "Passwort zurücksetzen — Pinball Manager",
    logText: "Link zum Zurücksetzen des Passworts",
    html: `
      <div style="font-family: sans-serif; line-height: 1.5;">
        <h2>Passwort zurücksetzen</h2>
        <p>Du hast angefragt, dein Passwort zurückzusetzen. Klicke auf den Link,
           um ein neues Passwort zu vergeben:</p>
        <p>
          <a href="${url}"
             style="display:inline-block;padding:10px 18px;background:#dc2626;
                    color:#fff;text-decoration:none;border-radius:8px;">
            Passwort zurücksetzen
          </a>
        </p>
        <p style="color:#71717a;font-size:13px;">
          Wenn du das nicht warst, kannst du diese E-Mail ignorieren.
          Der Link ist nur begrenzt gültig.
        </p>
      </div>
    `,
  });
}

/** Adressbestätigung (Better Auth `emailVerification.sendVerificationEmail`).
    Wird u. a. nach einem bestätigten E-Mail-Wechsel für die neue Adresse genutzt. */
export async function sendVerifyEmail(to: string, url: string) {
  await sendeMail({
    kategorie: "verify_email",
    to,
    subject: "E-Mail-Adresse bestätigen — Pinball Manager",
    logText: "Bestätigungslink für die E-Mail-Adresse",
    html: `
      <div style="font-family: sans-serif; line-height: 1.5;">
        <h2>E-Mail-Adresse bestätigen</h2>
        <p>Bitte bestätige diese Adresse für dein Pinball-Manager-Konto:</p>
        <p>
          <a href="${url}"
             style="display:inline-block;padding:10px 18px;background:#7a1f2b;
                    color:#fff;text-decoration:none;border-radius:8px;">
            Adresse bestätigen
          </a>
        </p>
        <p style="color:#71717a;font-size:13px;">
          Wenn du das nicht warst, kannst du diese E-Mail ignorieren.
        </p>
      </div>
    `,
  });
}

/** Bestätigung eines E-Mail-Wechsels. Der Link geht an die BISHERIGE Adresse,
    damit ein fremder Zugriff die Adresse nicht still übernehmen kann. */
export async function sendChangeEmailVerification(
  to: string,
  newEmail: string,
  url: string,
) {
  await sendeMail({
    kategorie: "change_email",
    to,
    subject: "E-Mail-Adresse ändern — Pinball Manager",
    logText: `Bestätigung des Wechsels auf ${newEmail}`,
    html: `
      <div style="font-family: sans-serif; line-height: 1.5;">
        <h2>E-Mail-Adresse ändern</h2>
        <p>Es wurde beantragt, deine Adresse auf <strong>${newEmail}</strong> zu ändern.
           Bestätige die Änderung mit diesem Link:</p>
        <p>
          <a href="${url}"
             style="display:inline-block;padding:10px 18px;background:#7a1f2b;
                    color:#fff;text-decoration:none;border-radius:8px;">
            Änderung bestätigen
          </a>
        </p>
        <p style="color:#71717a;font-size:13px;">
          Wenn du das nicht warst, ignoriere diese E-Mail — es ändert sich dann nichts.
        </p>
      </div>
    `,
  });
}

/*
  Einladungsmails werden aus einer Vorlage gebaut (lib/email-templates.ts):
  Betreff + Einleitung sind im Admin editierbar, der CTA-Button mit dem Link
  und der Gültigkeitshinweis stehen FEST hier — so kann eine bearbeitete
  Vorlage den Einladungslink nicht entfernen.
*/
function invitationHtml({
  body,
  url,
  ctaLabel,
  hinweis,
  message,
}: {
  body: string;
  url: string;
  ctaLabel: string;
  hinweis: string;
  message?: string | null;
}) {
  // Persönliche Nachricht als zitierter Block — escaped, kein rohes HTML.
  const persoenlich = message?.trim()
    ? `<div style="margin:16px 0;padding:12px 14px;border-left:3px solid #7a1f2b;
                  background:#f6f4f2;color:#333;">${textToHtml(message.trim())}</div>`
    : "";

  return `
      <div style="font-family: sans-serif; line-height: 1.5;">
        ${textToHtml(body)}
        ${persoenlich}
        <p>
          <a href="${url}"
             style="display:inline-block;padding:10px 18px;background:#7a1f2b;
                    color:#fff;text-decoration:none;border-radius:8px;">
            ${ctaLabel}
          </a>
        </p>
        <p style="color:#71717a;font-size:13px;">${hinweis}</p>
      </div>
    `;
}

/** Wartungs-Erinnerung: Digest der fälligen Wartungen je Gerät an den Eigentümer.
    Wird vom täglichen Cron (app/api/cron/maintenance-reminders) verschickt. */
export async function sendMaintenanceReminderEmail(
  to: string,
  geraete: { geraet: string; id: string; punkte: string[] }[],
  baseUrl: string,
) {
  const gesamt = geraete.reduce((n, g) => n + g.punkte.length, 0);
  const bloecke = geraete
    .map(
      (g) => `
        <p style="margin:14px 0 4px;font-weight:600;">
          ${escapeHtml(g.geraet)}${
            baseUrl
              ? ` — <a href="${baseUrl}/machines/${g.id}">Wartungsplan öffnen</a>`
              : ""
          }
        </p>
        <ul style="margin:0 0 0 18px;padding:0;color:#333;">
          ${g.punkte.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}
        </ul>`,
    )
    .join("");

  await sendeMail({
    kategorie: "maintenance_reminder",
    to,
    subject: `${gesamt} fällige Wartung${gesamt === 1 ? "" : "en"} — Pinball Manager`,
    logText: `${gesamt} fällige Wartung(en) auf ${geraete.length} Gerät(en)`,
    html: `
      <div style="font-family: sans-serif; line-height: 1.5;">
        <h2>Fällige Wartungen</h2>
        <p>Für diese Geräte stehen Wartungen an:</p>
        ${bloecke}
        <p style="color:#71717a;font-size:13px;margin-top:16px;">
          Trag die erledigten Punkte im Wartungsplan des jeweiligen Geräts ein —
          dann verschiebt sich die nächste Fälligkeit automatisch.
        </p>
      </div>
    `,
  });
}

/** Termin-Erinnerung: Digest anstehender Termine je Gerät an den Eigentümer.
    Wird vom täglichen Cron (app/api/cron/termin-reminders) verschickt. */
export async function sendTerminReminderEmail(
  to: string,
  geraete: { geraet: string; id: string; punkte: string[] }[],
  baseUrl: string,
) {
  const gesamt = geraete.reduce((n, g) => n + g.punkte.length, 0);
  const bloecke = geraete
    .map(
      (g) => `
        <p style="margin:14px 0 4px;font-weight:600;">
          ${escapeHtml(g.geraet)}${
            baseUrl
              ? ` — <a href="${baseUrl}/machines/${g.id}?bereich=termine">Termine öffnen</a>`
              : ""
          }
        </p>
        <ul style="margin:0 0 0 18px;padding:0;color:#333;">
          ${g.punkte.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}
        </ul>`,
    )
    .join("");

  await sendeMail({
    kategorie: "termin_erinnerung",
    to,
    subject: `${gesamt} anstehende${gesamt === 1 ? "r Termin" : " Termine"} — Pinball Manager`,
    logText: `${gesamt} anstehende Termin(e) auf ${geraete.length} Gerät(en)`,
    html: `
      <div style="font-family: sans-serif; line-height: 1.5;">
        <h2>Anstehende Termine</h2>
        <p>Für diese Geräte stehen Termine an:</p>
        ${bloecke}
        <p style="color:#71717a;font-size:13px;margin-top:16px;">
          Erledigte Termine im jeweiligen Gerät unter „Termine" abhaken —
          wiederkehrende rücken dann automatisch weiter.
        </p>
      </div>
    `,
  });
}

/** Umfrage-Mail (Einladung oder Erinnerung) — EIN Renderer für Versand,
    Vorschau und Testmail. Betreff und Text kommen aus der Umfrage (im Admin
    editierbar, Platzhalter {{vorname}} und {{endet_am}}); Knopf und
    Link-Hinweis fest, damit ein bearbeiteter Text den Link nicht entfernt. */
export function renderUmfrageMail(o: {
  betreff: string;
  text: string;
  url: string;
  vorname: string;
  endetAm: Date;
}): { subject: string; html: string } {
  const datum = datumDE(datumISO(o.endetAm));
  const vars = { vorname: o.vorname, endet_am: datum };
  return {
    subject: renderPlaceholders(o.betreff, vars),
    html: invitationHtml({
      body: renderPlaceholders(o.text, vars),
      url: o.url,
      ctaLabel: "Zur Umfrage",
      hinweis: `Dieser Link ist persönlich und gilt nur für dich — bitte nicht weiterleiten. Er läuft am ${datum} ab.`,
    }),
  };
}

export async function sendUmfrageMail(
  to: string,
  art: "einladung" | "erinnerung",
  o: Parameters<typeof renderUmfrageMail>[0],
  test = false,
) {
  const { subject, html } = renderUmfrageMail(o);
  await sendeMail({
    kategorie: art === "einladung" ? "umfrage_einladung" : "umfrage_erinnerung",
    to,
    subject: test ? `[Test] ${subject}` : subject,
    logText: `Umfrage-${art === "einladung" ? "Einladung" : "Erinnerung"}${test ? " (Testmail)" : ""} an ${to}`,
    html,
  });
}

/** Nachricht an Teilnehmende einer Umfrage — Renderer in lib/email-templates.ts. */
export async function sendUmfrageNachricht(
  to: string,
  o: Parameters<typeof renderUmfrageNachricht>[0],
  test = false,
) {
  const { subject, html } = renderUmfrageNachricht(o);
  await sendeMail({
    kategorie: "umfrage_nachricht",
    to,
    subject: test ? `[Test] ${subject}` : subject,
    logText: `Nachricht an Umfrage-Teilnehmende${test ? " (Testmail)" : ""} an ${to}`,
    html,
  });
}

/** Nachricht an Nutzer der Plattform (Admin → Nachricht an alle) — derselbe
    Renderer wie die Nachricht an Umfrage-Teilnehmende. */
export async function sendNutzerNachricht(
  to: string,
  o: Parameters<typeof renderUmfrageNachricht>[0],
  test = false,
) {
  const { subject, html } = renderUmfrageNachricht(o);
  await sendeMail({
    kategorie: "nutzer_nachricht",
    to,
    subject: test ? `[Test] ${subject}` : subject,
    logText: `Nachricht an Nutzer${test ? " (Testmail)" : ""} an ${to}`,
    html,
  });
}

/** Plattform-Einladung (ohne Club): berechtigt zur Registrierung. */
/** Betreff + HTML der Plattform-Einladung — EIN Renderer für Versand,
    Vorschau (Einladungs-Rundmail) und Testmail. */
export async function renderPlatformInvitation(opts: {
  url: string;
  inviterName: string;
  message?: string | null;
}): Promise<{ subject: string; html: string }> {
  const vorlage = await getTemplate("invite_platform");
  const vars = { einlader: opts.inviterName };
  return {
    subject: renderPlaceholders(vorlage.subject, vars),
    html: invitationHtml({
      body: renderPlaceholders(vorlage.body, vars),
      url: opts.url,
      ctaLabel: "Konto erstellen",
      hinweis:
        "Eine Registrierung ist nur über diesen Link möglich. Er ist begrenzt gültig und gilt ausschließlich für diese E-Mail-Adresse.",
      message: opts.message,
    }),
  };
}

export async function sendPlatformInvitationEmail(
  to: string,
  url: string,
  inviterName: string,
  message?: string | null,
) {
  const { subject, html } = await renderPlatformInvitation({ url, inviterName, message });
  await sendeMail({
    kategorie: "invite_platform",
    to,
    subject,
    logText: `Plattform-Einladung von ${inviterName}`,
    html,
  });
}

/** Testmail der Einladungs-Vorlage an den Super-Admin selbst — mit
    Beispiel-Link, ohne Einladung in der DB. Protokolliert wie jede Mail. */
export async function sendPlatformInvitationTestmail(
  to: string,
  inviterName: string,
  message?: string | null,
) {
  const { subject, html } = await renderPlatformInvitation({
    url: "https://pinball-manager.silverballmania.com/register?invite=BEISPIEL",
    inviterName,
    message,
  });
  await sendeMail({
    kategorie: "invite_platform",
    to,
    subject: `[Test] ${subject}`,
    logText: `Testmail der Einladungs-Vorlage an ${to}`,
    html,
  });
}

export async function sendInvitationEmail(
  to: string,
  url: string,
  clubName: string,
  inviterName: string,
  message?: string | null,
  /** Adresse hat schon ein Konto → „anmelden" statt „registrieren" sagen. */
  kontoVorhanden = false,
) {
  const vorlage = await getTemplate("invite_club");
  const vars = { einlader: inviterName, clubname: clubName };

  await sendeMail({
    kategorie: "invite_club",
    to,
    subject: renderPlaceholders(vorlage.subject, vars),
    logText: `Einladung zu „${clubName}" von ${inviterName}`,
    html: invitationHtml({
      body: renderPlaceholders(vorlage.body, vars),
      url,
      ctaLabel: kontoVorhanden
        ? "Anmelden und Einladung annehmen"
        : "Einladung ansehen",
      hinweis: kontoVorhanden
        ? "Du hast bereits ein Konto beim Pinball Manager — melde dich mit diesem Konto an und nimm die Einladung an. Der Link ist nur begrenzt gültig."
        : "Hast du noch kein Konto, kannst du dich über den Link direkt registrieren. Der Link ist nur begrenzt gültig.",
      message,
    }),
  });
}

/** Benachrichtigung an die Super-Admins über eine neue Feedback-Meldung.
    Der Versand ist „best effort" — der Aufrufer fängt Fehler ab, damit eine
    Meldung nie am Mailversand scheitert. */
export async function sendFeedbackNotificationEmail(
  to: string[],
  meldung: {
    typ: "fehler" | "verbesserung";
    titel: string;
    beschreibung: string;
    melder: string;
    url: string;
  },
  feedbackId?: string,
) {
  if (to.length === 0) return;

  const typLabel =
    meldung.typ === "fehler" ? "Fehlermeldung" : "Verbesserungsvorschlag";

  await sendeMail({
    kategorie: "feedback_neu",
    to,
    feedbackId,
    subject: `Neue ${typLabel}: ${meldung.titel}`,
    logText: `Neue ${typLabel} „${meldung.titel}" von ${meldung.melder}`,
    html: `
      <div style="font-family: sans-serif; line-height: 1.5;">
        <h2>Neue ${typLabel}</h2>
        <p><strong>${escapeHtml(meldung.titel)}</strong> — gemeldet von ${escapeHtml(meldung.melder)}</p>
        ${textToHtml(meldung.beschreibung)}
        <p><a href="${meldung.url}">Alle Meldungen ansehen</a></p>
      </div>
    `,
  });
}

/** Benachrichtigung an den MELDER, wenn seine Meldung abgeschlossen wurde
    (erledigt/zurückgestellt/verworfen). „Best effort" wie oben — der Aufrufer
    (feedback-core) fängt Fehler ab. */
export async function sendFeedbackStatusEmail(
  to: string,
  meldung: {
    titel: string;
    status: "erledigt" | "zurückgestellt" | "verworfen";
    antwort: string | null;
    url: string;
  },
  feedbackId?: string,
  /** Super-Admins in CC (der Melder selbst wird herausgefiltert). */
  cc?: string[],
) {
  const satz = FEEDBACK_ABSCHLUSS_SATZ[meldung.status] ?? "wurde bearbeitet";
  const ccGefiltert = (cc ?? []).filter(
    (e) => e && e.toLowerCase() !== to.toLowerCase(),
  );

  await sendeMail({
    kategorie: "feedback_status",
    to,
    cc: ccGefiltert.length > 0 ? ccGefiltert : undefined,
    feedbackId,
    subject: `Deine Meldung wurde bearbeitet: ${meldung.titel}`,
    logText: `„${meldung.titel}" ${satz}${
      meldung.antwort ? ` — Antwort: ${meldung.antwort}` : ""
    }`,
    html: `
      <div style="font-family: sans-serif; line-height: 1.5;">
        <p>Deine Meldung <strong>${escapeHtml(meldung.titel)}</strong> ${escapeHtml(satz)}.</p>
        ${
          meldung.antwort
            ? `<p><strong>Antwort:</strong></p>${textToHtml(meldung.antwort)}`
            : ""
        }
        <p>Danke für deinen Hinweis!</p>
        <p><a href="${meldung.url}">Deine Meldungen ansehen</a></p>
      </div>
    `,
  });
}

/** Neuer Fehler an einer PRIVATEN Maschine → Mail an den Eigentümer. OB sie
    geht (nur privat, nur Fremd-Meldung, Sperre je Maschine), entscheidet
    lib/fehler-mail.ts; Aufrufer ist db/fehler-mail-benachrichtigung.ts, best
    effort wie die WhatsApp-Benachrichtigung. */
export async function sendNeuerFehlerEmail(
  to: string,
  fehler: {
    maschine: string;
    beschreibung: string;
    /** Anzeigename des Melders, bei Gästen „<Name> (Gast)". */
    melder: string;
    url: string;
  },
) {
  const kurz = fehler.beschreibung.trim().replace(/\s+/g, " ").slice(0, 140);
  await sendeMail({
    kategorie: "fehler_neu",
    to,
    subject: `Neuer Fehler an ${fehler.maschine} — Pinball Manager`,
    logText: `Neuer Fehler an ${fehler.maschine} von ${fehler.melder}: ${kurz}`,
    html: `
      <div style="font-family: sans-serif; line-height: 1.5;">
        <h2>Neuer Fehler an ${escapeHtml(fehler.maschine)}</h2>
        <p>Gemeldet von ${escapeHtml(fehler.melder)}:</p>
        ${textToHtml(fehler.beschreibung)}
        <p><a href="${fehler.url}">Fehler an der Maschine ansehen</a></p>
        <p style="color:#71717a;font-size:13px;margin-top:16px;">
          Du bekommst diese Mail als Eigentümer der Maschine. Weitere Meldungen
          an demselben Gerät lösen frühestens nach 30 Minuten die nächste Mail aus.
        </p>
      </div>
    `,
  });
}
