import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  getLetzteWartung,
  getMachineAusstattung,
  getMachineBesitzer,
  getMachineDokumente,
  getMachineFaults,
  getMachineGuides,
  getMachineKnowledge,
  getMachineTermine,
  getMaintenanceTasks,
  getModelGeneration,
  getModelGuides,
  getModelKnowledge,
  getModelTipps,
  getPlaeneFuer,
  getRepairShares,
  getShareDefaults,
  getSharedRepairsForModel,
  getUserClubs,
} from "@/db/queries";
import {
  clubs as clubsTable,
  maintenancePlans as maintenancePlansTable,
  repairs as repairsTable,
} from "@/db/schema";
import { getFamilie } from "@/db/queries/familie";
import { neueFehlerSeitGestern } from "@/lib/fehler-status";
import { aktivesBlatt, type MaschinenBlatt } from "@/lib/maschinen-blatt";
import { darfClub } from "@/lib/rechte";
import {
  getClubRole,
  getUserClubIds,
  requireMachineAccess,
} from "@/lib/session";

/*
  Alles, was die Maschinen-Detailseite anzeigt — hinter einem Aufruf.

  Vorher lud die Seite dreizehn Dinge nacheinander selbst, griff dabei zweimal
  direkt aufs ORM zu und wiederholte an vier Stellen dieselbe Regel: Wissen
  hängt am MODELL, die Maschinen-Ebene ist der Sonderfall für Geräte ohne
  Modell. Diese Regel gehört hierher, nicht in die Ansicht.

  Geladen wird in zwei Stufen: erst, was JEDES Blatt braucht (Kopf, Zähler der
  Reiter-Badges), dann nur die Daten des aktiven Blatts (`blatt`). Ein
  Reiterwechsel kostet so nicht mehr die Abfragen aller anderen Reiter. Welches
  Blatt aktiv ist, entscheidet lib/maschinen-blatt.ts.

  Invarianten, auf die sich Aufrufer verlassen dürfen:
  - Der Zugriff ist geprüft (requireMachineAccess) — wer keinen hat, kommt hier
    nicht heraus, sondern in notFound() bzw. einen Fehler.
  - Die Zähler passen zu den Listen, aus denen sie stammen.
*/

export type MachineDetail = Awaited<ReturnType<typeof getMachineDetail>>;

export async function getMachineDetail(id: string, gewuenscht?: string) {
  // Autorisierung: Eigentum ODER Club-Mitgliedschaft (kein RLS). `darf` trägt
  // die Berechtigungsstufe, damit die UI dieselben Regeln zeigt, die die
  // Server Actions durchsetzen.
  const { user, machine, darf } = await requireMachineAccess(id);

  // Keiner dieser Schritte braucht das Ergebnis eines anderen — trotzdem in
  // Vierer-Paketen statt in EINEM Promise.all: hinter dem Supabase-Pooler
  // bleiben Abfragen jenseits der zehn Treiber-Verbindungen hängen, statt zu
  // warten (siehe db/queries/nutzung.ts). Das erste Paket lädt Familie und
  // Club-ids vor; beide sind per cache() gemerkt, die Wissens- und
  // Teilen-Abfragen danach bekommen sie ohne weiteren Rundgang.
  const [club, alleFehler] = await Promise.all([
    // requireMachineAccess lädt die Maschine bereits; hier fehlt nur der
    // Club-Name, und den auch nur für Club-Maschinen.
    machine.clubId
      ? db.query.clubs
          .findFirst({
            where: eq(clubsTable.id, machine.clubId),
            columns: { name: true },
          })
          .then((c) => c ?? null)
      : null,
    getMachineFaults(id),
    machine.modelId ? getFamilie(machine.modelId) : null,
    getUserClubIds(user.id),
  ]);
  // Club-Rolle des Betrachters — für die Frage „darf er den Besitzer einladen?".
  // Schon von requireMachineAccess geladen (cache()), also keine Abfrage.
  const clubRolle = machine.clubId
    ? await getClubRole(user.id, machine.clubId)
    : null;

  const [besitzer, repairsRoh, fakten, guides] = await Promise.all([
    // Tatsächliche Besitzer (n:m — ein Gerät kann mehrere haben), rein
    // informativ, siehe Schema.
    getMachineBesitzer(id),
    // Reparaturen samt ihrer behobenen Fehler (n:m, Datenmodell Phase 3).
    db.query.repairs.findMany({
      where: eq(repairsTable.machineId, id),
      with: {
        repairFaults: { with: { fault: { columns: { beschreibung: true } } } },
      },
      orderBy: [desc(repairsTable.datum)],
    }),
    // Handbuch-Fakten und Guides sind MODELL-Wissen (Datenmodell Phase 1+2).
    // Ohne Modell fällt beides auf die Maschinen-Ebene zurück.
    machine.modelId
      ? getModelKnowledge(user, machine.modelId)
      : getMachineKnowledge(user, id),
    machine.modelId
      ? getModelGuides(user, machine.modelId)
      : getMachineGuides(user, id),
  ]);

  const [tipps, wartungsTasks, ausstattung, geraeteTermine] = await Promise.all(
    [
      // Allgemeine Tipps hängen n:m an Modellen/Generationen — ohne Modell gibt
      // es keinen Anker (Tipps sind nie maschinenbezogen).
      machine.modelId ? getModelTipps(user, machine.modelId) : [],
      getMaintenanceTasks(id),
      getMachineAusstattung(id),
      getMachineTermine(id),
    ],
  );
  const geraeteDokumente = await getMachineDokumente(id);

  // Der Guide-Reiter: für Bearbeiter immer sichtbar (Erzeugen/Importieren geht
  // auch ohne Handbuch-Fakten); Nur-Leser sehen ihn erst, wenn Inhalte existieren.
  const guideSichtbar =
    fakten.length > 0 || guides.length > 0 || darf.bearbeiten;
  const blatt = await ladeBlatt(aktivesBlatt(gewuenscht, guideSichtbar), {
    user,
    machine,
  });

  const offene = alleFehler.filter((f) => f.status !== "behoben");
  const deltaFehler = neueFehlerSeitGestern(alleFehler, new Date());

  return {
    user,
    darf,
    machine: { ...machine, club },
    // Besitzer-Liste, je Eintrag mit der Frage, ob der Betrachter ihn in den
    // Club einladen darf (Club-Maschine, E-Mail vorhanden, noch kein Konto
    // verknüpft, Betrachter ist Club-Owner/-Admin). Die Server Action prüft
    // dieselbe Regel erneut.
    besitzer: besitzer.map((b) => ({
      ...b,
      einladbar: Boolean(
        machine.clubId &&
        b.email &&
        !b.userId &&
        darfClub(user, clubRolle).verwalten,
      ),
    })),
    ausstattung,
    termine: geraeteTermine,
    dokumente: geraeteDokumente,
    fehler: {
      alle: alleFehler,
      offen: offene,
      gesamt: alleFehler.length,
      anzahlOffen: offene.length,
      anzahlKritischOffen: offene.filter((f) => f.prioritaet === "kritisch")
        .length,
      deltaSeitGestern: deltaFehler,
    },
    wartung: {
      tasks: wartungsTasks,
      anzahlFaellig: wartungsTasks.filter((t) => t.status === "faellig").length,
      anzahlBald: wartungsTasks.filter((t) => t.status === "bald").length,
    },
    wissen: {
      fakten,
      guides,
      tipps,
      guideSichtbar,
      eigenerGuide: guides.some((g) => g.autorId === user.id),
    },
    reparaturen: {
      eigene: repairsRoh.map((r) => ({
        ...r,
        faults: r.repairFaults.map((rf) => rf.fault),
      })),
    },
    // Das aktive Blatt samt dem, was NUR dieses Blatt braucht.
    blatt,
  };
}

