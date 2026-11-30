import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";
import { db } from "@/db";
import {
  knowledge,
  machines,
  nutzungTage,
  roleAssignments,
  roles,
} from "@/db/schema";
import { heuteUtc } from "@/lib/nutzung";
import { auth } from "@/lib/auth";
import { istSchreibzugriff } from "@/lib/session-cache";
import { istSuperAdminEmail } from "@/lib/super-admins";
import { istSichererPfad } from "@/lib/safe-path";
import {
  darfClub,
  darfMaschine,
  darfWissen,
  isSuperAdmin,
  mindestens,
  type ClubRechte,
  type MaschinenRechte,
  type WissensRechte,
} from "@/lib/rechte";
import { SUPERADMIN_ROLE } from "@/lib/validators";

/*
  Das Herzstück der sichtbaren Autorisierung.

  Es gibt KEIN Row-Level-Security in der Datenbank. Jeder Zugriffspfad läuft
  bewusst durch eine dieser Funktionen, damit die Regeln im TypeScript-Code
  nachlesbar bleiben (PRD §3, §7).

  Rollenmodell: EIN Katalog (`roles`) + Zuweisungen (`role_assignments`).
  clubId = NULL → globale Rolle (z. B. superadmin); clubId gesetzt → Rolle in
  genau diesem Club. Eine club-bezogene Zuweisung IST die Mitgliedschaft.
*/

/* Bootstrap-Allowlist (siehe lib/super-admins.ts): diese Konten erhalten beim
   nächsten Request automatisch die globale superadmin-Rolle. */

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  /** Globale Rollen-Keys (clubId = NULL), z. B. ["superadmin"]. */
  roles: string[];
  /** Profil für den Avatar in der Kopfzeile — kommt mit der Session (auth.ts,
      additionalFields), damit das Layout keine eigene Abfrage braucht. */
  image?: string | null;
  imageKlein?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  initials?: string | null;
};

/** Katalog-ID zu einem Rollen-Key. Wirft, wenn die Rolle fehlt (Seed-Fehler). */
export async function roleIdByKey(key: string): Promise<string> {
  const rolle = await db.query.roles.findFirst({ where: eq(roles.key, key) });
  if (!rolle) throw new Error(`Rolle "${key}" fehlt im roles-Katalog`);
  return rolle.id;
}

/** Globale Rollen-Keys eines Nutzers. */
async function globalRoleKeys(userId: string): Promise<string[]> {
  const rows = await db
    .select({ key: roles.key })
    .from(roleAssignments)
    .innerJoin(roles, eq(roleAssignments.roleId, roles.id))
    .where(
      and(eq(roleAssignments.userId, userId), isNull(roleAssignments.clubId)),
    );
  return rows.map((r) => r.key);
}

/** Aktuell angemeldeter Nutzer (oder null). Lädt die globalen Rollen mit und
    stuft Konten aus SUPER_ADMIN_EMAILS einmalig zum Super-Admin hoch.

    `cache()`: Layout, Seite und Server Actions rufen das mehrfach je Request —
    Session und Rollen werden jetzt einmal geladen, und der Nutzungstag unten
    wird einmal statt dreimal geschrieben. */
export const getCurrentUser = cache(
  async function getCurrentUser(): Promise<SessionUser | null> {
    // In Next 16 ist headers() async — sonst liefert getSession null.
    // Ein Formular liest die Sitzung an ihrem Cookie-Cache vorbei: wer
    // schreibt, dessen Sitzung muss es JETZT noch geben (lib/session-cache.ts).
    const kopf = await headers();
    return ladeNutzer(kopf, istSchreibzugriff(kopf));
  },
);

/** Wie getCurrentUser, aber immer an der Datenbank geprüft — für API-Routen,
    die schreiben oder Kosten auslösen (Upload-Token, Handbuch auswerten). Eine
    Route trägt kein Kennzeichen wie ein Formular, deshalb ruft sie das selbst. */
export async function getCurrentUserFrisch(): Promise<SessionUser | null> {
  return ladeNutzer(await headers(), true);
}

