import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { UmfrageErgebnisse } from "@/components/umfrage-ergebnisse";
import { ladeAuswertung, ladeUmfrage } from "@/db/queries/umfragen";
import { datumDE } from "@/lib/format";
import { isSuperAdmin, requireUser } from "@/lib/session";
import { ohneNamen } from "@/lib/umfrage-auswertung";
import { parseZusammenfassung } from "@/lib/umfrage-zusammenfassung";

/*
  Präsentation einer Umfrage — zum Teilen des Bildschirms vor einer Gruppe,
  deshalb außerhalb von (app): keine Navigation, große Schrift. Nur
  Super-Admin. ANONYM: gezeigt wird, was components/umfrage-ergebnisse.tsx
  zeigt — Zählungen und die Zusammenfassung, keine Namen, keine Zitate.
  Dieselben Ergebnisse stehen öffentlich unter /ergebnisse, sobald die
  Zusammenfassung ein Datum `veroeffentlicht` trägt.
*/
export const metadata: Metadata = { title: "Umfrage-Ergebnisse · Pinball Manager", robots: { index: false } };

export default async function UmfragePraesentation({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  if (!isSuperAdmin(me)) redirect("/machines");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const daten = await ladeUmfrage(id);
  if (!daten) notFound();
  const { umfrage: u, fragen } = daten;
  const anonym = ohneNamen(await ladeAuswertung(id));
  const z = parseZusammenfassung(u.zusammenfassung);

  return (
    <main className="mx-auto max-w-5xl space-y-12 px-4 pt-8 pb-24 sm:px-8">
      <header className="space-y-2">
        <p className="text-[17px] font-bold">
          pinball<span className="text-[var(--color-accent)]">-manager</span>
        </p>
        <h1 className="text-3xl font-bold sm:text-4xl">{u.titel}</h1>
        <p className="text-[var(--color-muted)]">
          Ergebnisse{z ? ` · Stand ${datumDE(z.stand)}` : ""} · anonym: keine Namen, keine Zitate
        </p>
      </header>

      <UmfrageErgebnisse fragen={fragen} anonym={anonym} z={z} freitextTitel="Was ihr geschrieben habt" />
    </main>
  );
}
