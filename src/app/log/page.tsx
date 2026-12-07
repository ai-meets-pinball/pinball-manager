import Link from "next/link";
import { MarketingFooter, MarketingNav } from "@/components/site-chrome";
import { baseUrl, erzeugeQrSvgFuerUrl } from "@/lib/qr-code";
import { DEFAULT_PROMPTS, PROMPT_KEYS, type PromptKey } from "@/lib/prompts";
import { ilike } from "drizzle-orm";
import { db } from "@/db";
import { clubs } from "@/db/schema";

/*
  Öffentliche „Log"-Seite (Änderungsprotokoll) — bewusst NICHT in der Navigation
  verlinkt, nur per /log erreichbar. Nutzerorientierte Neuerungen: oben der
  jüngste Abschnitt (`neu`), darunter die älteren samt Beispiel-QR-Etiketten
  (die QR-Fehlermeldung war das Highlight im August). Design folgt der
  Startseite (Tokens, hell/dunkel).
*/
export const metadata = {
  title: "Änderungsprotokoll — Pinball Manager",
  description: "Was seit dem Sommer 2026 neu dazugekommen ist.",
};

const hairlineGrid =
  "gap-px border border-[var(--color-border)] bg-[var(--color-border)]";

const qrFeatures = [
  {
    titel: "Druck-Studio",
    text: "Eigene Etikettenmaße, herstellerspezifische Scorecards, A4 mit Schnittmarken und optional ein Logo — Vereins- oder persönliches.",
  },
  {
    titel: "Fotos anhängen",
    text: "Zur Meldung passen mehrere Fotos — direkt vom Handy am Gerät, auch als Gast.",
  },
  {
    titel: "Ohne Konto",
    text: "Gäste melden mit Namen und Symptom. Ein Login ist bevorzugt, aber keine Voraussetzung.",
  },
  {
    titel: "Sammel-QR",
    text: "Ein Code für eine ganze Sammlung (Club oder privat): erst Gerät aus einer Liste wählen, dann melden — gekennzeichnet als »aus Liste gewählt«.",
  },
];

/* September bis November 2026 — der jüngste Abschnitt, steht oben. */
const neu = [
  {
    eyebrow: "Tempo · nach der Umfrage",
    items: [
      "Häufigster Wunsch der Umfrage: schnellere Seiten. Die App läuft jetzt in Frankfurt, direkt neben der Datenbank, statt in den USA.",
      "Jede Seite fragt die Datenbank deutlich seltener; die Maschinenseite lädt nur noch den Reiter, der gerade offen ist.",
      "Hochgeladene Fotos gibt es in drei Größen: Listen zeigen eine kleine, Antippen öffnet eine mittlere, das Original bleibt über einen eigenen Knopf erreichbar.",
      "Nach jedem Klick zeigt ein Spinner sofort, dass etwas passiert.",
    ],
  },
  {
    eyebrow: "Handbuch & Wissen",
    items: [
      "Handbuch direkt an einem Modell auswerten — auch ohne eigene Maschine dieses Modells.",
      "Auch große Handbücher lassen sich auswerten. Das PDF wird weiterhin nicht gespeichert, nur die Tabellen daraus.",
      "Tipps haben eine eigene Seite mit einfacher Formatierung; die Wissensbasis lässt sich nach Modell, Baujahr und Generation sortieren.",
      "Geteilte Reparaturen bleiben als Tipp am Modell erhalten, wenn die Maschine gelöscht wird.",
    ],
  },
  {
    eyebrow: "Fehler & Reparaturen",
    items: [
      "Aus der Umfrage: ein Klick auf einen Fehler in der Übersicht führt direkt zu diesem Fehler; die offenen Fehler lassen sich als Liste drucken oder als PDF weitergeben.",
      "Am Handy bricht ein langer Fehlertext nicht mehr Buchstabe für Buchstabe um.",
      "Suche nach Fehlern und Lösungen im Fehler-Reiter.",
      "Neuen Fehler direkt aus der Übersicht anlegen; offene Fehler stehen auch in der Maschinenliste.",
      "Die Lösung aus der Reparatur steht direkt am Fehler.",
      "Fehler nach Priorität sortiert, Melder wählbar, Mail an die Eigentümer bei einem neuen Fehler.",
    ],
  },
  {
    eyebrow: "Betrieb",
    items: [
      "Termine je Gerät mit Erinnerung per E-Mail.",
      "Dokumente je Gerät: Links, Notizen und Dateien.",
      "Kaufdatum je Maschine.",
      "Sammel-QR mit Suche; QR-Etiketten als ganzer Bogen.",
    ],
  },
  {
    eyebrow: "Mitmachen",
    items: [
      "Umfragen mit persönlichem Link — ohne Anmeldung zu beantworten.",
      "Die Ergebnisse der Umfrage stehen öffentlich unter /ergebnisse — samt dem, was daraus geworden ist.",
      "Eine Club-Einladung nutzt ein bestehendes Konto, statt ein zweites anzulegen.",
      "Anleitung mit Suche und einem Einstiegs-Leitfaden je Zielgruppe.",
    ],
  },
  {
    eyebrow: "Bedienung",
    items: [
      "Am Handy eine Leiste unten für die wichtigsten Bereiche.",
      "Filter, Sortierung und Ansicht bleiben erhalten; sortiert wird per Klick auf den Tabellenkopf.",
      "Ein „Verwalten“ für Sammel-Aktionen statt zweier Leisten.",
      "„Nach oben“-Knopf auf allen Seiten.",
    ],
  },
];