async function ladeNutzer(kopf: Headers, frisch: boolean): Promise<SessionUser | null> {
  const sessionData = await auth.api.getSession({
    headers: kopf,
    query: { disableCookieCache: frisch },
  });
  const u = sessionData?.user;
  if (!u) return null;

  let keys = await globalRoleKeys(u.id);

  if (istSuperAdminEmail(u.email) && !keys.includes(SUPERADMIN_ROLE)) {
    await db
      .insert(roleAssignments)
      .values({ userId: u.id, roleId: await roleIdByKey(SUPERADMIN_ROLE) })
      .onConflictDoNothing();
    keys = [...keys, SUPERADMIN_ROLE];
  }

  // Aktiver Tag für die Nutzungsübersicht (/admin/nutzung): eine Zeile je
  // Nutzer und UTC-Kalendertag, idempotent über den Primärschlüssel. Best
  // effort — ein Fehler hier darf keine Seite blockieren. Per after(): die
  // Seite wartet nicht auf diesen Schreibvorgang.
  const userId = u.id;
  after(async () => {
    try {
      await db
        .insert(nutzungTage)
        .values({ userId, tag: heuteUtc() })
        .onConflictDoNothing();
    } catch (e) {
      console.error("[nutzung-tage]", (e as Error).message);
    }
  });

  return {
    id: u.id,
    name: u.name,
    email: u.email,
    roles: keys,
    image: u.image,
    imageKlein: u.imageKlein,
    firstName: u.firstName,
    lastName: u.lastName,
    initials: u.initials,
  };
}

/** Nach einer Änderung am eigenen Nutzer-Datensatz (Name, Bild) aufrufen:
    liest die Sitzung an ihrem Cache vorbei aus der Datenbank und stellt das
    Cookie neu aus (lib/session-cache.ts) — sonst zeigte die Kopfzeile bis zu
    fünf Minuten den alten Stand. Nur in Server Actions und API-Routen; eine
    Seite kann kein Cookie setzen. */
export async function sessionCacheErneuern(): Promise<void> {
  await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
}

/** Erzwingt eine Anmeldung; leitet sonst auf /login um — mit dem aktuellen
    Pfad als Rücksprungziel (?von=, gesetzt vom Proxy), damit Deep-Links wie
    gescannte QR-Ziele die Anmeldung überleben. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    const ziel = (await headers()).get("x-von");
    redirect(
      istSichererPfad(ziel)
        ? `/login?von=${encodeURIComponent(ziel)}`
        : "/login",
    );
  }
  return user;
}

/* ── Globale Rolle ────────────────────────────────────────────────────────── */

/*
  Die reinen Prädikate liegen in lib/rechte.ts (ohne db, ohne headers, dort
  direkt getestet). Hier werden sie durchgereicht, damit die bestehenden
  Aufrufer weiter aus @/lib/session importieren können — eine Definition,
  zwei Türen.
*/
export {
  isKurator,
  isSuperAdmin,
  kannKuratieren,
} from "@/lib/rechte";

/** Super-Admin erzwingen (für /admin). */
export async function requireSuperAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isSuperAdmin(user)) throw new Error("Kein Zugriff (nur Super-Admin)");
  return user;
}

/* ── Club-Rollen ──────────────────────────────────────────────────────────── */

/** Rollen-Key des Nutzers in diesem Club — oder null (= kein Mitglied).
    `cache()`: Zugriffsprüfung und Seite fragen dieselbe Rolle je Request
    mehrfach — geladen wird sie einmal. */
export const getClubRole = cache(async function getClubRole(
  userId: string,
  clubId: string,
): Promise<string | null> {
  const [row] = await db
    .select({ key: roles.key })
    .from(roleAssignments)
    .innerJoin(roles, eq(roleAssignments.roleId, roles.id))
    .where(
      and(
        eq(roleAssignments.userId, userId),
        eq(roleAssignments.clubId, clubId),
      ),
    )
    .limit(1);
  return row?.key ?? null;
});

/** Mitglied = hat irgendeine Rolle in diesem Club. */
export async function isClubMember(userId: string, clubId: string) {
  return (await getClubRole(userId, clubId)) !== null;
}

/** Owner = oberste Club-Rolle (befördert Owner, löscht den Club). */
export async function isClubOwner(userId: string, clubId: string) {
  return mindestens(await getClubRole(userId, clubId), "owner");
}

/** Manager = Owner ODER Admin (darf Mitglieder/Einladungen verwalten). */
export async function isClubManager(userId: string, clubId: string) {
  return mindestens(await getClubRole(userId, clubId), "admin");
}

/** Club-IDs, in denen der Nutzer Mitglied ist (= club-bezogene Zuweisungen).
    Liegt hier bei den übrigen Mitgliedschafts-Helfern, damit lib/sharing.ts
    sie nutzen kann, ohne db/queries.ts zu importieren — das ergäbe einen
    Import-Zyklus (queries → sharing → queries). */
export const getUserClubIds = cache(async function getUserClubIds(
  userId: string,
): Promise<string[]> {
  const rows = await db
    .select({ clubId: roleAssignments.clubId })
    .from(roleAssignments)
    .where(
      and(
        eq(roleAssignments.userId, userId),
        isNotNull(roleAssignments.clubId),
      ),
    );
  return rows.map((r) => r.clubId).filter((id): id is string => id !== null);
});

/** Anzahl der Owner eines Clubs — für die „mind. 1 Owner"-Invariante
    (istLetzterOwner in lib/rechte.ts). */
