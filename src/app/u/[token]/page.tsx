import type { Metadata } from "next";
import { UmfrageSchritte } from "@/components/umfrage-schritte";
import { ladeTeilnahme } from "@/db/queries/umfragen";
import { datumDE, datumISO } from "@/lib/format";
import { SPERR, teilnahmeOffen } from "@/lib/umfrage";

/*
  Persönlicher Umfrage-Link — ohne Login (/u steht nicht in den geschützten
  Präfixen von proxy.ts). Der Token ist die Berechtigung. Ungültig und beendet
  sehen gleich schlicht aus; ob es einen Token gibt, verrät die Seite nicht.
*/
export const metadata: Metadata = { title: "Umfrage · Pinball Manager", robots: { index: false } };

function Rahmen({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto min-h-screen max-w-xl px-4 pt-6 pb-16">
      <p className="mb-6 text-[17px] font-bold">
        pinball<span className="text-[var(--color-accent)]">-manager</span>
      </p>
      {children}
    </main>
  );
}

function Hinweis({ text }: { text: string }) {
  return (
    <Rahmen>
      <p className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-center">
        {text}
      </p>
    </Rahmen>
  );
}

export default async function UmfrageLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = /^[0-9a-f]{48}$/.test(token) ? await ladeTeilnahme(token) : null;
  if (!t) return <Hinweis text="Dieser Link ist ungültig." />;
  if (!teilnahmeOffen(t.umfrage.status, t.test)) return <Hinweis text={SPERR.beendet} />;

  return (
    <Rahmen>
      <UmfrageSchritte
        token={token}
        titel={t.umfrage.titel}
        einleitung={t.umfrage.einleitung}
        vorname={t.vorname}
        endetAm={t.umfrage.endetAm ? datumDE(datumISO(t.umfrage.endetAm)) : null}
        fragen={t.fragen}
        antworten={Object.fromEntries(t.antworten)}
        test={t.test}
        schonFertig={t.fertig}
      />
    </Rahmen>
  );
}