const updates = [
  {
    eyebrow: "Melden per QR",
    items: [
      "Sammel-QR für eine ganze Sammlung — für einen Club oder die eigene private Sammlung: Der Code führt zuerst auf eine Geräteauswahl, dann wird gemeldet.",
      "Fehlermeldungen tragen jetzt ein Kennzeichen, WIE sie kamen — direkt am Gerät gescannt oder aus der Sammlungsliste gewählt.",
      "Persönliches Logo für Einzelpersonen: erscheint auf den QR-Etiketten der eigenen Maschinen und der Sammlung (bisher nur Vereine).",
      "Mehrere Maschinen auf einmal löschen (Sammel-Auswahl in der Maschinenliste, mit Rückfrage).",
    ],
  },
  {
    eyebrow: "Handbuch & Wissen",
    items: [
      "Handbuch (PDF) per KI in Referenztabellen umwandeln — Spulen, Schalter, Lampen, Sicherungen, Teile, Regeln, Schrauben, Gummi, Elektronik. Das PDF wird dabei nicht gespeichert.",
      "Alternative ganz ohne KI: fertiges JSON aus dem eigenen ChatGPT-/Claude-Abo einfügen.",
      "Troubleshooting-Guides je Modell; Wissen privat, im Club oder öffentlich teilen.",
    ],
  },
  {
    eyebrow: "Betrieb & Wartung",
    items: [
      "Betriebsstatus je Maschine — spielbereit, eingeschränkt oder außer Betrieb, automatisch aus offenen Fehlern oder manuell gesetzt.",
      "Übersicht mit Kennzahlen: offene und kritische Fehler, letzte Wartung, nicht spielbereite Geräte.",
      "Wartungspläne mit Fälligkeiten und Erinnerungen.",
    ],
  },
  {
    eyebrow: "Clubs & Rollen",
    items: [
      "Mehrere Clubs, mehrere Besitzer je Gerät, eigenes Vereins-Logo.",
      "Rollen klarer getrennt: Club-Rollen gelten je Club, globale plattformweit — eine Person kann mehrere halten.",
    ],
  },
  {
    eyebrow: "App & Qualität",
    items: [
      "Feedback und Fehlermeldungen direkt in der App.",
      "Aufgeräumte Maschinen-Detailseite und kompaktere Übersicht.",
      "Ausstattung/Add-ons je Gerät im Bearbeiten-Formular pflegen — Shaker, Topper, farbige LEDs und dergleichen (Name + optionale Notiz); auf der Detailseite nur angezeigt.",
      "Beim Bearbeiten bleibt ein gewähltes Modell sichtbar statt es erneut suchen zu müssen.",
      "Sicherheits-Review mit gehärteten Uploads und Zugriffsprüfungen.",
    ],
  },
];

