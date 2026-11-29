import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Ergebnis } from "@/components/umfrage-auswertung";
import { ladeAuswertung, ladeUmfrage } from "@/db/queries/umfragen";
import { datumDE } from "@/lib/format";
import { isSuperAdmin, requireUser } from "@/lib/session";
import { ohneNamen } from "@/lib/umfrage-auswertung";
import { parseZusammenfassung } from "@/lib/umfrage-zusammenfassung";

/*
  Präsentation einer Umfrage — zum Teilen des Bildschirms vor einer Gruppe,
  deshalb außerhalb von (app): keine Navigation, große Schrift. Nur
  Super-Admin. ANONYM: die Seite bekommt ausschließlich, was ohneNamen()
  herausgibt (Zählungen), dazu die Zusammenfassung — Themen und Maßnahmen,
  keine Namen, keine wörtlichen Zitate.
*/
export const metadata: Metadata = { title: "Umfrage-Ergebnisse · Pinball Manager", robots: { index: false } };

const PRIO_TON = { hoch: "accent", mittel: "warn", niedrig: "muted" } as const;

function Abschnitt({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 break-inside-avoid">
      <h2 className="font-mono text-xs tracking-wide text-[var(--color-accent)] uppercase">{titel}</h2>
      {children}
    </section>
  );
}

function Zahl({ wert, label }: { wert: string; label: string }) {
  return (
    <Card>
      <p className="text-4xl font-bold">{wert}</p>
      <p className="mt-1 text-sm text-[var(--color-muted)]">{label}</p>
    </Card>
  );
}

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
  const { eingeladen, begonnen, fertig } = anonym.teilnahme;
  const frage = new Map(fragen.map((f) => [f.id, f]));
  const empfehlung = anonym.fragen.find((e) => e.typ === "skala");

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

      <div className="grid gap-3 sm:grid-cols-3">
        <Zahl wert={`${begonnen} von ${eingeladen}`} label="haben mitgemacht" />
        <Zahl wert={String(fertig)} label="ganz bis zum Ende" />
        {empfehlung?.typ === "skala" && empfehlung.schnitt !== null ? (
          <Zahl wert={`${empfehlung.schnitt.toLocaleString("de-DE")} / 10`} label="würden ihn weiterempfehlen (Schnitt)" />
        ) : null}
      </div>

      {z ? (
        <Abschnitt titel="Das Wichtigste">
          <ol className="space-y-3">
            {z.kernaussagen.map((k, i) => (
              <li key={i} className="flex gap-4 text-lg">
                <span className="font-mono text-sm leading-7 text-[var(--color-accent)]">{String(i + 1).padStart(2, "0")}</span>
                <span>{k}</span>
              </li>
            ))}
          </ol>
        </Abschnitt>
      ) : (
        <Card className="text-[var(--color-muted)]">Noch keine Zusammenfassung — Themen und Maßnahmen folgen.</Card>
      )}

      <Abschnitt titel="Die Antworten">
        <div className="grid gap-4 lg:grid-cols-2">
          {anonym.fragen.map((e) => {
            const f = frage.get(e.frageId)!;
            return (
              <Card key={e.frageId} className="space-y-1 break-inside-avoid">
                <p className="font-medium">
                  <span className="mr-2 font-mono text-xs text-[var(--color-accent)]">{String(f.position).padStart(2, "0")}</span>
                  {f.titel}
                </p>
                {e.typ === "freitext" ? (
                  <p className="text-sm text-[var(--color-muted)]">{e.antworten} Antworten — zusammengefasst unter „Was ihr geschrieben habt“.</p>
                ) : (
                  <Ergebnis e={e} frage={f} teilnehmer={Math.max(1, begonnen)} />
                )}
              </Card>
            );
          })}
        </div>
      </Abschnitt>

      {z ? (
        <>
          <Abschnitt titel="Was ihr geschrieben habt">
            <div className="grid gap-4 md:grid-cols-2">
              {z.themen.map((t) => (
                <Card key={t.titel} className="space-y-2 break-inside-avoid">
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="text-lg font-semibold">{t.titel}</span>
                    <span className="shrink-0 font-mono text-xs text-[var(--color-faint)]">
                      {t.nennungen} {t.nennungen === 1 ? "Nennung" : "Nennungen"}
                    </span>
                  </p>
                  <p className="text-[var(--color-muted)]">{t.text}</p>
                </Card>
              ))}
            </div>
          </Abschnitt>

          <Abschnitt titel="Was wir daraus machen — Vorschläge">
            <ul className="divide-y divide-[var(--color-line)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)]">
              {z.massnahmen.map((m) => (
                <li key={m.titel} className="flex items-start gap-4 px-4 py-3 break-inside-avoid">
                  <span className="mt-1 w-16 shrink-0">
                    <Badge tone={PRIO_TON[m.prioritaet]}>{m.prioritaet}</Badge>
                  </span>
                  <div>
                    <p className="text-lg font-medium">{m.titel}</p>
                    <p className="text-[var(--color-muted)]">{m.warum}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Abschnitt>
        </>
      ) : null}
    </main>
  );
}
