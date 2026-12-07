import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Ergebnis } from "@/components/umfrage-auswertung";
import type { Frage } from "@/lib/umfrage";
import type { OeffentlicheAuswertung } from "@/lib/umfrage-auswertung";
import type { Zusammenfassung } from "@/lib/umfrage-zusammenfassung";

/*
  Die anonymen Ergebnisse einer Umfrage (Server-Komponente) — gezeigt vor der
  Gruppe (/praesentation/umfragen/<id>) und öffentlich (/ergebnisse). Bekommt
  ausschließlich, was ohneNamen() herausgibt (Zählungen) — öffentlich noch
  einmal gekürzt durch fuerVeroeffentlichung() —, dazu die Zusammenfassung:
  Themen und Maßnahmen, keine Namen, keine wörtlichen Zitate.
*/

const PRIO_TON = { hoch: "accent", mittel: "warn", niedrig: "muted" } as const;
const STAND = {
  erledigt: { label: "erledigt", ton: "success" },
  laeuft: { label: "läuft", ton: "warn" },
  offen: { label: "offen", ton: "muted" },
} as const;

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

export function UmfrageErgebnisse({
  fragen,
  anonym,
  z,
  freitextTitel,
}: {
  fragen: Frage[];
  anonym: OeffentlicheAuswertung;
  z: Zusammenfassung | null;
  freitextTitel: string;
}) {
  const { eingeladen, begonnen, fertig } = anonym.teilnahme;
  const frage = new Map(fragen.map((f) => [f.id, f]));
  const empfehlung = anonym.fragen.find((e) => e.typ === "skala");
  // Sobald an einer Maßnahme steht, was daraus wurde, ist die Liste ein
  // Bericht und kein Vorschlag mehr.
  const mitStand = z?.massnahmen.some((m) => m.stand) ?? false;

  return (
    <div className="space-y-12">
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
                  <p className="text-sm text-[var(--color-muted)]">
                    {e.antworten} Antworten — zusammengefasst unter „{freitextTitel}“.
                  </p>
                ) : e.typ === "verdeckt" ? (
                  // Öffentlich ohne Aufschlüsselung (fuerVeroeffentlichung).
                  <p className="text-sm text-[var(--color-muted)]">
                    {e.antworten === null ? "Antworten" : `${e.antworten} Antworten`} — zusammengefasst unter „Das Wichtigste“.
                  </p>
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
          <Abschnitt titel={freitextTitel}>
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

          <Abschnitt titel={mitStand ? "Was daraus geworden ist" : "Was wir daraus machen — Vorschläge"}>
            <ul className="divide-y divide-[var(--color-line)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)]">
              {z.massnahmen.map((m) => (
                <li key={m.titel} className="flex items-start gap-4 px-4 py-3 break-inside-avoid">
                  <span className="mt-1 w-16 shrink-0">
                    {m.stand ? <Badge tone={STAND[m.stand].ton}>{STAND[m.stand].label}</Badge> : <Badge tone={PRIO_TON[m.prioritaet]}>{m.prioritaet}</Badge>}
                  </span>
                  <div>
                    <p className="text-lg font-medium">{m.titel}</p>
                    <p className="text-[var(--color-muted)]">{m.warum}</p>
                    {m.kommentar ? <p className="mt-2">{m.kommentar}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          </Abschnitt>
        </>
      ) : null}
    </div>
  );
}
