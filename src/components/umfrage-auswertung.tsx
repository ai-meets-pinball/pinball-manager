import { ThumbsDown, ThumbsUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { AlsFeedbackKnopf } from "@/components/umfrage-editor";
import type { Frage } from "@/lib/umfrage";
import type { Auswertung, FrageErgebnis } from "@/lib/umfrage-auswertung";

/*
  Auswertung einer Umfrage (Server-Komponente). Zeigt, was lib/umfrage-
  auswertung.ts herausgibt — dort entscheidet sich, was anonym bleibt. Namen
  stehen nur an Fragen „mit Namen“ und in der Teilnahme-Liste.
*/

export const STATUS_TON = { entwurf: "muted", laufend: "success", geschlossen: "neutral" } as const;

function Balken({ label, n, max, extra }: { label: string; n: number; max: number; extra?: string }) {
  return (
    <div className="grid grid-cols-[minmax(7rem,1fr)_2fr_auto] items-center gap-3 py-1 text-sm">
      <span>{label}</span>
      <span className="h-2.5 overflow-hidden rounded-full bg-[var(--color-inset)]">
        <i className="block h-full bg-[var(--color-accent)]" style={{ width: `${max ? (n / max) * 100 : 0}%` }} />
      </span>
      <span className="font-mono text-xs">
        {n}
        {extra ? ` · ${extra}` : ""}
      </span>
    </div>
  );
}

export function Ergebnis({ e, frage, teilnehmer }: { e: FrageErgebnis; frage: Frage; teilnehmer: number }) {
  switch (e.typ) {
    case "einzel":
      return (
        <>
          <p className="text-xs text-[var(--color-faint)]">{e.antworten} Antworten</p>
          {e.je.map((o) => {
            const schluessel = o.gruppe ? `${o.gruppe} · ${o.option}` : o.option;
            return (
              <Balken key={schluessel} label={o.gruppe ? `${o.gruppe} ${o.option}` : o.option} n={o.anzahl} max={teilnehmer} extra={e.namen?.[schluessel]?.join(", ")} />
            );
          })}
        </>
      );
    case "mehrfach":
      return (
        <>
          <p className="text-xs text-[var(--color-faint)]">{e.antworten} Antworten</p>
          {e.je.map((o) => (
            <Balken key={o.option} label={o.option} n={o.anzahl} max={teilnehmer} />
          ))}
        </>
      );
    case "skala": {
      const max = Math.max(1, ...e.verteilung);
      const von = frage.einstellungen.typ === "skala" ? frage.einstellungen.von : 0;
      return (
        <>
          <p className="text-sm">
            Durchschnitt <span className="font-mono text-lg font-bold">{e.schnitt?.toLocaleString("de-DE") ?? "—"}</span>{" "}
            <span className="text-xs text-[var(--color-faint)]">· {e.antworten} Antworten</span>
          </p>
          <div className="mt-2 flex h-20 items-end gap-1">
            {e.verteilung.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <div className="w-full rounded-t-sm bg-[var(--color-accent)]" style={{ height: `${(n / max) * 64}px` }} title={`${von + i}: ${n}`} />
                <span className="font-mono text-[10px] text-[var(--color-faint)]">{von + i}</span>
              </div>
            ))}
          </div>
        </>
      );
    }
    case "bewertung":
      return (
        <>
          <p className="flex gap-3 text-xs text-[var(--color-faint)]">
            <span className="inline-flex items-center gap-1">
              <ThumbsUp size={12} /> gut
            </span>
            <span>geht so</span>
            <span className="inline-flex items-center gap-1">
              <ThumbsDown size={12} /> schlecht
            </span>
          </p>
          {e.je.map((o) => {
            const summe = o.gut + o.gehtSo + o.schlecht;
            const breite = (n: number) => `${summe ? (n / summe) * 100 : 0}%`;
            return (
              <div key={o.option} className="grid grid-cols-[minmax(7rem,1fr)_2fr_auto] items-center gap-3 py-1 text-sm">
                <span>{o.option}</span>
                <span className="flex h-2.5 overflow-hidden rounded-full bg-[var(--color-inset)]" title={`gut ${o.gut} · geht so ${o.gehtSo} · schlecht ${o.schlecht}`}>
                  <i className="block h-full bg-[var(--color-success)]" style={{ width: breite(o.gut) }} />
                  <i className="block h-full bg-[var(--color-warn)]" style={{ width: breite(o.gehtSo) }} />
                  <i className="block h-full bg-[var(--color-danger)]" style={{ width: breite(o.schlecht) }} />
                </span>
                <span className="font-mono text-xs">
                  {o.gut} / {o.gehtSo} / {o.schlecht}
                </span>
              </div>
            );
          })}
        </>
      );
    case "freitext":
      return <p className="text-xs text-[var(--color-faint)]">{e.antworten} Antworten — die Texte stehen unten.</p>;
  }
}

