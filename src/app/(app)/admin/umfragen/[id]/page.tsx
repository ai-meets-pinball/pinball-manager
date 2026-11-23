import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { STATUS_TON, UmfrageAuswertung } from "@/components/umfrage-auswertung";
import { FragenListe, UmfrageAktionen, UmfrageTexte } from "@/components/umfrage-editor";
import { ErinnernKnopf, NutzerAuswahl, TestmailKnopf } from "@/components/umfrage-einladen";
import { ladeAuswertung, ladeEinladbareNutzer, ladeUmfrage } from "@/db/queries/umfragen";
import { renderUmfrageMail } from "@/lib/email";
import { datumDE, datumISO } from "@/lib/format";
import { baseUrl } from "@/lib/qr-code";
import { einladenSperre, erinnernSperre, fragenSperre, loeschSperre, startProbleme } from "@/lib/umfrage";

/*
  Eine Umfrage im Admin, drei Reiter: Fragen (Kopf + Editor), Einladen (Mailtexte,
  Vorschau, Auswahl, Erinnerung), Auswertung. Alle Sperren und Gründe aus
  lib/umfrage.ts — dieselben, die die Actions prüfen.
*/
const TABS = [
  { key: "fragen", label: "Fragen" },
  { key: "einladen", label: "Einladen" },
  { key: "auswertung", label: "Auswertung" },
] as const;

const tag = (d: Date | null) => (d ? datumDE(datumISO(d)) : null);

export default async function UmfragePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab = "fragen" } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const daten = await ladeUmfrage(id);
  if (!daten) notFound();
  const { umfrage: u, fragen, teilnahmen } = daten;
  const jetzt = new Date();
  const kopf = {
    id: u.id,
    titel: u.titel,
    einleitung: u.einleitung,
    endetAm: u.endetAm ? datumISO(u.endetAm) : "",
    mailBetreff: u.mailBetreff,
    mailText: u.mailText,
    erinnerungBetreff: u.erinnerungBetreff,
    erinnerungText: u.erinnerungText,
  };
  const echte = teilnahmen.filter((t) => !t.test);
  const offene = echte.filter((t) => !t.fertigAm).length;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <Link href="/admin/umfragen" className="text-sm text-[var(--color-muted)] hover:text-[var(--color-fg)]">
          ← Umfragen
        </Link>
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {u.titel} <Badge tone={STATUS_TON[u.status]}>{u.status}</Badge>
        </h2>
        <p className="text-sm text-[var(--color-muted)]">
          {u.endetAm ? `Läuft bis ${tag(u.endetAm)}` : "Noch kein Ende gesetzt"} · {echte.filter((t) => t.fertigAm).length} von {echte.length} fertig
        </p>
      </div>

      <nav aria-label="Umfrage-Bereiche" className="flex gap-1 border-b border-[var(--color-border)]">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`?tab=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              tab === t.key ? "border-[var(--color-accent)] text-[var(--color-fg)]" : "border-transparent text-[var(--color-muted)] hover:text-[var(--color-fg)]"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "fragen" ? (
        <div className="space-y-5">
          <Card>
            <UmfrageTexte kopf={kopf} teil="kopf" />
          </Card>
          <FragenListe
            umfrageId={u.id}
            fragen={fragen}
            sperre={fragenSperre(u.status)}
            loeschSperren={Object.fromEntries(fragen.map((f) => [f.id, loeschSperre(f, fragen)]))}
          />
          <UmfrageAktionen id={u.id} status={u.status} />
        </div>
      ) : null}

      {tab === "einladen" ? (
        <div className="space-y-5">
          <Card className="space-y-3">
            <h3 className="font-semibold">Personen einladen</h3>
            <NutzerAuswahl
              umfrageId={u.id}
              nutzer={(await ladeEinladbareNutzer(u.id)).map((n) => ({ ...n, eingeladenAm: tag(n.eingeladenAm) }))}
              sperre={einladenSperre(u.status, startProbleme({ endetAm: u.endetAm }, fragen, jetzt))}
            />
          </Card>
          <Card className="space-y-3">
            <h3 className="font-semibold">Erinnern</h3>
            <p className="text-sm text-[var(--color-muted)]">Geht an alle Eingeladenen, die noch nicht „Fertig“ gedrückt haben.</p>
            <ErinnernKnopf umfrageId={u.id} offene={offene} sperre={erinnernSperre(u.status, offene)} />
          </Card>
          <Card className="space-y-3">
            <h3 className="font-semibold">Mailtexte</h3>
            <UmfrageTexte kopf={kopf} teil="mails" />
            <div className="flex flex-wrap gap-2">
              <TestmailKnopf umfrageId={u.id} art="einladung" />
              <TestmailKnopf umfrageId={u.id} art="erinnerung" />
            </div>
            {(["einladung", "erinnerung"] as const).map((art) => {
              const m = renderUmfrageMail({
                betreff: art === "einladung" ? u.mailBetreff : u.erinnerungBetreff,
                text: art === "einladung" ? u.mailText : u.erinnerungText,
                url: `${baseUrl()}/u/BEISPIEL`,
                vorname: "Max",
                endetAm: u.endetAm ?? jetzt,
              });
              return (
                <div key={art} className="space-y-1">
                  <p className="text-sm">
                    <span className="text-[var(--color-faint)]">Vorschau {art === "einladung" ? "Einladung" : "Erinnerung"} · Betreff:</span> {m.subject}
                  </p>
                  <iframe
                    title={`Vorschau der ${art === "einladung" ? "Einladungs" : "Erinnerungs"}mail`}
                    srcDoc={m.html}
                    sandbox=""
                    className="h-80 w-full rounded-[var(--radius)] border border-[var(--color-border)] bg-white"
                  />
                </div>
              );
            })}
          </Card>
        </div>
      ) : null}

      {tab === "auswertung" ? (
        <UmfrageAuswertung
          fragen={fragen}
          auswertung={await ladeAuswertung(u.id)}
          daten={Object.fromEntries(echte.map((t) => [t.name, { eingeladen: tag(t.eingeladenAm), erinnert: tag(t.erinnertAm) }]))}
        />
      ) : null}
    </div>
  );
}
