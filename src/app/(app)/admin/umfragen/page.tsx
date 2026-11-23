import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { STATUS_TON } from "@/components/umfrage-auswertung";
import { UmfrageNeu } from "@/components/umfrage-editor";
import { ladeUmfragenListe } from "@/db/queries/umfragen";
import { VORLAGEN } from "@/lib/umfrage-vorlagen";

/*
  Umfragen (Super-Admin; Guard im admin/layout.tsx): Liste aller Umfragen mit
  Status und Rücklauf; „Neue Umfrage" leer oder aus einer Vorlage.
*/
export default async function UmfragenPage() {
  const liste = await ladeUmfragenListe();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Umfragen</h2>
        <UmfrageNeu vorlagen={VORLAGEN.map((v) => ({ key: v.key, titel: v.titel }))} />
      </div>
      <p className="text-sm text-[var(--color-muted)]">
        Jede eingeladene Person bekommt einen persönlichen Link und beantwortet die Umfrage Frage für Frage, ohne sich anzumelden.
        Einladung und Erinnerung verschickst du hier per Knopf.
      </p>
      <ul className="divide-y divide-[var(--color-line)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)]">
        {liste.map((u) => (
          <li key={u.id}>
            <Link href={`/admin/umfragen/${u.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-[var(--color-overlay)]">
              <span className="flex-1 text-sm font-medium">{u.titel}</span>
              <Badge tone={STATUS_TON[u.status]}>{u.status}</Badge>
              <span className="font-mono text-xs text-[var(--color-faint)]">
                {u.fertig} von {u.eingeladen} fertig
              </span>
            </Link>
          </li>
        ))}
        {liste.length === 0 ? <li className="px-4 py-4 text-sm text-[var(--color-faint)]">Noch keine Umfrage.</li> : null}
      </ul>
    </div>
  );
}
