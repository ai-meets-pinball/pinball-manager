import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { STATUS_TON, UmfrageAuswertung } from "@/components/umfrage-auswertung";
import { FragenListe, UmfrageAktionen, UmfrageTexte } from "@/components/umfrage-editor";
import { ErinnernKnopf, NutzerAuswahl, TestmailKnopf } from "@/components/umfrage-einladen";
import { GruppenWahl, NachrichtBlock } from "@/components/umfrage-nachricht";
import { nachrichtSenden, nachrichtTestmail } from "@/db/actions/umfragen";
import { ladeAntwortZeilen, ladeAuswertung, ladeEinladbareNutzer, ladeTeilnahmen, ladeUmfrage } from "@/db/queries/umfragen";
import { renderUmfrageMail } from "@/lib/email";
import { datumDE, datumISO } from "@/lib/format";
import { baseUrl } from "@/lib/qr-code";
import { einladenSperre, erinnernSperre, fragenSperre, loeschSperre, optionsSchluessel, startProbleme, type Frage } from "@/lib/umfrage";
import { nachrichtGruppen } from "@/lib/umfrage-auswertung";

/*
  Eine Umfrage im Admin, vier Reiter: Fragen (Kopf + Editor), Einladen (Mailtexte,
  Vorschau, Auswahl, Erinnerung), Auswertung (mit Link zur Präsentation) und
  Nachricht (an Teilnehmende, nach einer Antwort „mit Namen" in zwei Gruppen).
  Alle Sperren und Gründe aus lib/umfrage.ts — dieselben, die die Actions prüfen.
*/
const TABS = [
  { key: "fragen", label: "Fragen" },
  { key: "einladen", label: "Einladen" },
  { key: "auswertung", label: "Auswertung" },
  { key: "nachricht", label: "Nachricht" },
] as const;

const DANKE_BETREFF = "Danke fürs Mitmachen bei der Umfrage!";
const DANKE_TEXT = [
  "Hallo {{vorname}},",
  "danke, dass du dir die Zeit für die Umfrage zum Pinball Manager genommen hast! Deine Antworten helfen sehr bei der Entscheidung, was als Nächstes kommt.",
  "Die Ergebnisse werten wir gerade aus und teilen sie bald mit dir.",
  "Viele Grüße\nFrank",
].join("\n\n");

const tag = (d: Date | null) => (d ? datumDE(datumISO(d)) : null);

export default async function UmfragePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; gruppe?: string }>;
}) {
  const { id } = await params;
  const { tab = "fragen", gruppe } = await searchParams;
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
        <div className="space-y-3">
          <p className="text-sm">
            <a href={`/praesentation/umfragen/${u.id}`} target="_blank" rel="noopener" className="text-[var(--color-accent)] underline underline-offset-2">
              Präsentation ↗
            </a>{" "}
            <span className="text-[var(--color-muted)]">— anonym, zum Zeigen vor der Gruppe: Zählungen, Themen und Maßnahmen, keine Namen und keine Zitate.</span>
          </p>
        <UmfrageAuswertung
          fragen={fragen}
          auswertung={await ladeAuswertung(u.id)}
          daten={Object.fromEntries(echte.map((t) => [t.name, { eingeladen: tag(t.eingeladenAm), erinnert: tag(t.erinnertAm) }]))}
        />
        </div>
      ) : null}

      {tab === "nachricht" ? <NachrichtReiter umfrageId={u.id} fragen={fragen} echte={echte} gruppe={gruppe} /> : null}
    </div>
  );
}

/** Reiter „Nachricht": Gruppen aus nachrichtGruppen (lib/umfrage-auswertung.ts). */
async function NachrichtReiter({
  umfrageId,
  fragen,
  echte,
  gruppe,
}: {
  umfrageId: string;
  fragen: Frage[];
  echte: Awaited<ReturnType<typeof ladeTeilnahmen>>;
  gruppe: string | undefined;
}) {
  // Gruppen nur nach Einzelauswahl-Fragen „mit Namen"; vorgewählt ist die
  // erste Option der letzten solchen Frage (in der Vorlage: Stammtisch → „ja, gerne").
  const optionen = fragen.flatMap((f) =>
    f.mitNamen && f.einstellungen.typ === "einzel"
      ? f.einstellungen.optionen.map((o) => ({
          wert: `${f.id}|${optionsSchluessel(o)}`,
          label: `Frage ${f.position} · ${f.titel} → ${o.gruppe ? `${o.gruppe} ` : ""}${o.label}`,
          frage: f,
          schluessel: optionsSchluessel(o),
          kurz: o.label,
        }))
      : [],
  );
  if (optionen.length === 0) {
    return <Card className="text-sm text-[var(--color-muted)]">Diese Umfrage hat keine Einzelauswahl-Frage „mit Namen“ — es gibt nichts, wonach sich Gruppen bilden ließen.</Card>;
  }
  const letzte = optionen.filter((o) => o.frage.id === optionen[optionen.length - 1].frage.id)[0];
  const wahl = optionen.find((o) => o.wert === gruppe) ?? letzte;
  const g = nachrichtGruppen(wahl.frage, echte, await ladeAntwortZeilen(echte.map((t) => t.id)), wahl.schluessel);
  const person = (t: (typeof echte)[number]) => ({ id: t.userId, name: t.name, email: t.email });
  const senden = nachrichtSenden.bind(null, umfrageId);
  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--color-muted)]">
        Geht nur an Personen, die mitgemacht haben (mindestens eine Antwort). Alle sind vorausgewählt — wer schon anders
        eingeladen ist, einfach abwählen. Erst „Testmail an mich“, dann verschicken.
      </p>
      <GruppenWahl optionen={optionen.map(({ wert, label }) => ({ wert, label }))} aktuell={wahl.wert} />
      <Card key={`${wahl.wert}-treffer`}>
        <NachrichtBlock titel={`„${wahl.kurz}“`} senden={senden} testmail={nachrichtTestmail} personen={g.treffer.map(person)} />
      </Card>
      <Card key={`${wahl.wert}-andere`}>
        <NachrichtBlock
          titel="Alle anderen Teilnehmenden"
          senden={senden}
          testmail={nachrichtTestmail}
          personen={g.andere.map(person)}
          betreffStandard={DANKE_BETREFF}
          textStandard={DANKE_TEXT}
        />
      </Card>
    </div>
  );
}
