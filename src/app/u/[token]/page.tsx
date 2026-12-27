import type { Metadata } from "next";
import { UmfrageErgebnisse } from "@/components/umfrage-ergebnisse";
import { UmfrageSchritte } from "@/components/umfrage-schritte";
import { ladeAnonymeErgebnisse, ladeTeilnahme } from "@/db/queries/umfragen";
import { datumDE, datumISO } from "@/lib/format";
import { ergebnisseFuerTeilnahme, SPERR, teilnahmeOffen } from "@/lib/umfrage";

/*
  Persönlicher Umfrage-Link — ohne Login (/u steht nicht in den geschützten
  Präfixen von proxy.ts). Der Token ist die Berechtigung. Ungültig und beendet
  sehen gleich schlicht aus; ob es einen Token gibt, verrät die Seite nicht.
  Nach dem Ende sieht, wer mitgemacht hat, hier die anonymen Ergebnisse
  (dieselben wie /ergebnisse) — schon bevor sie öffentlich sind.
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
  if (!teilnahmeOffen(t.umfrage.status, t.test)) {
    const z = t.zusammenfassung;
    if (!z || !ergebnisseFuerTeilnahme(t.umfrage.status, t, true)) return <Hinweis text={SPERR.beendet} />;
    const { fragen, anonym } = await ladeAnonymeErgebnisse(t.umfrage.id);
    return (
      <main className="mx-auto min-h-screen max-w-[1000px] space-y-10 px-5 pt-6 pb-16 sm:px-12">
        <header className="space-y-2">
          <p className="mb-6 text-[17px] font-bold">
            pinball<span className="text-[var(--color-accent)]">-manager</span>
          </p>
          <h1 className="text-3xl font-bold sm:text-4xl">{t.umfrage.titel}</h1>
          <p className="text-[var(--color-muted)]">
            Danke fürs Mitmachen! Das sind die Ergebnisse, Stand {datumDE(z.stand)} — ohne Namen, ohne
            wörtliche Zitate — und was wir seither daraus gemacht haben.
          </p>
        </header>
        <UmfrageErgebnisse fragen={fragen} anonym={anonym} z={z} freitextTitel="Aus den Freitexten" />
      </main>
    );
  }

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