export function UmfrageAuswertung({
  fragen,
  auswertung,
  daten,
}: {
  fragen: Frage[];
  auswertung: Auswertung;
  /** Je Name: eingeladen/erinnert (TT.MM.JJJJ) für die Teilnahme-Liste. */
  daten: Record<string, { eingeladen: string | null; erinnert: string | null }>;
}) {
  const eingeladen = auswertung.teilnahme.length;
  const fertig = auswertung.teilnahme.filter((t) => t.status === "fertig").length;
  const angefangen = auswertung.teilnahme.filter((t) => t.status === "angefangen").length;
  const mitNamen = fragen.filter((f) => f.mitNamen);
  const titel = new Map(fragen.map((f) => [f.id, f]));

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <p className="font-mono text-[11px] text-[var(--color-faint)] uppercase">Fertig</p>
          <p className="text-2xl font-bold">
            {fertig} / {eingeladen}
          </p>
        </Card>
        <Card>
          <p className="font-mono text-[11px] text-[var(--color-faint)] uppercase">Angefangen</p>
          <p className="text-2xl font-bold">{angefangen}</p>
        </Card>
        <Card>
          <p className="font-mono text-[11px] text-[var(--color-faint)] uppercase">Noch offen</p>
          <p className="text-2xl font-bold">{eingeladen - fertig - angefangen}</p>
        </Card>
      </div>

      {auswertung.fragen.map((e) => {
        const f = titel.get(e.frageId)!;
        return (
          <Card key={e.frageId} className="space-y-1">
            <p className="text-sm font-medium">
              <span className="mr-2 font-mono text-xs text-[var(--color-accent)]">{String(f.position).padStart(2, "0")}</span>
              {f.titel} {f.mitNamen ? <Badge tone="warn">mit Namen</Badge> : null}
            </p>
            <Ergebnis e={e} frage={f} teilnehmer={Math.max(1, fertig + angefangen)} />
          </Card>
        );
      })}

      <Card className="space-y-2">
        <h3 className="font-semibold">Freitext</h3>
        <p className="text-xs text-[var(--color-muted)]">
          Ohne Namen, sortiert nach Frage und Text. Mit „→ Feedback“ wird daraus ein Eintrag in der Feedback-Liste.
        </p>
        <ul className="divide-y divide-[var(--color-line)]">
          {auswertung.freitexte.map((t) => (
            <li key={`${t.antwortId}-${t.art}-${t.option ?? ""}`} className="flex items-start gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm">{t.text}</p>
                <p className="mt-0.5 text-xs text-[var(--color-faint)]">
                  Frage {titel.get(t.frageId)?.position}
                  {t.option ? ` · ${t.option}` : ""} · {t.von ?? "ohne Namen"}
                </p>
              </div>
              <AlsFeedbackKnopf eintrag={t} />
            </li>
          ))}
          {auswertung.freitexte.length === 0 ? <li className="py-2 text-sm text-[var(--color-faint)]">Noch keine Texte.</li> : null}
        </ul>
      </Card>

      <Card className="space-y-2 overflow-x-auto">
        <h3 className="font-semibold">Teilnahme</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-[var(--color-faint)]">
              <th className="py-1 pr-3 font-normal">Person</th>
              <th className="py-1 pr-3 font-normal">Status</th>
              <th className="py-1 pr-3 font-normal">eingeladen / erinnert</th>
              {mitNamen.map((f) => (
                <th key={f.id} className="py-1 pr-3 font-normal">
                  Frage {f.position}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {auswertung.teilnahme.map((t) => (
              <tr key={t.name} className="border-t border-[var(--color-line)]">
                <td className="py-1.5 pr-3">{t.name}</td>
                <td className="py-1.5 pr-3">
                  <Badge tone={t.status === "fertig" ? "success" : t.status === "angefangen" ? "warn" : "muted"}>{t.status}</Badge>
                </td>
                <td className="py-1.5 pr-3 font-mono text-xs">
                  {daten[t.name]?.eingeladen ?? "—"} / {daten[t.name]?.erinnert ?? "—"}
                </td>
                {mitNamen.map((f) => (
                  <td key={f.id} className="py-1.5 pr-3">
                    {t.mitNamen[f.id] ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