/** Daten, die nur EIN Blatt braucht. Der Rückgabetyp ist nach `name`
    unterschieden — die Ansicht kommt an die Daten eines Blatts nur, wenn sie
    dessen Namen geprüft hat. */
async function ladeBlatt(
  name: MaschinenBlatt,
  {
    user,
    machine,
  }: Pick<Awaited<ReturnType<typeof requireMachineAccess>>, "user" | "machine">,
) {
  switch (name) {
    case "uebersicht":
      return { name, letzteWartung: await getLetzteWartung(machine.id) };
    case "reparaturen": {
      const [geteilte, meineClubs, defaults, shares] = await Promise.all([
        machine.modelId
          ? getSharedRepairsForModel(user, machine.modelId, machine.id)
          : [],
        getUserClubs(user.id),
        getShareDefaults(machine),
        getRepairShares(machine.id),
      ]);
      return { name, geteilte, meineClubs, defaults, shares };
    }
    case "wartung": {
      const [standard, meineClubs] = await Promise.all([
        // Verknüpfter Standard-Wartungsplan (oder null = eigener Plan/Kopie).
        machine.maintenancePlanId
          ? db.query.maintenancePlans
              .findFirst({
                where: eq(maintenancePlansTable.id, machine.maintenancePlanId),
                columns: { name: true },
              })
              .then((p) => p ?? null)
          : null,
        getUserClubs(user.id),
      ]);
      // Verknüpfbare Wartungspläne fürs Picker-Dropdown: eigene + die der Clubs
      // des Nutzers, gruppiert (Mehrfach-Pläne je Besitzer) — eine Abfrage.
      const alle = await getPlaeneFuer(
        user.id,
        meineClubs.map((c) => c.id),
      );
      const plaene = [
        ...alle
          .filter((p) => p.clubId === null)
          .map((p) => ({ id: p.id, name: p.name, gruppe: "Meine Pläne" })),
        ...meineClubs.flatMap((c) =>
          alle
            .filter((p) => p.clubId === c.id)
            .map((p) => ({
              id: p.id,
              name: p.name,
              gruppe: `Standard ${c.name}`,
            })),
        ),
      ];
      return { name, standard, plaene };
    }
    case "guide":
      // Generation des Modells — erlaubt einen Guide für die ganze Board-/
      // Hardware-Generation statt nur für dieses Modell.
      return {
        name,
        generation: machine.modelId
          ? await getModelGeneration(machine.modelId)
          : null,
      };
    default:
      return { name };
  }
}
