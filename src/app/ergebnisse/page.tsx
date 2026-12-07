import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MarketingFooter, MarketingNav } from "@/components/site-chrome";
import { UmfrageErgebnisse } from "@/components/umfrage-ergebnisse";
import { getOeffentlicheHandbuchModelle } from "@/db/queries/knowledge";
import { ladeVeroeffentlichteUmfrage } from "@/db/queries/umfragen";
import { datumDE } from "@/lib/format";
import { nachGeneration } from "@/lib/handbuch-uebersicht";

/*
  Öffentliche Ergebnisse der zuletzt veröffentlichten Umfrage — für alle, ohne
  Anmeldung, zum Verlinken. ANONYM wie die Präsentation (dieselbe Komponente):
  Zählungen, Themen, Maßnahmen samt dem, was daraus geworden ist; keine Namen,
  keine Zitate. Öffentlich ist eine Umfrage erst mit dem Datum
  `veroeffentlicht` in ihrer Zusammenfassung (lib/umfrage-zusammenfassung.ts) —
  ohne eine solche gibt es die Seite nicht (404).
  Darunter, immer aktuell: zu welchen Modellen es Handbuch-Fakten gibt.
*/
export const metadata: Metadata = {
  title: "Umfrage-Ergebnisse — Pinball Manager",
  description: "Was Nutzerinnen und Nutzer zum Pinball Manager gesagt haben — und was daraus geworden ist.",
};

/* Ohne diese Zeile bäckt der Build die Seite EINMAL fest — samt „gibt es
   nicht" (404), wenn beim Build noch nichts veröffentlicht war. So wird sie
   höchstens alle fünf Minuten neu aus der Datenbank gebaut: ein Link im Forum
   kostet keine Abfrage je Besuch, und Veröffentlichen, Zurückziehen und neue
   Handbuch-Modelle erscheinen nach spätestens fünf Minuten. */
export const revalidate = 300;

export default async function ErgebnissePage() {
  const daten = await ladeVeroeffentlichteUmfrage();
  if (!daten) notFound();
  const { titel, fragen, anonym, zusammenfassung: z } = daten;
  const modelle = await getOeffentlicheHandbuchModelle();
  const generationen = nachGeneration(modelle);

  return (
    <div className="min-h-screen">
      <MarketingNav />

      <section className="mx-auto max-w-[1000px] px-5 pb-12 pt-16 sm:px-12 md:pt-[88px]">
        <div className="mb-[22px] font-mono text-xs uppercase tracking-[1px] text-[var(--color-faint)]">
          Umfrage · Ergebnisse vom {datumDE(z.stand)} · Stand {datumDE(z.veroeffentlicht)}
        </div>
        <h1 className="mb-[22px] text-[34px] font-bold leading-[1.18] tracking-[-0.5px] sm:text-[46px]">{titel}</h1>
        <p className="max-w-[620px] text-[17px] leading-[1.7] text-[var(--color-muted)]">
          Wir haben die Nutzerinnen und Nutzer des Pinball Managers gefragt, was gut läuft und was nervt. Hier stehen
          die Ergebnisse — ohne Namen, ohne wörtliche Zitate — und am Ende, was wir seither daraus gemacht haben.
        </p>
      </section>

      <section className="mx-auto max-w-[1000px] border-t border-[var(--color-border)] px-5 py-[60px] sm:px-12">
        <UmfrageErgebnisse fragen={fragen} anonym={anonym} z={z} freitextTitel="Aus den Freitexten" />
      </section>

      <section className="mx-auto max-w-[1000px] border-t border-[var(--color-border)] px-5 py-[60px] sm:px-12">
        <div className="mb-8 max-w-[640px]">
          <div className="mb-3 font-mono text-xs uppercase tracking-[1px] text-[var(--color-accent)]">Handbuch-Fakten</div>
          <h2 className="mb-3.5 text-[26px] font-bold tracking-[-0.3px] sm:text-[30px]">
            {modelle.length} Modelle mit Spulen, Schaltern, Lampen und Sicherungen.
          </h2>
          <p className="text-[15px] leading-[1.65] text-[var(--color-muted)]">
            Zu diesen Modellen stehen die Tabellen aus dem Handbuch für alle bereit — nach Generation (Board-System)
            geordnet. Die Liste zeigt den heutigen Stand und wächst weiter.
          </p>
        </div>
        <div className="divide-y divide-[var(--color-line)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)]">
          {generationen.map((g) => (
            <details key={g.generation ?? "ohne"} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--color-inset)] [&::-webkit-details-marker]:hidden">
                <span className="font-medium">{g.generation ?? "Ohne Generation"}</span>
                <span className="flex items-center gap-3 font-mono text-xs text-[var(--color-faint)]">
                  {g.modelle.length} {g.modelle.length === 1 ? "Modell" : "Modelle"}
                  <span className="text-[15px] text-[var(--color-muted)] transition-transform group-open:rotate-90">›</span>
                </span>
              </summary>
              <ul className="grid gap-x-6 gap-y-1 border-t border-[var(--color-line)] px-4 py-3 text-sm text-[var(--color-muted)] sm:grid-cols-2">
                {g.modelle.map((m) => (
                  <li key={`${m.hersteller}-${m.modell}-${m.baujahr}`}>
                    {m.modell}{" "}
                    <span className="text-[var(--color-faint)]">
                      · {m.hersteller}
                      {m.baujahr ? ` ${m.baujahr}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1000px] border-t border-[var(--color-border)] px-5 py-[60px] sm:px-12">
        <p className="text-[15px] leading-[1.65] text-[var(--color-muted)]">
          Alles, was sonst neu dazugekommen ist, steht im{" "}
          <Link href="/log" className="text-[var(--color-accent)] underline underline-offset-2">
            Änderungsprotokoll
          </Link>
          . Wer mitmachen möchte:{" "}
          <Link href="/preview" className="text-[var(--color-accent)] underline underline-offset-2">
            hier entlang
          </Link>
          .
        </p>
      </section>

      <MarketingFooter />
    </div>
  );
}
