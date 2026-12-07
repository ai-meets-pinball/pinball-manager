import { DruckenKnopf } from "@/components/drucken-knopf";
import { PageHeader } from "@/components/ui/page-header";
import { getMeineMaschinen, getOpenFaultsForMachines } from "@/db/queries";
import { bereichKeys } from "@/lib/bereich";
import { fehlerJeMaschine } from "@/lib/fehler-liste";
import { requireUser } from "@/lib/session";

/*
  Offene Fehler als Liste zum Drucken oder als PDF (Umfrage 11/2026: Clubs
  haben Mitglieder ohne Konto — für sie der Aushang bzw. das Blatt in der
  Hand). Zeigt dieselben Fehler wie die Übersicht für den gewählten Bereich
  (`?bereich=`, leer = alle), je Maschine gruppiert (lib/fehler-liste.ts).
  Kopfzeile und Navigation fallen im Druck weg; die Farben werden für Papier
  auf Schwarz gestellt, damit auch das dunkle Design lesbar druckt.
*/
export default async function FehlerListePage({ searchParams }: { searchParams: Promise<{ bereich?: string }> }) {
  const user = await requireUser();
  const alleMaschinen = await getMeineMaschinen(user);
  const scopeKey = (clubId: string | null) => clubId ?? "privat";
  const namen = new Map(alleMaschinen.map((m) => [scopeKey(m.clubId), m.club?.name ?? "Privat"]));
  const gewaehlt = bereichKeys((await searchParams).bereich, new Set(namen.keys()));
  const machines = gewaehlt.length ? alleMaschinen.filter((m) => gewaehlt.includes(scopeKey(m.clubId))) : alleMaschinen;
  const fehler = await getOpenFaultsForMachines(user, machines.map((m) => m.id));
  const gruppen = fehlerJeMaschine(fehler);
  const bereich = gewaehlt.length ? gewaehlt.map((k) => namen.get(k)).join(", ") : "Alle Bereiche";

  return (
    <div className="space-y-6">
      <div className="space-y-2 print:hidden">
        <PageHeader title="Offene Fehler — Liste" backHref="/dashboard" backLabel="Zur Übersicht" actions={<DruckenKnopf />} />
        <p className="text-sm text-[var(--color-muted)]">
          Zum Ausdrucken oder Weitergeben: im Druckdialog lässt sich die Liste auch als PDF sichern.
        </p>
      </div>

      <div className="space-y-6 print:text-black print:[--color-faint:#555] print:[--color-fg:#000] print:[--color-muted:#333]">
        <header className="space-y-1">
          <h2 className="text-xl font-bold">Offene Fehler</h2>
          <p className="text-sm text-[var(--color-muted)]">
            {bereich} · Stand {new Date().toLocaleDateString("de-DE")} · {fehler.length}{" "}
            Fehler an {gruppen.length} {gruppen.length === 1 ? "Gerät" : "Geräten"}
          </p>
        </header>

        {gruppen.length === 0 ? <p className="text-sm text-[var(--color-muted)]">Keine offenen Fehler — läuft.</p> : null}

        {gruppen.map((g) => (
          <section key={g.machineId} className="break-inside-avoid space-y-1">
            <h3 className="border-b border-[var(--color-border)] pb-1 font-semibold print:border-black">{g.name}</h3>
            <ul>
              {g.fehler.map((f) => (
                <li key={f.id} className="flex gap-3 border-b border-[var(--color-line)] py-1.5 text-sm print:border-neutral-300">
                  <span aria-hidden className="mt-0.5 h-3.5 w-3.5 flex-none border border-[var(--color-muted)]" />
                  <span className="min-w-0 flex-1 break-words">{f.beschreibung}</span>
                  <span className="flex-none text-right text-[var(--color-muted)]">
                    {f.prioritaet} · {f.status} · {f.datum.toLocaleDateString("de-DE")}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
