import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Joystick,
  LayoutGrid,
  List as ListIcon,
  Plus,
  PowerOff,
  Printer,
  Wrench,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { ChipFilter } from "@/components/ui/chip-filter";
import { EmptyState } from "@/components/ui/empty-state";
import { List, ListRow } from "@/components/ui/list";
import { StatusBadge } from "@/components/ui/status-badge";
import { QuelleBadge } from "@/components/ui/quelle-badge";
import {
  getDueMaintenanceForMachines,
  getKommendeTermine,
  getOpenFaultsForMachines,
  getMeineMaschinen,
  getUserClubs,
} from "@/db/queries";
import { TurniermodusSchalter } from "@/components/turniermodus-schalter";
import { AutoRefresh } from "@/components/auto-refresh";
import { schwerster, type Betriebsstatus } from "@/lib/betriebsstatus";
import { modellName } from "@/lib/format";
import { tageDazwischen } from "@/lib/faelligkeit";
import { PageHeader } from "@/components/ui/page-header";
import { ViewToggle } from "@/components/ui/view-toggle";
import { ButtonLink } from "@/components/ui/button";
import { cookies } from "next/headers";
import { RememberParams } from "@/components/remember-params";
import { klebrig } from "@/lib/sticky-view";
import {
  FEHLER_SORTIERUNGEN,
  FEHLER_SORTIERUNG_LABEL,
  fehlerSortierungAusParam,
  sortiereFehler,
} from "@/lib/fehler-sortierung";
import { bereichKeys } from "@/lib/bereich";
import { mindestens } from "@/lib/rechte";
import { requireUser } from "@/lib/session";