export async function countClubOwners(clubId: string) {
  const rows = await db
    .select({ id: roleAssignments.id })
    .from(roleAssignments)
    .innerJoin(roles, eq(roleAssignments.roleId, roles.id))
    .where(and(eq(roleAssignments.clubId, clubId), eq(roles.key, "owner")));
  return rows.length;
}

/**
 * LESE-Zugriff auf eine Maschine: erlaubt, wenn der Nutzer Eigentümer ist,
 * Super-Admin ist oder Mitglied des zugeordneten Clubs. Wirft sonst — die eine
 * Regel, überall wiederverwendet. Fehler und Reparaturen erben ihre
 * Autorisierung hierüber (via fault.machineId).
 *
 * `darf` trägt zusätzlich die SCHREIB-Berechtigung. Lesen und Schreiben sind
 * bewusst getrennt (requireMachineWrite prüft `darf.bearbeiten`), damit eine
 * künftige Nur-Lese-Rolle nichts verändern kann.
 */
export async function requireMachineAccess(machineId: string): Promise<{
  user: SessionUser;
  machine: typeof machines.$inferSelect;
  darf: MaschinenRechte;
}> {
  const user = await requireUser();
  const machine = await db.query.machines.findFirst({
    where: eq(machines.id, machineId),
  });
  if (!machine) notFound();

  // Eine Abfrage für die Rolle, dann entscheidet die reine Regel.
  const clubRolle = machine.clubId
    ? await getClubRole(user.id, machine.clubId)
    : null;
  const darf = darfMaschine(user, machine, clubRolle);
  if (!darf.lesen) {
    throw new Error("Kein Zugriff auf diese Maschine");
  }
  return { user, machine, darf };
}

/**
 * Zugriff auf einen Wissenseintrag. Liefert den Eintrag samt `darf` — dieselbe
 * Form wie requireMachineAccess. Ersetzt drei wortgleiche Autor-Gates in
 * db/actions/knowledge.ts, jedes mit eigenem SELECT davor.
 */
export async function requireWissenZugriff(knowledgeId: string): Promise<{
  user: SessionUser;
  eintrag: { id: string; createdBy: string };
  darf: WissensRechte;
} | null> {
  const user = await requireUser();
  const [eintrag] = await db
    .select({ id: knowledge.id, createdBy: knowledge.createdBy })
    .from(knowledge)
    .where(eq(knowledge.id, knowledgeId))
    .limit(1);
  if (!eintrag) return null;
  return { user, eintrag, darf: darfWissen(user, eintrag) };
}

/**
 * Zugriff auf einen Club samt Rolle und `darf`. Ersetzt die dreifach
 * wiederholte Owner-Eskalation in clubs.ts/invitations.ts.
 */
export async function requireClubZugriff(clubId: string): Promise<{
  user: SessionUser;
  rolle: string | null;
  darf: ClubRechte;
}> {
  const user = await requireUser();
  const rolle = await getClubRole(user.id, clubId);
  return { user, rolle, darf: darfClub(user, rolle) };
}

/** SCHREIB-Zugriff auf eine Maschine erzwingen (anlegen/ändern/löschen von
    Maschine, Fehlern, Reparaturen, Handbuch-Fakten). Lehnt reine Lesezugriffe
    ab (`darf.bearbeiten` = false). */
export async function requireMachineWrite(machineId: string) {
  const res = await requireMachineAccess(machineId);
  if (!res.darf.bearbeiten) {
    throw new Error("Nur lesender Zugriff auf diese Maschine");
  }
  return res;
}

/** Lese-Zugriff auf einen Club (für Club-Detailseiten). Super-Admins dürfen
    jeden Club lesen, sonst nur eigene Mitglieder. */
export async function requireClubMember(clubId: string) {
  const user = await requireUser();
  if (!isSuperAdmin(user) && !(await isClubMember(user.id, clubId))) {
    throw new Error("Kein Zugriff auf diesen Club");
  }
  return user;
}

/** Club-Verwaltung (Mitglieder/Einladungen): Owner, Admin oder Super-Admin. */
export async function requireClubManager(clubId: string) {
  const user = await requireUser();
  if (!isSuperAdmin(user) && !(await isClubManager(user.id, clubId))) {
    throw new Error("Nur Club-Owner/-Admins dürfen das");
  }
  return user;
}

/** Owner-Aktionen (Owner befördern, Club löschen): nur Owner oder Super-Admin. */
export async function requireClubOwner(clubId: string) {
  const user = await requireUser();
  if (!isSuperAdmin(user) && !(await isClubOwner(user.id, clubId))) {
    throw new Error("Nur Club-Owner dürfen das");
  }
  return user;
}
