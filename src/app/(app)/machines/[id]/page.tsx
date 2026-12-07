import type { ReactNode } from "react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import Link from "next/link";
import { cookies } from "next/headers";
import {
  ArrowLeft,
  Boxes,
  ExternalLink,
  FileText,
  LayoutGrid,
  Lightbulb,
  List as ListIcon,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  Users,
} from "lucide-react";
import { FotoZoom } from "@/components/ui/foto-zoom";
import { BesitzerZeile } from "@/components/besitzer-zeile";
import { AusstattungListe } from "@/components/ausstattung-liste";
import { FaultList } from "@/components/fault-list";
import { KnowledgeFacts } from "@/components/knowledge-facts";
import { KnowledgeGuides } from "@/components/knowledge-guides";
import { KnowledgeTipps } from "@/components/knowledge-tipps";
import { MachineFaultsPreview } from "@/components/machine-faults-preview";
import {
  MachineOverview,
  type MachineKpi,
} from "@/components/machine-overview";
import { MachineTabs, type MachineTab } from "@/components/machine-tabs";
import { MaintenancePlan } from "@/components/maintenance-plan";
import { GuideErstellen } from "@/components/guide-erstellen";
import { RememberParams } from "@/components/remember-params";
import { RepairList } from "@/components/repair-list";
import { SharedRepairs } from "@/components/shared-repairs";
import { StatusSeit } from "@/components/status-seit";
import { StatusSteuerung } from "@/components/status-steuerung";
import { TerminListe } from "@/components/termin-liste";
import { WissenVorschau } from "@/components/wissen-vorschau";
import { DokumenteListe } from "@/components/dokumente-liste";
import { CountPill } from "@/components/ui/count-pill";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ViewToggle } from "@/components/ui/view-toggle";
import { deleteMachine } from "@/db/actions/machines";
import { getMachineDetail } from "@/db/machine-detail";
import { getKiZugang, getLoeschfolgen, resolvePrompt } from "@/db/queries";
import { FEHLER_FILTER, FEHLER_FILTER_LABEL } from "@/lib/fehler-status";
import { fehlerPasst } from "@/lib/fehler-suche";
import { SearchToolbar } from "@/components/ui/search-toolbar";
import { modellName, relativeZeit } from "@/lib/format";
import { tageDazwischen } from "@/lib/faelligkeit";
import { buildGuideImportPrompt } from "@/lib/import-guide";
import { loeschfrage } from "@/lib/loeschfolgen";
import { kannKuratieren } from "@/lib/session";
import { klebrig } from "@/lib/sticky-view";
import { availableProviders } from "@/lib/ai/provider";

// KI-Server-Actions dieser Route (z. B. Troubleshooting-Guide) können Minuten
// dauern → auf Vercel das Default-Timeout anheben (max. 300s auf Pro; lokal ohne
// Wirkung). Die Handbuch-Extraktion selbst läuft separat in der streamenden
// API-Route /api/machines/[id]/extract-manual.
export const maxDuration = 300;

// Die Detailseite ist in Reiter (?bereich=<Blatt>) gegliedert statt in einen langen
// Panel-Stapel — server-gerendert wie die Fehler-Status-Pills, also deep-linkbar und
// reload-fest. Die Blätter sind zweistufig gruppiert (siehe `gruppen` unten);
// „uebersicht" ist der Startreiter (Status-Dashboard).
const LEAF_LABEL = {
  uebersicht: "Übersicht",
  fehler: "Fehler",
  wartung: "Wartung",
  termine: "Termine",
  reparaturen: "Reparaturen",
  handbuch: "Handbuch",
  guide: "Guide",
  tipps: "Tipps",
  dokumente: "Dokumente",
} as const;
type Leaf = keyof typeof LEAF_LABEL;