/*
  Übersicht (Dashboard): der Einstieg über ALLE sichtbaren Maschinen hinweg —
  was steht an (fällige Wartungen), was ist kaputt (offene Fehler), plus der
  Absprung in die Verwaltung. Die Detailarbeit passiert auf der jeweiligen
  Maschinen-Seite (deep-links in den passenden Reiter).
*/
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    bereich?: string;
    scope?: string;
    ansicht?: string;
    fehlerSort?: string;
  }>;
}) {
  const user = await requireUser();
  const alleMaschinen = await getMeineMaschinen(user);
  const ids = alleMaschinen.map((m) => m.id);

  const [wartungenAlle, fehlerAlle, meineClubs, termineAlle] =
    await Promise.all([
      getDueMaintenanceForMachines(user, ids),
      getOpenFaultsForMachines(user, ids),
      getUserClubs(user.id),
      getKommendeTermine(user),
    ]);

  // Turniermodus (pro Club, geteilt): Alarm, solange ein OFFENER (unquittierter)
  // Fehler an einer Maschine eines Turnier-Clubs steht — bewusst UNABHÄNGIG vom
  // Bereichsfilter, damit man den Alarm nicht wegfiltert.
  const clubVonMaschine = new Map(alleMaschinen.map((m) => [m.id, m.clubId]));
  const turnierClubIds = new Set(
    meineClubs.filter((c) => c.turniermodus).map((c) => c.id),
  );
  const alarmFehler = fehlerAlle.filter(
    (f) =>
      f.status === "offen" &&
      turnierClubIds.has(clubVonMaschine.get(f.machineId) ?? ""),
  );
  const turnierAktiv = turnierClubIds.size > 0;
  const managedClubs = meineClubs.filter((c) => mindestens(c.rolle, "admin"));

  // Bereiche (Scopes), über die der Nutzer verfügt: „Privat" (Maschinen ohne
  // Club) plus jeder Club mit sichtbaren Maschinen. Nur wenn es MEHRERE gibt,
  // lohnt der Multi-Filter (Anforderung: „falls man selbst mehrere Optionen hat").
  const scopeKey = (clubId: string | null) => clubId ?? "privat";
  let hatPrivat = false;
  const clubNamen = new Map<string, string>();
  for (const m of alleMaschinen) {
    if (m.clubId === null) hatPrivat = true;
    else if (m.club?.name) clubNamen.set(m.clubId, m.club.name);
  }
  const scopes = [
    ...(hatPrivat ? [{ key: "privat", label: "Privat" }] : []),
    ...[...clubNamen]
      .sort((a, b) => a[1].localeCompare(b[1], "de"))
      .map(([key, label]) => ({ key, label })),
  ];

  // Auswahl aus der URL (CSV) gegen die gültigen Bereiche filtern. Leere/keine
  // Auswahl = alle Bereiche (kein Filter). Zustand lebt in der URL wie überall.
  const sp = await searchParams;
  const cookieStore = await cookies();
  const gueltig = new Set(scopes.map((s) => s.key));
  /* Bereich merken: URL gewinnt, sonst der gemerkte Cookie-Wert. Der Cookie
     heißt `bereich` und gilt für die GANZE App (path=/), damit dieselbe Wahl
     auch die Maschinenliste bedient. `?scope=` bleibt lesbar — alte Links und
     Lesezeichen sollen weiter funktionieren. "" = alle Bereiche. */
  const bereichRoh =
    sp.bereich !== undefined
      ? sp.bereich
      : sp.scope !== undefined
        ? sp.scope
        : cookieStore.get("bereich")?.value;
  const gewaehlt = bereichKeys(bereichRoh, gueltig);
  const aktiv = new Set(gewaehlt.length ? gewaehlt : scopes.map((s) => s.key));

  // Ansicht: kompakte Liste (voreingestellt) oder Karten — ebenfalls gemerkt.
  const ansicht = klebrig(
    sp.ansicht,
    cookieStore.get("dashboardView")?.value,
    (v) => v === "karten" || v === "liste",
    "liste",
  ) as "karten" | "liste";
  const kompakt = ansicht === "liste";

  // Sortierung der offenen Fehler (Feedback 09/2026): nach Priorität oder die
  // neuesten zuerst — Regel in lib/fehler-sortierung.ts, Wahl gemerkt.
  const fehlerSort = fehlerSortierungAusParam(
    klebrig(
      sp.fehlerSort,
      cookieStore.get("dashboardFehlerSort")?.value,
      (v) => (FEHLER_SORTIERUNGEN as readonly string[]).includes(v),
      "prioritaet",
    ),
  );

  // Gemeinsamer URL-Bauer: hält Bereich, Ansicht UND Fehler-Sortierung (jede
  // Änderung erhält die anderen). Volle/leere Bereichswahl und die
  // Karten-Ansicht sind der parameterfreie Normalfall.
  const href = (naechste: {
    bereich?: string[];
    ansicht?: "karten" | "liste";
    fehlerSort?: string;
  }) => {
    const bereiche = naechste.bereich ?? gewaehlt;
    const a = naechste.ansicht ?? ansicht;
    const p = new URLSearchParams();
    // Immer explizit (auch Defaults), damit jede Auswahl wieder wählbar ist;
    // "" = alle Bereiche.
    p.set(
      "bereich",
      bereiche.length && bereiche.length < scopes.length
        ? scopes
            .map((s) => s.key)
            .filter((k) => bereiche.includes(k))
            .join(",")
        : "",
    );
    p.set("ansicht", a);
    p.set("fehlerSort", naechste.fehlerSort ?? fehlerSort);
    return `/dashboard?${p.toString()}`;
  };

  const machines = alleMaschinen.filter((m) => aktiv.has(scopeKey(m.clubId)));
  const erlaubteIds = new Set(machines.map((m) => m.id));
  const wartungen = wartungenAlle.filter((w) => erlaubteIds.has(w.machineId));
  const fehler = sortiereFehler(
    fehlerAlle.filter((f) => erlaubteIds.has(f.machineId)),
    fehlerSort,
  );
  const termine = termineAlle.filter((t) => erlaubteIds.has(t.machineId));
  const termineFaellig = termine.filter(
    (t) => tageDazwischen(new Date(), t.datum) <= 0,
  ).length;

  // Bereich-Toggle: schaltet EINEN Bereich in der Auswahl an/aus.
  const toggleHref = (key: string) => {
    const cur = new Set(gewaehlt.length ? gewaehlt : scopes.map((s) => s.key));
    if (cur.has(key)) cur.delete(key);
    else cur.add(key);
    return href({ bereich: scopes.map((s) => s.key).filter((k) => cur.has(k)) });
  };

  // Pillen-Optionen für den Bereichsfilter (mit Maschinenzahl je Bereich).
  const proScope = new Map<string, number>();
  for (const m of alleMaschinen) {
    const k = scopeKey(m.clubId);
    proScope.set(k, (proScope.get(k) ?? 0) + 1);
  }
  const bereichOptionen = scopes.map((s) => ({
    key: s.key,
    label: s.label,
    count: proScope.get(s.key) ?? 0,
    href: toggleHref(s.key),
    aktiv: aktiv.has(s.key),
  }));


  const faellige = wartungen.filter((w) => w.status === "faellig");
  // Betriebsstatus über die Flotte: alles außer „spielbereit" braucht Blick.
  // Wie schwer die Gesamtlage ist, entscheidet dieselbe Ordnung wie bei der
  // einzelnen Maschine (lib/betriebsstatus.ts).
  const nichtSpielbereit = machines.filter((m) => m.status !== "spielbereit");
  // Dazu spielbereite Maschinen mit manuell gesetztem Merker („EL-Inverter
  // ersetzen, sobald Ersatz da"): ein Grund existiert nur bei manuellem Status,
  // die Automatik löscht ihn — also immer ein bewusster Hinweis.
  const statusListe = [
    ...nichtSpielbereit,
    ...machines.filter((m) => m.status === "spielbereit" && m.statusGrund),
  ];
  const ausserBetrieb =
    schwerster(nichtSpielbereit.map((m) => m.status as Betriebsstatus)) ===
    "ausser_betrieb";

  const kpis = [
    {
      href: "/machines",
      icon: Joystick,
      wert: machines.length,
      label: "Maschinen",
      tone: "",
    },
    {
      href: "#status",
      icon: PowerOff,
      wert: nichtSpielbereit.length,
      label: "nicht spielbereit",
      tone:
        nichtSpielbereit.length === 0
          ? ""
          : ausserBetrieb
            ? "text-[var(--color-danger)]"
            : "text-[var(--color-warn)]",
    },
    {
      href: "#fehler",
      icon: AlertTriangle,
      wert: fehler.length,
      label: `offene Fehler`,
      tone: fehler.length > 0 ? "text-[var(--color-warn)]" : "",
    },
    {
      href: "#wartung",
      icon: Wrench,
      wert: wartungen.length,
      label:
        faellige.length > 0
          ? `Wartungen (${faellige.length} fällig)`
          : "anstehende Wartungen",
      tone: faellige.length > 0 ? "text-[var(--color-danger)]" : "",
    },
    {
      href: "#termine",
      icon: CalendarClock,
      wert: termine.length,
      label:
        termineFaellig > 0
          ? `Termine (${termineFaellig} fällig)`
          : "anstehende Termine",
      tone: termineFaellig > 0 ? "text-[var(--color-danger)]" : "",
    },
  ] as const;

  return (
    <div className="space-y-8">
      {/* `bereich` gilt für die ganze App (Default-path "/"), damit die Wahl
          auch auf /machines gilt; die Ansicht bleibt seitenspezifisch. */}
      <RememberParams params={{ bereich: gewaehlt.join(",") }} />
      <RememberParams
        path="/dashboard"
        params={{ dashboardView: ansicht, dashboardFehlerSort: fehlerSort }}
      />
      <PageHeader
        title="Übersicht"
        actions={
          <>
            {/* Bereichs-Filter (nur bei mehreren Optionen): mehrere Bereiche
                gleichzeitig; alle aktiv = kein Filter. */}
            {scopes.length > 1 ? (
              <ChipFilter ariaLabel="Nach Bereich filtern" options={bereichOptionen} />
            ) : null}
            {/* Turniermodus (Owner/Admin): ein Knopf, fragt bei mehreren Clubs nach. */}
            <TurniermodusSchalter
              clubs={managedClubs.map((c) => ({
                id: c.id,
                name: c.name,
                turniermodus: c.turniermodus,
              }))}
            />
            {/* Karten- vs. kompakte Listenansicht für die drei Abschnitte unten. */}
            <ViewToggle
            options={[
              {
                href: href({ ansicht: "karten" }),
                label: "Kartenansicht",
                icon: <LayoutGrid size={16} />,
                active: ansicht === "karten",
              },
              {
                href: href({ ansicht: "liste" }),
                label: "Listenansicht",
                icon: <ListIcon size={16} />,
                active: ansicht === "liste",
              },
            ]}
          />
          </>
        }
      />

      {/* Erste-Schritte für neue Nutzer (0 Maschinen) — statt einer nackten Seite. */}
      {alleMaschinen.length === 0 ? (
        <section className="space-y-4 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-2)] p-6">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">
              Willkommen bei Pinball Manager
            </h2>
            <p className="text-sm text-[var(--color-muted)]">
              Erfasse deine Automaten, halte Fehler &amp; Reparaturen fest und
              plane die Wartung. So legst du los:
            </p>
          </div>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-[var(--color-muted)]">
            <li>
              <strong>Erste Maschine anlegen</strong> — Modell aus dem Katalog
              wählen (Hersteller, Baujahr und Foto kommen automatisch).
            </li>
            <li>
              An der Maschine <strong>Fehler melden</strong> und die{" "}
              <strong>Wartung</strong> planen.
            </li>
            <li>
              Optional einem <strong>Club</strong> beitreten oder einen erstellen,
              um Maschinen &amp; Wissen zu teilen.
            </li>
          </ol>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <ButtonLink href="/machines/new">
              <Plus size={16} /> Erste Maschine anlegen
            </ButtonLink>
            <Link
              href="/help"
              className="text-sm text-[var(--color-primary)] hover:underline"
            >
              Zur Hilfe
            </Link>
            <Link
              href={`/feedback?von=${encodeURIComponent("/dashboard")}`}
              className="text-sm text-[var(--color-muted)] hover:text-[var(--color-fg)]"
            >
              Problem melden
            </Link>
          </div>
        </section>
      ) : null}

      {/* Alarm: unquittierte (offene) Fehler an Turnier-Maschinen. */}
      {alarmFehler.length > 0 ? (
        <div
          className="flex items-center gap-3 rounded-[var(--radius)] border-2 border-[var(--color-danger)] px-4 py-3"
          style={{
            background: "color-mix(in srgb, var(--color-danger) 12%, transparent)",
          }}
        >
          <AlertTriangle
            size={22}
            className="shrink-0 text-[var(--color-danger)]"
          />
          <div>
            <p className="font-bold text-[var(--color-danger)]">
              Turniermodus — {alarmFehler.length} unbestätigte(r) Fehler
            </p>
            <p className="text-sm text-[var(--color-muted)]">
              Neue, noch nicht quittierte Fehler an Turnier-Maschinen. Öffne den
              Fehler und setze ihn auf „quittiert“ — dann verstummt der Alarm.
            </p>
          </div>
        </div>
      ) : null}

      {/* Im Turniermodus live nachladen, damit neue Fehler den Alarm auslösen. */}
      {turnierAktiv ? <AutoRefresh intervalMs={25000} /> : null}

      {/* KPI-Kacheln — verlinken in Verwaltung bzw. zu den Abschnitten unten. */}
      {/* Zahl groß, Label klein darunter. Es sind FÜNF Kacheln: am Desktop in
          einer Zeile, darunter zwei bzw. drei je Zeile statt 4 + Waise. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="group min-w-0">
            {/* `h-full`: die Kachel füllt die Rasterzeile, damit alle fünf
                gleich hoch sind — auch wenn ein Label zweizeilig umbricht.
                `items-start`: Icon und Zahl stehen oben bündig. */}
            <Card className="flex h-full min-w-0 items-start gap-2 p-2.5 transition-colors group-hover:border-[var(--color-primary)] sm:p-3">
              <k.icon
                size={18}
                className={`mt-0.5 hidden shrink-0 sm:block ${k.tone || "text-[var(--color-muted)]"}`}
              />
              <div className="min-w-0">
                <p className={`text-xl font-bold leading-none sm:text-2xl ${k.tone}`}>
                  {k.wert}
                </p>
                {/* Kein `truncate`: bei fünf Spalten ist die Kachel schmal,
                    „anstehende Wartungen" würde sonst abgeschnitten. Lieber
                    zweizeilig — das Grid gleicht die Höhen ohnehin an. */}
                <p className="text-xs leading-tight text-[var(--color-muted)] sm:text-sm">
                  {k.label}
                </p>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      {/* Betriebslage zuerst: nicht spielbereite Maschinen, dann spielbereite
          mit Hinweis. Zeilenform überall gleich: Gerät fett, darunter der Grund. */}
      {statusListe.length > 0 ? (
      <section id="status" className="scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold">
          Betriebsstatus &amp; Hinweise ({statusListe.length})
        </h2>
        <List empty="Alle Maschinen spielbereit." kompakt={kompakt}>
          {statusListe.map((m) => (
            <ListRow
              key={m.id}
              kompakt={kompakt}
              href={`/machines/${m.id}#status`}
              title={modellName(m)}
              subtitle={
                m.statusGrund ?? (m.club ? m.club.name : "Private Sammlung")
              }
              meta={<StatusBadge value={m.status} />}
            />
          ))}
        </List>
      </section>
      ) : null}

      {wartungen.length > 0 ? (
      <section id="wartung" className="scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold">
          Anstehende Wartungen ({wartungen.length})
        </h2>
        <List empty="Nichts fällig — alles gewartet." kompakt={kompakt}>
          {wartungen.map((w) => (
            <ListRow
              key={w.id}
              kompakt={kompakt}
              href={`/machines/${w.machineId}?bereich=wartung`}
              title={modellName(w)}
              subtitle={w.titel}
              meta={
                <>
                  <StatusBadge value={w.prioritaet} />
                  <span
                    className={`text-xs ${
                      w.status === "faellig"
                        ? "font-semibold text-[var(--color-danger)]"
                        : "text-[var(--color-muted)]"
                    }`}
                  >
                    {w.status === "faellig"
                      ? w.tageBisFaellig
                        ? `überfällig seit ${-w.tageBisFaellig} Tag(en)`
                        : "heute fällig"
                      : w.tageBisFaellig != null
                        ? `in ${w.tageBisFaellig} Tag(en)`
                        : ""}
                  </span>
                </>
              }
            />
          ))}
        </List>
      </section>
      ) : null}

      {termine.length > 0 ? (
      <section id="termine" className="scroll-mt-20 space-y-3">
        <h2 className="text-lg font-semibold">
          Anstehende Termine ({termine.length})
        </h2>
        <List empty="Keine anstehenden Termine." kompakt={kompakt}>
          {termine.map((t) => {
            const tage = tageDazwischen(new Date(), t.datum);
            return (
              <ListRow
                key={t.id}
                kompakt={kompakt}
                href={`/machines/${t.machineId}?bereich=termine`}
                title={modellName(t)}
                subtitle={`${t.titel} · ${t.datum.toLocaleDateString("de-DE")}`}
                meta={
                  <span
                    className={`whitespace-nowrap text-xs ${
                      tage <= 0
                        ? "font-semibold text-[var(--color-danger)]"
                        : "text-[var(--color-muted)]"
                    }`}
                  >
                    {tage < 0
                      ? `überfällig seit ${-tage} Tag(en)`
                      : tage === 0
                        ? "heute fällig"
                        : `in ${tage} Tag(en)`}
                  </span>
                }
              />
            );
          })}
        </List>
      </section>
      ) : null}

      {fehler.length > 0 ? (
      <section id="fehler" className="scroll-mt-20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            Offene Fehler ({fehler.length})
          </h2>
          <ChipFilter
            label="Sortierung:"
            ariaLabel="Fehler sortieren"
            options={FEHLER_SORTIERUNGEN.map((s) => ({
              key: s,
              label: FEHLER_SORTIERUNG_LABEL[s],
              href: `${href({ fehlerSort: s })}#fehler`,
              aktiv: fehlerSort === s,
            }))}
          />
          <ButtonLink
            href={`/dashboard/fehler-liste?bereich=${encodeURIComponent(gewaehlt.join(","))}`}
            variant="secondary"
            size="sm"
          >
            <Printer size={14} /> Liste drucken
          </ButtonLink>
        </div>
        <List empty="Keine offenen Fehler — läuft." kompakt={kompakt}>
          {fehler.map((f) => (
            <ListRow
              key={f.id}
              kompakt={kompakt}
              // Direkt zum Fehler (Umfrage 11/2026): der Reiter öffnet sich an
              // dieser Zeile, sie ist umrahmt.
              href={`/machines/${f.machineId}?bereich=fehler&fehler=${f.id}#fehler-${f.id}`}
              title={modellName(f)}
              subtitleWrap
              subtitle={`${f.beschreibung} · ${f.datum.toLocaleDateString("de-DE")}`}
              meta={
                <>
                  <StatusBadge value={f.status} />
                  <StatusBadge value={f.prioritaet} />
                  <QuelleBadge quelle={f.quelle} />
                </>
              }
            />
          ))}
        </List>
      </section>
      ) : null}

      {/* Alle vier Abschnitte leer: nicht wortlos aufhören, sondern es einmal
          ausdrücklich sagen. Der Leerfall wandert damit von den einzelnen
          Listen (List `empty`) eine Ebene höher auf die Seite. */}
      {alleMaschinen.length > 0 &&
      statusListe.length === 0 &&
      wartungen.length === 0 &&
      termine.length === 0 &&
      fehler.length === 0 ? (
        <EmptyState icon={CheckCircle2}>
          Alles erledigt — keine offenen Fehler, keine fälligen Wartungen, keine
          anstehenden Termine.
        </EmptyState>
      ) : null}
    </div>
  );
}