const roadmap = [
  {
    titel: "KI-Fehlerdiagnose",
    text: "Aus Symptom, Handbuch-Fakten und Reparatur-Historie wahrscheinliche Ursachen und passende Teile vorschlagen.",
  },
  {
    titel: "Bauteil per Foto erkennen",
    text: "Foto eines Bauteils hochladen → Identifikation und Hinweis auf passenden Ersatz.",
  },
  {
    titel: "Mehr Club-Funktionen",
    text: "Gemeinsame Abläufe, feinere Rollen und Benachrichtigungen für Vereine.",
  },
  {
    titel: "Mobiler Feinschliff",
    text: "Noch flüssiger direkt am Automaten — dort, wo tatsächlich repariert wird.",
  },
];

/* Eine Prompt-„Karte": der ECHTE aktuelle Standard-Prompt aus der Registry
   (kein hartkodierter Dummy) samt Override-Reichweiten. lib/prompts.ts ist
   bewusst DB-frei, darum hier direkt nutzbar. */
function PromptKarte({ pk }: { pk: PromptKey }) {
  const p = DEFAULT_PROMPTS[pk];
  const scopes = [
    "global",
    ...(p.herstellerScoped ? ["Hersteller"] : []),
    ...(p.generationScoped ? ["Generation"] : []),
  ];
  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="mb-1 flex flex-wrap items-baseline gap-2">
        <span className="text-[13px] font-bold">{p.label}</span>
        <span className="font-mono text-[10px] text-[var(--color-faint)]">{pk}</span>
      </div>
      <p className="mb-2 text-[12px] leading-[1.55] text-[var(--color-muted)]">
        {p.beschreibung}
      </p>
      <div className="mb-2.5 font-mono text-[10px] text-[var(--color-faint)]">
        Überschreibbar: {scopes.join(" · ")}
      </div>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-[6px] bg-[var(--color-surface-2)] p-3 font-mono text-[11.5px] leading-[1.55] text-[var(--color-muted)]">
{p.vorlage}
      </pre>
    </div>
  );
}