export default async function MachineDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    faultStatus?: string;
    bereich?: string;
    ansicht?: string;
    q?: string;
    /** Der Fehler, den ein Link aus der Übersicht meint — wird hervorgehoben. */
    fehler?: string;
  }>;
}) {
  const { id } = await params;
  const { faultStatus, bereich, ansicht, q, fehler: gemeinterFehler } = await searchParams;
  // Tipps-Ansicht (karten | liste): URL gewinnt, sonst Cookie, sonst Karten —
  // dasselbe klebrige Muster wie die Nutzerliste im Admin.
  const tippsAnsicht = klebrig(
    ansicht,
    (await cookies()).get("tippsView")?.value,
    (v) => v === "karten" || v === "liste",
    "karten",
  ) as "karten" | "liste";
  // Laden UND Autorisierung liegen im Modul: was hier ankommt, ist freigegeben,
  // und die Zähler passen zu den Listen. `darf` trägt die Berechtigungsstufe,
  // damit die UI dieselben Regeln zeigt, die die Server Actions durchsetzen.
  const {
    user: currentUser,
    darf,
    machine,
    besitzer,
    ausstattung,
    fehler,
    wartung,
    termine,
    dokumente,
    wissen,
    reparaturen,
    blatt,
  } = await getMachineDetail(
    id,
    // Fallback: Fehler bei aktivem Fehlerfilter (alte ?faultStatus=-Deep-Links).
    bereich ?? (faultStatus ? "fehler" : undefined),
  );

  // Nur wer löschen darf, sieht den Knopf — nur dann lohnt die Frage, was
  // andere dabei verlieren (Freigaben, maschinengebundenes Wissen).
  const loeschfolgen = darf.loeschen ? await getLoeschfolgen(machine.id) : null;

  // Die Ansicht benutzt weiterhin die gewohnten Namen.
  const alleFehler = fehler.alle;
  const offeneFehler = fehler.offen;
  const fehlerGesamt = fehler.gesamt;
  const fehlerOffen = fehler.anzahlOffen;
  const fehlerKritischOffen = fehler.anzahlKritischOffen;
  const deltaFehler = fehler.deltaSeitGestern;
  // Nur die Übersicht zeigt die letzte Wartung (KPI-Karte).
  const letzteWartung =
    blatt.name === "uebersicht" ? blatt.letzteWartung : null;
  const wartungsTasks = wartung.tasks;
  const wartungFaellig = wartung.anzahlFaellig;
  const wartungBald = wartung.anzahlBald;
  const knowledgeFacts = wissen.fakten;
  const guides = wissen.guides;
  const tipps = wissen.tipps;
  const eigenerGuide = wissen.eigenerGuide;
  const machineRepairs = reparaturen.eigene;
  // Termine: Anzahl fälliger/überfälliger (heute oder früher) fürs Reiter-Badge.
  const termineFaellig = termine.filter(
    (t) => tageDazwischen(new Date(), t.datum) <= 0,
  ).length;

  // Optionaler Statusfilter für Fehler (PRD §4.2: „offene Fehler je Maschine").
  // Die angezeigte Liste wird in-memory gefiltert, damit die Zähler oben
  // unabhängig vom Filter stimmen.
  const aktiverFilter =
    faultStatus && faultStatus !== "alle" ? faultStatus : undefined;
  // Dazu die Suche über Symptom + Lösungen (lib/fehler-suche.ts), ebenfalls
  // in-memory — die Fehler einer Maschine sind ohnehin vollständig geladen.
  const fehlerSuche = q?.trim() ?? "";
  const machineFaults = alleFehler.filter(
    (f) =>
      (!aktiverFilter || f.status === aktiverFilter) &&
      fehlerPasst(f, fehlerSuche),
  );

  // Kopierbarer Guide-Import-Prompt mit dem AUFGELÖSTEN System-Prompt
  // (Registry/Override), damit die Kopiervorlage denselben Text nutzt wie die
  // KI-Generierung. Nur für Bearbeiter (der Import-Block ist nur dort sichtbar)
  // und nur auf dem Guide-Reiter.
  const guideImportPrompt =
    blatt.name === "guide" && darf.bearbeiten
    ? buildGuideImportPrompt(
        machine,
        (
          await resolvePrompt("guide_system", {
            hersteller: machine.hersteller,
            generationId: blatt.generation?.id ?? null,
            vars: {
              hersteller: machine.hersteller,
              modell: machine.modell,
              baujahr: machine.baujahr ? String(machine.baujahr) : "unbekannt",
            },
          })
        ).text,
      )
    : null;

  // KI-Funktionen: welche Anbieter stehen zur Wahl? Sind beide verfügbar (lokales
  // Ollama UND Claude), darf der Nutzer je Aktion bewusst wählen. Ohne zentralen
  // Anthropic-Key blendet der Claude-Weg ein ephemeres BYO-Feld ein (nur für den
  // Request, nicht gespeichert).
  const kiProviders = availableProviders();
  const kiCentralKey = Boolean(process.env.ANTHROPIC_API_KEY);
  // Wer darf KI IN DER APP auslösen? Die Generierung (Handbuch, Guide,
  // Wartungspunkte) ist dem Betreiber vorbehalten — für alle anderen ist der
  // Prompt-Weg der Weg (lib/ki-zugang). Die Regel gilt serverseitig ebenso.
  // Gebraucht nur auf den Reitern Wartung und Guide.
  const ki =
    blatt.name === "wartung" || blatt.name === "guide"
      ? await getKiZugang(currentUser)
      : null;

  // Der Guide-Reiter: für Bearbeiter immer sichtbar, Nur-Leser erst mit
  // Inhalten — entschieden im Lader (db/machine-detail.ts).
  const guideSichtbar = wissen.guideSichtbar;

  // Zwei-Ebenen-Navigation: „Betrieb" = aktueller Zustand (Fehler, Wartung),
  // „Wissensbasis" = angesammeltes Wissen (Reparatur-Historie/DB, Handbuch-Fakten,
  // Guide). So sind mobil nie mehr als drei Reiter nebeneinander. Das ?bereich=
  // bleibt das einzelne Blatt (deep-linkbar); die Gruppe leitet sich daraus ab.
  const gruppen: { key: string; label: string; leaves: Leaf[] }[] = [
    { key: "uebersicht", label: "Übersicht", leaves: ["uebersicht"] },
    {
      key: "betrieb",
      label: "Betrieb",
      leaves: ["fehler", "wartung", "termine"],
    },
    {
      key: "wissen",
      label: "Wissensbasis",
      leaves: guideSichtbar
        ? ["reparaturen", "handbuch", "guide", "tipps", "dokumente"]
        : ["reparaturen", "handbuch", "tipps", "dokumente"],
    },
  ];

  // Aktives Blatt: bestimmt der Lader (lib/maschinen-blatt.ts) — er hat nur
  // dessen Daten geholt.
  const active: Leaf = blatt.name;
  const aktiveGruppe = gruppen.find((g) => g.leaves.includes(active))!;

  // Status-Badges je Blatt (dieselben Zähler/Farben wie zuvor die Section-Badges).
  const leafBadge: Record<Leaf, ReactNode> = {
    uebersicht: undefined,
    fehler:
      fehlerOffen > 0 ? (
        <CountPill n={fehlerOffen} tone="warn" />
      ) : fehlerGesamt > 0 ? (
        <CountPill n={fehlerGesamt} />
      ) : undefined,
    wartung:
      wartungFaellig > 0 ? (
        <CountPill n={wartungFaellig} tone="danger" />
      ) : wartungBald > 0 ? (
        <CountPill n={wartungBald} tone="warn" />
      ) : undefined,
    termine:
      termineFaellig > 0 ? (
        <CountPill n={termineFaellig} tone="danger" />
      ) : termine.length > 0 ? (
        <CountPill n={termine.length} />
      ) : undefined,
    // Wissensbasis-Blätter zeigen ihre Bestandszahl immer — auch die 0, damit
    // man ohne Klick sieht, wo (noch) nichts liegt.
    reparaturen: <CountPill n={machineRepairs.length} />,
    handbuch: <CountPill n={knowledgeFacts.length} />,
    guide: <CountPill n={guides.length} />,
    tipps: <CountPill n={tipps.length} />,
    dokumente: <CountPill n={dokumente.length} />,
  };

  // Haupt-Gruppen: Badge zeigt die dringendste Lage der enthaltenen Blätter,
  // damit man Fälliges/Offenes auch aus einer anderen Gruppe heraus sieht.
  const gruppeBadge: Record<string, ReactNode> = {
    uebersicht: undefined,
    betrieb:
      wartungFaellig + termineFaellig > 0 ? (
        <CountPill n={wartungFaellig + termineFaellig} tone="danger" />
      ) : fehlerOffen > 0 ? (
        <CountPill n={fehlerOffen} tone="warn" />
      ) : undefined,
    wissen: undefined,
  };

  const primary: MachineTab[] = gruppen.map((g) => ({
    key: g.key,
    label: g.label,
    href: `/machines/${machine.id}?bereich=${g.leaves[0]}`,
    active: g.key === aktiveGruppe.key,
    badge: gruppeBadge[g.key],
  }));

  // Unterreihe nur, wenn die aktive Gruppe mehr als ein Blatt hat.
  const secondary: MachineTab[] | undefined =
    aktiveGruppe.leaves.length > 1
      ? aktiveGruppe.leaves.map((leaf) => ({
          key: leaf,
          label: LEAF_LABEL[leaf],
          href: `/machines/${machine.id}?bereich=${leaf}`,
          active: leaf === active,
          badge: leafBadge[leaf],
        }))
      : undefined;

  // KPI-Karten der Übersicht (Dashboard). Verlinkte öffnen den jeweiligen Reiter.
  // Der Betriebsstatus hat eine EIGENE Karte oben (Status + Grund + Steuerung
  // an EINER Stelle) — bewusst keine separate KPI-Kachel mehr.
  const kpis: MachineKpi[] = [
    {
      key: "fehler-offen",
      href: `/machines/${machine.id}?bereich=fehler`,
      zahl: fehlerOffen,
      label: "Offene Fehler",
      tone: fehlerOffen > 0 ? "warn" : "neutral",
      sub:
        deltaFehler.gesamt > 0
          ? `↑ ${deltaFehler.gesamt} seit gestern`
          : undefined,
    },
    {
      key: "fehler-kritisch",
      href: `/machines/${machine.id}?bereich=fehler`,
      zahl: fehlerKritischOffen,
      label: "Kritische Fehler",
      tone: fehlerKritischOffen > 0 ? "danger" : "neutral",
      sub:
        deltaFehler.kritisch > 0
          ? `↑ ${deltaFehler.kritisch} seit gestern`
          : undefined,
    },
    {
      key: "wartung",
      href: `/machines/${machine.id}?bereich=wartung`,
      zahl: letzteWartung ? letzteWartung.toLocaleDateString("de-DE") : "—",
      label: "Letzte Wartung",
      tone:
        wartungFaellig > 0 ? "danger" : wartungBald > 0 ? "warn" : "success",
      sub: letzteWartung
        ? relativeZeit(letzteWartung)
        : wartungFaellig > 0
          ? `${wartungFaellig} fällig`
          : undefined,
    },
    {
      key: "reparaturen",
      href: `/machines/${machine.id}?bereich=reparaturen`,
      zahl: machineRepairs.length,
      label: "Reparaturen",
      tone: "neutral",
    },
    {
      key: "handbuch",
      href: `/machines/${machine.id}?bereich=handbuch`,
      zahl: knowledgeFacts.length,
      label: knowledgeFacts.length > 0 ? "Technische Daten" : "Handbuch",
      tone: "neutral",
    },
    ...(guideSichtbar
      ? [
          {
            key: "guide",
            href: `/machines/${machine.id}?bereich=guide`,
            zahl: guides.length > 0 ? "✓" : "–",
            label: "Guide",
            tone: "neutral",
          } as MachineKpi,
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/machines"
        className="inline-flex items-center gap-1 text-sm text-[var(--color-muted)] hover:text-[var(--color-fg)]"
      >
        <ArrowLeft size={14} /> Maschinen
      </Link>
      {/* Kopf: Identität der Maschine + schreibende Aktionen — immer sichtbar. */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          {/* Foto als Teil der Identität mit in den Kopf (ui/foto-zoom.tsx:
              eigenes Seitenverhältnis, Klick öffnet groß). */}
          {machine.fotoUrl ? (
            <FotoZoom
              src={machine.fotoKleinUrl ?? machine.fotoUrl}
              gross={machine.fotoMittelUrl ?? machine.fotoUrl}
              original={machine.fotoUrl}
              alt={modellName(machine)}
            />
          ) : null}
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold">{modellName(machine)}</h1>
              {/* Der hervorgehobene Status ist ein Link auf sein „Fenster":
                  öffnet die Übersicht und scrollt zur Betriebsstatus-Steuerung. */}
              <Link
                href={`/machines/${machine.id}?bereich=uebersicht#status`}
                className="rounded-full transition-opacity hover:opacity-80"
                title="Betriebsstatus einsehen/ändern"
              >
                <StatusBadge value={machine.status} />
              </Link>
            </div>
            <p className="text-[var(--color-muted)]">
              {machine.baujahr ?? "Baujahr unbekannt"}
            </p>
            {/* Datenbank-Kennungen: Teil der Maschinen-Identität, darum im Kopf. */}
            {machine.opdbRef || machine.ipdbRef ? (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-[var(--color-muted)]">
                {machine.opdbRef ? (
                  <span>
                    <span className="text-[var(--color-faint)]">OPDB</span>{" "}
                    {machine.opdbRef}
                  </span>
                ) : null}
                {machine.ipdbRef ? (
                  <a
                    href={`https://www.ipdb.org/machine.cgi?id=${encodeURIComponent(machine.ipdbRef)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-[var(--color-fg)] hover:underline"
                  >
                    <span className="text-[var(--color-faint)]">IPDB</span>{" "}
                    {machine.ipdbRef}
                    <ExternalLink size={12} />
                  </a>
                ) : null}
              </p>
            ) : null}
            {machine.club ? (
              <p className="mt-1 flex items-center gap-1 text-sm text-[var(--color-muted)]">
                <Users size={14} /> {machine.club.name}
              </p>
            ) : null}
            {/* Tatsächliche Besitzer (rein informativ) + ggf. Club-Einladung. */}
            <BesitzerZeile machineId={machine.id} besitzer={besitzer} />
            {/* Ausstattung/Add-ons dieses Geräts — reine Anzeige; Pflege im
                Bearbeiten-Formular. */}
            <AusstattungListe ausstattung={ausstattung} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* QR-Etikett: führt zur öffentlichen Melde-Seite dieser Maschine —
              lesen/drucken darf jeder mit Zugriff. */}
          <Link
            href={`/machines/${machine.id}/qr`}
            className="inline-flex items-center gap-2 rounded-[var(--radius)] border border-[var(--color-border)] px-3 py-2 text-sm hover:bg-[var(--color-border)]/40"
          >
            <QrCode size={15} /> QR-Code
          </Link>
          {/* Schreibende Bedienelemente nur, wenn der Nutzer auch schreiben darf. */}
          {darf.bearbeiten ? (
            <Link
              href={`/machines/${machine.id}/edit`}
              className="inline-flex items-center gap-2 rounded-[var(--radius)] border border-[var(--color-border)] px-3 py-2 text-sm hover:bg-[var(--color-border)]/40"
            >
              <Pencil size={15} /> Bearbeiten
            </Link>
          ) : null}
          {/* Nur zeigen, wenn deleteMachine es auch zulässt (Eigentümer,
              Club-Manager, Super-Admin) — sonst ein Knopf, der garantiert
              in einen Fehler läuft. */}
          {darf.loeschen && loeschfolgen ? (
            <form action={deleteMachine}>
              <input type="hidden" name="id" value={machine.id} />
              <ConfirmButton
                question={loeschfrage(loeschfolgen)}
                confirmLabel="Ja, löschen"
                className="inline-flex items-center gap-2 rounded-[var(--radius)] border border-[var(--color-danger)]/40 px-3 py-2 text-sm text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10"
              >
                <Trash2 size={15} /> Löschen
              </ConfirmButton>
            </form>
          ) : null}
        </div>
      </div>

      {/* Reiterleiste (klebt unter dem Header). Der aktive Bereich steht in der URL. */}
      <MachineTabs primary={primary} secondary={secondary} />

      {/* ── Übersicht: Foto und Status-Dashboard ─────────────────────────────── */}
      {active === "uebersicht" ? (
        <div className="space-y-2">
          {/* Betriebsstatus an EINER Stelle: „seit" + Grund + Steuerung in
              einer betitelten Karte. Den Status-Badge trägt nur der Seitenkopf
              (keine Doppelanzeige, P6). Ziel der Status-Links (Kopf-Badge,
              Dashboard) per #status — so landet der Sprung auf einem in sich
              geschlossenen Block, nicht auf losen Steuer-Elementen. */}
          <Card id="status" className="scroll-mt-24 space-y-2 py-3">
            {/* Kompakt: Titel und Status-Satz in EINER Zeile, „seit" rechts.
                WARUM ist die Maschine nicht spielbereit? Grund für ALLE sichtbar
                — manuell gepinnter Grund oder (automatisch) der kritische Fehler. */}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h3 className="font-semibold">Betriebsstatus</h3>
                {machine.status !== "spielbereit" ? (
                  machine.statusManuell && machine.statusGrund ? (
                    <span className="text-sm text-[var(--color-muted)]">
                      <span className="font-medium text-[var(--color-fg)]">
                        Grund:
                      </span>{" "}
                      {machine.statusGrund}
                    </span>
                  ) : !machine.statusManuell && fehler.anzahlKritischOffen > 0 ? (
                    <span className="text-sm text-[var(--color-muted)]">
                      Automatisch eingeschränkt wegen{" "}
                      <Link
                        href={`/machines/${machine.id}?bereich=fehler`}
                        className="underline hover:text-[var(--color-fg)]"
                      >
                        offenem kritischen Fehler
                      </Link>
                      {fehler.anzahlKritischOffen > 1
                        ? ` (${fehler.anzahlKritischOffen})`
                        : ""}
                      .
                    </span>
                  ) : (
                    <span className="text-sm text-[var(--color-muted)]">
                      Manuell gesetzt.
                    </span>
                  )
                ) : machine.statusManuell && machine.statusGrund ? (
                  /* Spielbereit, aber mit manuell gesetztem Merker (z. B. „EL-
                     Inverter ersetzen, sobald Ersatz da") — sichtbar lassen. */
                  <span className="text-sm text-[var(--color-muted)]">
                    Spielbereit —{" "}
                    <span className="font-medium text-[var(--color-fg)]">
                      Hinweis:
                    </span>{" "}
                    {machine.statusGrund}
                  </span>
                ) : (
                  <span className="text-sm text-[var(--color-muted)]">
                    Spielbereit — keine Einschränkung.
                  </span>
                )}
              </div>
              <StatusSeit seit={machine.statusSeit.toISOString()} />
            </div>

            {darf.bearbeiten ? (
              <StatusSteuerung
                machineId={machine.id}
                status={machine.status}
                manuell={machine.statusManuell}
                grund={machine.statusGrund}
              />
            ) : null}
          </Card>
          <MachineOverview
            kpis={kpis}
            faultsPreview={
              <MachineFaultsPreview
                machineId={machine.id}
                faults={offeneFehler.slice(0, 5)}
                schreibbar={darf.bearbeiten}
              />
            }
          />
        </div>
      ) : null}

      {/* ── Fehler ───────────────────────────────────────────────────────────── */}
      {active === "fehler" ? (
        <div className="space-y-3">
          {/* Einheitlicher Reiterkopf: Statusfilter (links) + Neu-Aktion (rechts).
              Der Filter hält den Reiter (bereich=fehler) und setzt ?faultStatus=. */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2 text-sm">
              {FEHLER_FILTER.map((f) => {
                const aktiv = (faultStatus ?? "alle") === f;
                return (
                  <Link
                    key={f}
                    href={`/machines/${machine.id}?${new URLSearchParams({
                      bereich: "fehler",
                      ...(f === "alle" ? {} : { faultStatus: f }),
                      ...(fehlerSuche ? { q: fehlerSuche } : {}),
                    }).toString()}`}
                    className={`rounded-full border px-3 py-0.5 ${
                      aktiv
                        ? "border-[var(--color-primary)] text-[var(--color-primary)]"
                        : "border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-fg)]"
                    }`}
                  >
                    {FEHLER_FILTER_LABEL[f]}
                  </Link>
                );
              })}
            </div>
            {darf.bearbeiten ? (
              <ButtonLink
                href={`/machines/${machine.id}/faults/new`}
                variant="secondary"
                size="sm"
              >
                <Plus size={14} /> Neuer Fehler
              </ButtonLink>
            ) : null}
          </div>

          {/* Suche über Symptom, Diagnose und Maßnahme (Feedback Dirk) — hält
              Reiter und Statusfilter. */}
          <SearchToolbar
            action={`/machines/${machine.id}`}
            placeholder="Fehler und Lösungen durchsuchen …"
            label="Fehler und Lösungen durchsuchen"
            defaultValue={fehlerSuche}
            keep={{
              bereich: "fehler",
              ...(aktiverFilter ? { faultStatus: aktiverFilter } : {}),
            }}
            aktiv={Boolean(fehlerSuche)}
            resetHref={`/machines/${machine.id}?${new URLSearchParams({
              bereich: "fehler",
              ...(aktiverFilter ? { faultStatus: aktiverFilter } : {}),
            }).toString()}`}
            ohneButton
          />

          <FaultList
            faults={machineFaults}
            machineId={machine.id}
            schreibbar={darf.bearbeiten}
            hervorgehoben={gemeinterFehler}
            leer={
              fehlerSuche
                ? `Kein Fehler passt zu „${fehlerSuche}“.`
                : undefined
            }
          />
        </div>
      ) : null}

      {/* ── Reparaturen (inkl. eingefalteter geteilter Reparaturen) ───────────── */}
      {blatt.name === "reparaturen" ? (
        <div className="space-y-6">
          <div className="space-y-3">
            {darf.bearbeiten ? (
              <div className="flex justify-end">
                <ButtonLink
                  href={`/machines/${machine.id}/repairs/new`}
                  variant="secondary"
                  size="sm"
                >
                  <Plus size={14} /> Neue Reparatur
                </ButtonLink>
              </div>
            ) : null}
            <RepairList
              repairs={machineRepairs}
              machineId={machine.id}
              schreibbar={darf.bearbeiten}
              teilen={
                darf.teilen && machine.modelId
                  ? {
                      clubs: blatt.meineClubs.map((c) => ({
                        id: c.id,
                        name: c.name,
                      })),
                      defaults: blatt.defaults,
                      shares: Object.fromEntries(blatt.shares),
                    }
                  : undefined
              }
            />
          </div>

          {/* Reparaturdatenbank: von anderen Besitzern desselben Modells
              geteilte Reparaturen (nur wenn vorhanden). SharedRepairs bringt
              seine Überschrift samt Zähler selbst mit. */}
          {blatt.geteilte.length > 0 ? (
            <SharedRepairs eintraege={blatt.geteilte} />
          ) : null}
        </div>
      ) : null}

      {/* ── Wartungsplan ─────────────────────────────────────────────────────── */}
      {blatt.name === "wartung" && ki ? (
        <MaintenancePlan
          tasks={wartungsTasks}
          machineId={machine.id}
          schreibbar={darf.bearbeiten}
          hatGuide={eigenerGuide}
          providers={kiProviders}
          centralKey={kiCentralKey}
          byoErlaubt={ki.byo}
          kiErlaubt={ki.wartung.erlaubt}
          kiGrund={ki.wartung.erlaubt ? undefined : ki.wartung.grund}
          verknuepfterPlan={blatt.standard}
          plans={blatt.plaene}
        />
      ) : null}

      {active === "termine" ? (
        <div className="space-y-3">
          {darf.bearbeiten ? (
            <div className="flex justify-end">
              <ButtonLink
                href={`/machines/${machine.id}/termine/new`}
                variant="secondary"
                size="sm"
              >
                <Plus size={14} /> Neuer Termin
              </ButtonLink>
            </div>
          ) : null}
          <TerminListe
            termine={termine}
            machineId={machine.id}
            schreibbar={darf.bearbeiten}
          />
        </div>
      ) : null}

      {active === "dokumente" ? (
        <div className="space-y-3">
          {darf.bearbeiten ? (
            <div className="flex justify-end">
              <ButtonLink
                href={`/machines/${machine.id}/dokumente/new`}
                variant="secondary"
                size="sm"
              >
                <Plus size={14} /> Neues Dokument
              </ButtonLink>
            </div>
          ) : null}
          <DokumenteListe
            dokumente={dokumente}
            machineId={machine.id}
            schreibbar={darf.bearbeiten}
          />
        </div>
      ) : null}

      {/* ── Handbuch-Daten (Phase 2) ─────────────────────────────────────────── */}
      {/* fullBleed: bricht aus der schmalen Spalte aus (bis ~1440px), damit die
          Switch-/Lamp-Matrizen genug Breite haben. */}
      {active === "handbuch" ? (
        <section className="mx-[calc(50%-50vw)] px-4 sm:px-6">
          <div className="mx-auto max-w-[1440px] space-y-3">
            {/* Reiterkopf: links Instanz → Klasse (zum Modell mit allem
                geteilten Wissen), rechts der Knopf „Handbuch auswerten" — eine
                eigene Seite (App-KI ODER Prompt-Weg), kein Dialog. */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {machine.modelId ? (
                <Link
                  href={`/modelle/${machine.modelId}`}
                  className="inline-flex items-center gap-1.5 text-sm text-[var(--color-primary)] hover:underline"
                >
                  <Boxes size={15} /> Modell: geteiltes Wissen zu{" "}
                  {modellName(machine)}
                </Link>
              ) : (
                <span />
              )}
              {darf.bearbeiten ? (
                <ButtonLink
                  variant="secondary"
                  size="sm"
                  href={`/machines/${machine.id}/handbuch/auswerten`}
                >
                  <FileText size={14} /> Handbuch auswerten
                </ButtonLink>
              ) : null}
            </div>
            {/* Wie es funktioniert — gleich hier, nicht erst im Dialog. */}
            <p className="text-sm text-[var(--color-muted)]">
              Handbuch-Daten sind reine Faktentabellen aus dem Service-Handbuch
              (Spulen, Schalter- und Lampen-Matrix, Sicherungen, Teile …). Sie
              hängen am <strong>Modell</strong>, nicht an dieser Maschine: alle
              baugleichen Editionen teilen sie, und jeder Eintrag hat einen Autor
              und eine Sichtbarkeit (privat, Club, öffentlich). Du bekommst sie
              über »Handbuch auswerten«: den vorbereiteten Prompt mit deinem
              Handbuch-PDF im eigenen KI-Abo ausführen, das JSON einfügen,
              prüfen, importieren — das PDF selbst wird nie gespeichert.
            </p>
            {/* Handbuch-Fakten als Modell-Wissen (eigene + sichtbare fremde),
                je Eintrag mit Autor + Sichtbarkeit. */}
            <KnowledgeFacts
              eintraege={knowledgeFacts}
              currentUserId={currentUser.id}
              machineId={machine.id}
              kannKuratieren={kannKuratieren(currentUser)}
            />
          </div>
        </section>
      ) : null}

      {/* ── Troubleshooting-Guide (Phase 2: Modell-Wissen) ───────────────────── */}
      {blatt.name === "guide" && ki ? (
        <div className="space-y-3">
          {/* Reiterkopf: EIN Knopf „Guide erstellen/ersetzen" — der Dialog
              trägt den Modus-Schalter (per KI erzeugen | JSON importieren). */}
          {darf.bearbeiten ? (
            <div className="flex justify-end">
              <GuideErstellen
                machineId={machine.id}
                vorhanden={eigenerGuide}
                providers={kiProviders}
                centralKey={kiCentralKey}
                byoErlaubt={ki.byo}
                kiErlaubt={ki.guide.erlaubt}
                kiGrund={ki.guide.erlaubt ? undefined : ki.guide.grund}
                generation={blatt.generation}
                prompt={guideImportPrompt ?? ""}
              />
            </div>
          ) : null}

          {guides.length > 0 ? (
            <KnowledgeGuides
              eintraege={guides}
              currentUserId={currentUser.id}
              machineId={machine.id}
              kannKuratieren={kannKuratieren(currentUser)}
            />
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[var(--color-muted)]">
                Erzeuge aus Hersteller, Modell und Baujahr einen umfassenden FAQ-
                und Troubleshooting-Guide (Plattform-Erkennung, Fehlersuche nach
                Subsystemen, bekannte Serienfehler, Wartung). Die KI prüft dabei
                Plattform und Serienprobleme per Websuche gegen Community-Quellen.{" "}
                Alternativ lässt sich ein fertiger Guide als JSON importieren —
                beides über »Guide erstellen«.
              </p>
              <WissenVorschau art="guide" />
            </div>
          )}
        </div>
      ) : null}

      {/* ── Allgemeine Tipps (Modell-/Generations-Wissen, n:m) ───────────────── */}
      {active === "tipps" ? (
        <div className="space-y-3">
          {machine.modelId ? (
            <>
              {/* Reiterkopf: links „Tipp hinzufügen" (eigene Seite), rechts der
                  Karten/Listen-Umschalter — Ansicht klebt in URL + Cookie. */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {darf.bearbeiten ? (
                  <ButtonLink
                    variant="secondary"
                    size="sm"
                    href={`/machines/${machine.id}/tipps/new`}
                  >
                    <Lightbulb size={14} /> Tipp hinzufügen
                  </ButtonLink>
                ) : (
                  <span />
                )}
                <RememberParams
                  path="/machines"
                  params={{ tippsView: tippsAnsicht }}
                />
                <ViewToggle
                  options={[
                    {
                      href: `/machines/${machine.id}?bereich=tipps&ansicht=karten`,
                      label: "Kartenansicht",
                      icon: <LayoutGrid size={16} />,
                      active: tippsAnsicht === "karten",
                    },
                    {
                      href: `/machines/${machine.id}?bereich=tipps&ansicht=liste`,
                      label: "Listenansicht",
                      icon: <ListIcon size={16} />,
                      active: tippsAnsicht === "liste",
                    },
                  ]}
                />
              </div>
              <KnowledgeTipps
                eintraege={tipps}
                currentUserId={currentUser.id}
                machineId={machine.id}
                kannKuratieren={kannKuratieren(currentUser)}
                ansicht={tippsAnsicht}
              />
            </>
          ) : (
            <p className="text-sm text-[var(--color-muted)]">
              Tipps gelten für Modelle oder ganze Generationen. Diese Maschine
              ist keinem Modell zugeordnet — wähle beim Bearbeiten eine
              OPDB-Referenz, dann erscheinen hier passende Tipps.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