/* Raster aus Themen-Kacheln mit je einer Punktliste. */
function NeuerungenRaster({
  gruppen,
}: {
  gruppen: { eyebrow: string; items: string[] }[];
}) {
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 ${hairlineGrid}`}>
      {gruppen.map((u) => (
        <div key={u.eyebrow} className="bg-[var(--color-surface)] p-7">
          <div className="mb-3.5 font-mono text-[11px] uppercase tracking-[1px] text-[var(--color-faint)]">
            {u.eyebrow}
          </div>
          <ul className="space-y-2.5">
            {u.items.map((it, i) => (
              <li
                key={i}
                className="flex gap-2.5 text-[14px] leading-[1.6] text-[var(--color-muted)]"
              >
                <span className="mt-[9px] h-[5px] w-[5px] flex-none rounded-full bg-[var(--color-accent)]" />
                <span>{it}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default async function LogPage() {
  const beispiele = await Promise.all(
    [
      { name: "Godzilla (Pro)", url: `${baseUrl()}/features` },
      { name: "Medieval Madness", url: baseUrl() },
      { name: "Attack From Mars", url: `${baseUrl()}/preview` },
    ].map(async (b) => ({ ...b, svg: await erzeugeQrSvgFuerUrl(b.url) })),
  );

  // Beispiel-Scorecard mit dem echten Vereinslogo (falls vorhanden). Defensiv:
  // schlägt die DB-Abfrage fehl oder fehlt das Logo, bleibt es leer — die
  // öffentliche Log-Seite darf daran nie scheitern.
  let clubLogo: string | null = null;
  try {
    const club = await db.query.clubs.findFirst({
      where: ilike(clubs.name, "%FlipperFreunde Fellbach%"),
      columns: { logoUrl: true },
    });
    clubLogo = club?.logoUrl ?? null;
  } catch {
    clubLogo = null;
  }
  const qrScorecard = await erzeugeQrSvgFuerUrl(baseUrl());

  return (
    <div className="min-h-screen">
      <MarketingNav />

      {/* ===== HERO ===== */}
      <section className="mx-auto max-w-[1000px] px-5 pb-12 pt-16 sm:px-12 md:pt-[88px]">
        <div className="mb-[22px] font-mono text-xs uppercase tracking-[1px] text-[var(--color-faint)]">
          Änderungsprotokoll · August bis November 2026
        </div>
        <h1 className="mb-[22px] text-[34px] font-bold leading-[1.18] tracking-[-0.5px] sm:text-[46px]">
          Was neu dazugekommen ist.
        </h1>
        <p className="max-w-[560px] text-[17px] leading-[1.7] text-[var(--color-muted)]">
          Oben das Jüngste: schnellere Seiten nach der Umfrage, Handbücher
          direkt am Modell, die Suche nach Fehlern. Darunter der Stand vom
          August mit der Fehlermeldung per QR-Code.
        </p>
      </section>

      {/* ===== JÜNGSTER ABSCHNITT ===== */}
      <section className="mx-auto max-w-[1200px] border-t border-[var(--color-border)] px-5 py-[60px] sm:px-12">
        <div className="mb-10 max-w-[640px]">
          <div className="mb-3 font-mono text-xs uppercase tracking-[1px] text-[var(--color-accent)]">
            September bis November 2026
          </div>
          <h2 className="text-[26px] font-bold tracking-[-0.3px] sm:text-[30px]">
            Schneller, und näher am Handbuch.
          </h2>
        </div>
        <NeuerungenRaster gruppen={neu} />
      </section>

      {/* ===== QR-HIGHLIGHT ===== */}
      <section className="mx-auto max-w-[1200px] border-t border-[var(--color-border)] px-5 py-[60px] sm:px-12">
        <div className="mb-10 max-w-[640px]">
          <div className="mb-3 font-mono text-xs uppercase tracking-[1px] text-[var(--color-accent)]">
            August 2026 · QR-Fehlermeldung
          </div>
          <h2 className="mb-3.5 text-[26px] font-bold tracking-[-0.3px] sm:text-[30px]">
            Fehler melden — direkt am Gerät.
          </h2>
          <p className="text-[15px] leading-[1.65] text-[var(--color-muted)]">
            Jede Maschine bekommt ein QR-Etikett. Wer den Code scannt, landet auf
            einer öffentlichen Melde-Seite: Symptom beschreiben, Namen angeben —
            fertig. Priorität und Status vergibt anschließend der Betreiber.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {beispiele.map((b) => (
            <div
              key={b.name}
              className="flex flex-col items-center gap-3 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
            >
              <div
                className="aspect-square w-40 rounded-lg bg-white p-3 [&>svg]:h-full [&>svg]:w-full"
                // Serverseitig erzeugtes, vertrauenswürdiges QR-SVG (qrcode-Paket).
                dangerouslySetInnerHTML={{ __html: b.svg }}
              />
              <div className="text-center">
                <div className="text-sm font-bold">{b.name}</div>
                <div className="font-mono text-[11px] uppercase tracking-[0.5px] text-[var(--color-faint)]">
                  Fehler melden
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 font-mono text-[11px] leading-[1.6] text-[var(--color-faint)]">
          Beispiel-Etiketten — diese Codes führen auf unsere Website. Am echten
          Gerät zeigt der Code direkt auf die Melde-Seite der Maschine.
        </p>

        {/* Beispiel: Scorecard im Querformat mit integriertem Vereinslogo. Die
            Karte ist bewusst auf weißem Grund (wie gedruckt) — in beiden Themes. */}
        <div className="mt-8">
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[1px] text-[var(--color-faint)]">
            Beispiel · Scorecard im Stern-Format (140 × 75 mm, Querformat)
          </div>
          {/* Aufbau wie im echten Druck-Studio (kartenInhalt in qr-print.tsx):
              zentrierte SPALTE — Name oben, Mitte QR + Vereinslogo (je eine
              Hälfte, wie „Logo links"), Melde-Hinweis unten. Stern quer 140×75.
              Weißer „gedruckter" Grund, damit der QR in beiden Themes scannt. */}
          <div className="mx-auto flex aspect-[140/75] w-[420px] max-w-full flex-col items-center gap-2 rounded-[10px] border border-[var(--color-border)] bg-white p-3 text-black shadow-[0_12px_34px_rgba(30,28,26,0.12)]">
            <p className="flex-none text-center text-[13px] font-bold leading-tight">
              Godzilla (Pro) | Stern
            </p>
            <div className="flex min-h-0 w-full flex-1 items-center justify-center gap-2">
              {clubLogo ? (
                <div className="flex h-full flex-1 items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={clubLogo}
                    alt="Logo FlipperFreunde Fellbach"
                    className="max-h-full max-w-[90%] object-contain"
                  />
                </div>
              ) : null}
              <div
                className="flex h-full flex-1 items-center justify-center [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: qrScorecard }}
              />
            </div>
            <p className="flex-none text-center text-[9px] leading-tight text-black">
              Defekt? QR scannen &amp; Fehler melden — auch ohne Konto.
            </p>
          </div>
          <p className="mt-3 font-mono text-[10px] text-[var(--color-faint)]">
            So druckt das Druck-Studio die Scorecard (Name oben, QR + Vereinslogo
            mittig, Melde-Hinweis unten) — echtes Stern-Format, Beispiel-Code
            führt zur Startseite.
          </p>
        </div>

        <div className={`mt-8 grid grid-cols-1 sm:grid-cols-3 ${hairlineGrid}`}>
          {qrFeatures.map((f) => (
            <div key={f.titel} className="bg-[var(--color-surface)] px-6 py-5">
              <h3 className="mb-1.5 text-sm font-bold">{f.titel}</h3>
              <p className="text-[13px] leading-[1.6] text-[var(--color-muted)]">
                {f.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== WEITERE NEUERUNGEN ===== */}
      <section className="mx-auto max-w-[1200px] border-t border-[var(--color-border)] px-5 py-[60px] sm:px-12">
        <div className="mb-10 max-w-[640px]">
          <div className="mb-3 font-mono text-xs uppercase tracking-[1px] text-[var(--color-faint)]">
            August 2026 · weitere Neuerungen
          </div>
          <h2 className="text-[26px] font-bold tracking-[-0.3px] sm:text-[30px]">
            Vom Handbuch bis zum Wartungsplan.
          </h2>
        </div>

        <NeuerungenRaster gruppen={updates} />
      </section>

      {/* ===== TO-DO / ROADMAP (Dummy) ===== */}
      <section className="mx-auto max-w-[1200px] border-t border-[var(--color-border)] px-5 py-[60px] sm:px-12">
        <div className="mb-10 max-w-[640px]">
          <div className="mb-3 font-mono text-xs uppercase tracking-[1px] text-[var(--color-faint)]">
            To-Do · Entwurf
          </div>
          <h2 className="text-[26px] font-bold tracking-[-0.3px] sm:text-[30px]">
            Was als Nächstes drankommt.
          </h2>
          <p className="mt-3 text-[15px] leading-[1.65] text-[var(--color-muted)]">
            Eine offene Liste, gemeinsam mit dem Stammtisch priorisiert — Dummy-Stand,
            wird noch verfeinert.
          </p>
        </div>

        {/* Highlight: die richtigen Prompts */}
        <div className="mb-4 rounded-[12px] border border-[var(--color-accent)]/40 bg-[var(--color-surface-2)] p-6 sm:p-8">
          <div className="mb-2 font-mono text-xs uppercase tracking-[1px] text-[var(--color-accent)]">
            Highlight
          </div>
          <h3 className="mb-2.5 text-[20px] font-bold">
            Die richtigen KI-Prompts finden &amp; definieren.
          </h3>
          <p className="mb-4 max-w-[660px] text-[14px] leading-[1.7] text-[var(--color-muted)]">
            Die KI-Funktionen (Handbuch auswerten, Reparaturvorschlag,
            Troubleshooting-Guides) sind nur so gut wie die Anweisungen dahinter.
            Genau daran feilen wir — hilf mit. Die Prompts unten sind der aktuelle
            Stand: Entwürfe, kein Endstand.
          </p>
          <p className="mb-5 max-w-[660px] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3 text-[13px] leading-[1.6] text-[var(--color-muted)]">
            <strong className="text-[var(--color-fg)]">Override-Funktion:</strong>{" "}
            Der Standard jedes Prompts steht im Code; Abweichungen liegen als Daten
            in der App — <em>global</em>, <em>pro Hersteller</em> oder{" "}
            <em>pro Generation</em>. Der spezifischste Treffer gewinnt, sonst der
            Standard. So lässt sich ein Prompt gezielt schärfen (z. B. für
            „Bally/Williams WPC“), ohne die anderen zu berühren.
          </p>

          {/* Featured: Reparaturvorschlag */}
          <PromptKarte pk="repair_suggestion" />

          {/* Expandable: die weiteren Prompts (echter Stand aus der Registry) */}
          <details className="group mt-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-[13px] font-semibold hover:bg-[var(--color-inset)] [&::-webkit-details-marker]:hidden">
              Weitere Prompts ansehen ({PROMPT_KEYS.length - 1})
              <span className="font-mono text-[15px] text-[var(--color-muted)] transition-transform group-open:rotate-90">
                ›
              </span>
            </summary>
            <div className="space-y-3 border-t border-[var(--color-border)] p-4">
              {PROMPT_KEYS.filter((pk) => pk !== "repair_suggestion").map((pk) => (
                <PromptKarte key={pk} pk={pk} />
              ))}
            </div>
          </details>
        </div>

        {/* Weitere To-Dos */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${hairlineGrid}`}>
          {roadmap.map((r) => (
            <div key={r.titel} className="bg-[var(--color-surface)] p-6">
              <h3 className="mb-1.5 text-base font-bold">{r.titel}</h3>
              <p className="text-[13px] leading-[1.6] text-[var(--color-muted)]">
                {r.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ===== CTA ===== */}
      <section className="mx-auto max-w-[1200px] border-t border-[var(--color-border)] px-5 pb-24 pt-[60px] text-center sm:px-12">
        <h2 className="mb-3.5 text-[26px] font-bold">Schon dabei?</h2>
        <p className="mb-6 text-[15px] text-[var(--color-muted)]">
          Melde dich an oder sieh dir an, was Pinball Manager kann.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            href="/login"
            className="rounded-[var(--radius)] bg-[var(--color-primary)] px-[26px] py-3.5 font-semibold text-[var(--color-primary-fg)] transition-colors hover:bg-[var(--color-accent)]"
          >
            Anmelden
          </Link>
          <Link
            href="/features"
            className="rounded-[var(--radius)] border border-[var(--color-border)] px-[26px] py-3.5 font-medium transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
          >
            Funktionen ansehen
          </Link>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
