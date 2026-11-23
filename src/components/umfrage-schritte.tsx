"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { antwortSpeichern, fertigMelden } from "@/db/actions/umfrage-antwort";
import {
  bewertbareOptionen,
  fortschritt,
  istBeantwortet,
  optionsSchluessel,
  relevant,
  type AntwortWert,
  type EinzelOption,
  type Frage,
  type Urteil,
} from "@/lib/umfrage";

/*
  Die Umfrage für Teilnehmer: Frage für Frage, am Handy zuerst. Jede Antwort
  geht sofort an den Server (antwortSpeichern), Freitext nach kurzer Pause und
  spätestens beim Weiterblättern. Welche Frage dran ist (die Bewertung entfällt
  ohne gewählte Funktion) und was als beantwortet zählt, entscheidet
  lib/umfrage.ts — dieselben Regeln wie in der Auswertung.
*/

type Ort = "start" | "fertig" | string; // sonst: id der aktuellen Frage
type Status = { art: "ruhe" } | { art: "speichert" } | { art: "gespeichert" } | { art: "fehler"; text: string };

const WEITER_MS = 450;
const TIPP_MS = 800;

const chip = (an: boolean) =>
  `min-h-10 rounded-full border px-3.5 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
    an
      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-fg)]"
      : "border-[var(--color-border)] bg-[var(--color-surface-2)] hover:border-[var(--color-faint)]"
  }`;
const feld =
  "w-full rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-[15px] outline-none focus:border-[var(--color-accent)]";

export function UmfrageSchritte(props: {
  token: string;
  titel: string;
  einleitung: string;
  vorname: string;
  endetAm: string | null;
  fragen: Frage[];
  antworten: Record<string, AntwortWert>;
  test: boolean;
  schonFertig: boolean;
}) {
  const { token, fragen } = props;
  const [antworten, setAntworten] = useState<Record<string, AntwortWert>>(props.antworten);
  const [ort, setOrt] = useState<Ort>("start");
  const [status, setStatus] = useState<Status>({ art: "ruhe" });
  const [, startTransition] = useTransition();
  const weiterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tippTimer = useRef<{ frageId: string; wert: AntwortWert; timer: ReturnType<typeof setTimeout> } | null>(null);

  const karte = new Map(Object.entries(antworten));
  const sichtbar = fragen.filter((f) => relevant(f, karte, fragen));
  const { beantwortet, relevant: gesamt } = fortschritt(fragen, karte);
  const index = sichtbar.findIndex((f) => f.id === ort);
  const frage = index >= 0 ? sichtbar[index] : undefined;
  const bis = props.endetAm ? `bis zum ${props.endetAm}` : "bis zum Ende der Umfrage";

  function senden(frageId: string, wert: AntwortWert) {
    setStatus({ art: "speichert" });
    startTransition(async () => {
      const r = await antwortSpeichern(token, frageId, wert);
      setStatus(r.ok ? { art: "gespeichert" } : { art: "fehler", text: r.grund });
    });
  }

  function tippenNachholen() {
    const offen = tippTimer.current;
    if (!offen) return;
    clearTimeout(offen.timer);
    tippTimer.current = null;
    senden(offen.frageId, offen.wert);
  }

  /** Antwort übernehmen; `getippt` = Freitext → erst nach kurzer Pause senden. */
  function antworte(f: Frage, wert: AntwortWert, getippt = false) {
    setAntworten((a) => ({ ...a, [f.id]: wert }));
    if (!getippt) {
      if (tippTimer.current?.frageId === f.id) {
        clearTimeout(tippTimer.current.timer);
        tippTimer.current = null;
      }
      senden(f.id, wert);
      return;
    }
    if (tippTimer.current && tippTimer.current.frageId !== f.id) tippenNachholen();
    if (tippTimer.current) clearTimeout(tippTimer.current.timer);
    tippTimer.current = { frageId: f.id, wert, timer: setTimeout(tippenNachholen, TIPP_MS) };
  }

  function gehe(neu: Ort) {
    if (weiterTimer.current) clearTimeout(weiterTimer.current);
    tippenNachholen();
    setOrt(neu);
    window.scrollTo({ top: 0 });
  }

  function naechste(nach: Frage[]) {
    const i = nach.findIndex((f) => f.id === ort);
    return i >= 0 && i + 1 < nach.length ? nach[i + 1].id : null;
  }

  function weiter() {
    const n = naechste(sichtbar);
    if (n) return gehe(n);
    tippenNachholen();
    startTransition(async () => {
      const r = await fertigMelden(token);
      if (r.ok) gehe("fertig");
      else setStatus({ art: "fehler", text: r.grund });
    });
  }

  function zurueck() {
    gehe(index > 0 ? sichtbar[index - 1].id : "start");
  }

  /** Einzelauswahl/Skala: kurz zeigen, was gewählt ist, dann von selbst weiter. */
  function gleichWeiter(f: Frage, nachher: Record<string, AntwortWert>) {
    if (weiterTimer.current) clearTimeout(weiterTimer.current);
    const nach = fragen.filter((x) => relevant(x, new Map(Object.entries(nachher)), fragen));
    weiterTimer.current = setTimeout(() => {
      const i = nach.findIndex((x) => x.id === f.id);
      if (i >= 0 && i + 1 < nach.length) gehe(nach[i + 1].id);
      else weiter();
    }, WEITER_MS);
  }

  if (ort === "start") {
    return (
      <section className="space-y-4">
        {props.test ? <TestBand /> : null}
        <p className="font-mono text-[11px] tracking-widest text-[var(--color-faint)] uppercase">Umfrage · persönlicher Link</p>
        <h1 className="text-[28px] leading-tight font-bold">{props.titel}</h1>
        <p className="text-[var(--color-muted)]">
          Hallo {props.vorname} — {props.einleitung} {gesamt} kurze Fragen, eine nach der anderen. Meist reicht ein Tipp: etwa 2
          Minuten, mit ein paar Sätzen dazu etwa 5.
        </p>
        <p className="text-sm text-[var(--color-faint)]">
          Nichts ist Pflicht. Jede Antwort wird sofort gespeichert — du kannst jederzeit aufhören und {bis} weitermachen oder ändern.
          In der Auswertung erscheinen deine Antworten ohne deinen Namen.
        </p>
        {props.schonFertig ? (
          <p className="text-sm text-[var(--color-success)]">Du hast schon geantwortet — danke! Ändern geht {bis}.</p>
        ) : null}
        <Button type="button" onClick={() => sichtbar[0] && gehe(sichtbar[0].id)}>
          {props.schonFertig ? "Antworten durchsehen" : "Los geht's"}
        </Button>
      </section>
    );
  }

  if (ort === "fertig" || !frage) {
    return (
      <section className="space-y-4 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
        {props.test ? <TestBand /> : null}
        <p className="font-mono text-[11px] tracking-widest text-[var(--color-faint)] uppercase">Fertig</p>
        <h1 className="text-[28px] font-bold">Danke, {props.vorname}!</h1>
        <p className="text-[var(--color-muted)]">
          Du hast {beantwortet} von {gesamt} Fragen beantwortet. Alles ist gespeichert — über denselben Link kannst du {bis} noch
          etwas ändern.
        </p>
        <Button type="button" variant="secondary" onClick={() => sichtbar[0] && gehe(sichtbar[0].id)}>
          Antworten durchsehen
        </Button>
      </section>
    );
  }

  const wert = antworten[frage.id];
  const beantwortetJetzt = istBeantwortet(frage, wert, karte, fragen);
  const letzte = index === sichtbar.length - 1;

  return (
    <section className="space-y-4">
      {props.test ? <TestBand /> : null}
      <div>
        <div className="h-1 overflow-hidden rounded-full bg-[var(--color-inset)]">
          <i className="block h-full bg-[var(--color-accent)] transition-[width]" style={{ width: `${(index / sichtbar.length) * 100}%` }} />
        </div>
        <p className="mt-1.5 flex justify-between font-mono text-[11px] text-[var(--color-faint)]">
          <span>
            Frage {index + 1} von {sichtbar.length}
          </span>
          <span aria-live="polite" className={status.art === "fehler" ? "text-[var(--color-danger)]" : ""}>
            {status.art === "speichert" ? "speichert …" : status.art === "gespeichert" ? "✓ gespeichert" : status.art === "fehler" ? status.text : ""}
          </span>
        </p>
      </div>

      <div key={frage.id} className="min-h-64 space-y-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        {frage.abschnitt ? (
          <p className="font-mono text-[11px] tracking-widest text-[var(--color-faint)] uppercase">{frage.abschnitt}</p>
        ) : null}
        <h2 className="text-xl leading-snug font-medium">{frage.titel}</h2>
        {frage.hinweis ? <p className="text-sm text-[var(--color-faint)]">{frage.hinweis}</p> : null}
        {frage.ausklappTitel && frage.ausklappText ? <Ausklapp titel={frage.ausklappTitel} text={frage.ausklappText} /> : null}
        {frage.mitNamen ? <p className="text-xs text-[var(--color-faint)]">Diese Antwort sieht der Admin mit deinem Namen.</p> : null}

        <Eingabe
          frage={frage}
          wert={wert}
          karte={karte}
          fragen={fragen}
          antworte={(w, getippt) => {
            antworte(frage, w, getippt);
            const springt =
              !getippt &&
              ((w.typ === "einzel" && !einzelOption(frage, w.option)?.mitFeld) || w.typ === "skala") &&
              !(wert && JSON.stringify(wert) === JSON.stringify(w));
            if (springt) gleichWeiter(frage, { ...antworten, [frage.id]: w });
          }}
        />
      </div>

      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" onClick={zurueck}>
          Zurück
        </Button>
        <span className="flex-1" />
        <Button type="button" variant={beantwortetJetzt || letzte ? "primary" : "secondary"} onClick={weiter}>
          {letzte ? "Fertig" : beantwortetJetzt ? "Weiter" : "Überspringen"}
        </Button>
      </div>
    </section>
  );
}

function einzelOption(f: Frage, schluessel: string): EinzelOption | undefined {
  return f.einstellungen.typ === "einzel" ? f.einstellungen.optionen.find((o) => optionsSchluessel(o) === schluessel) : undefined;
}

function TestBand() {
  return (
    <p className="rounded-[var(--radius)] bg-[var(--color-warn)] px-3 py-1.5 text-center text-sm font-medium text-[var(--color-primary-fg)]">
      Testlauf — zählt nicht
    </p>
  );
}

function Ausklapp({ titel, text }: { titel: string; text: string }) {
  const zeilen = text.split("\n").map((z) => z.trim()).filter(Boolean);
  const liste = zeilen.every((z) => z.startsWith("- "));
  return (
    <details className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-2)] text-sm">
      <summary className="cursor-pointer px-3 py-2.5 text-[var(--color-accent)]">{titel}</summary>
      {liste ? (
        <ul className="list-disc space-y-1 px-3 pb-3 pl-8 text-[var(--color-muted)]">
          {zeilen.map((z) => (
            <li key={z}>{z.slice(2)}</li>
          ))}
        </ul>
      ) : (
        <div className="space-y-2 px-3 pb-3 text-[var(--color-muted)]">
          {zeilen.map((z) => (
            <p key={z}>{z}</p>
          ))}
        </div>
      )}
    </details>
  );
}

function Eingabe({
  frage,
  wert,
  karte,
  fragen,
  antworte,
}: {
  frage: Frage;
  wert: AntwortWert | undefined;
  karte: Map<string, AntwortWert>;
  fragen: Frage[];
  antworte: (w: AntwortWert, getippt?: boolean) => void;
}) {
  const e = frage.einstellungen;
  switch (e.typ) {
    case "einzel": {
      const w = wert?.typ === "einzel" ? wert : undefined;
      const gruppen: { gruppe: string | undefined; optionen: EinzelOption[] }[] = [];
      for (const o of e.optionen) {
        const letzte = gruppen[gruppen.length - 1];
        if (letzte && letzte.gruppe === o.gruppe) letzte.optionen.push(o);
        else gruppen.push({ gruppe: o.gruppe, optionen: [o] });
      }
      const gewaehlt = w ? einzelOption(frage, w.option) : undefined;
      return (
        <div className="space-y-3">
          {gruppen.map((g, i) => (
            <div key={`${g.gruppe ?? ""}-${i}`} className="space-y-1.5">
              {g.gruppe ? <p className="text-sm text-[var(--color-faint)]">{g.gruppe}</p> : null}
              <div className="flex flex-wrap gap-2">
                {g.optionen.map((o) => {
                  const s = optionsSchluessel(o);
                  return (
                    <button key={s} type="button" aria-pressed={w?.option === s} className={chip(w?.option === s)} onClick={() => antworte({ typ: "einzel", option: s })}>
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {gewaehlt?.mitFeld && w ? (
            <input
              className={`${feld} max-w-56`}
              inputMode="decimal"
              aria-label={gewaehlt.label}
              placeholder="Betrag in €"
              defaultValue={w.text ?? ""}
              onChange={(ev) => antworte({ typ: "einzel", option: w.option, text: ev.target.value }, true)}
            />
          ) : null}
        </div>
      );
    }
    case "mehrfach": {
      const w = wert?.typ === "mehrfach" ? wert : { typ: "mehrfach" as const, optionen: [] as string[] };
      const exklusivAn = !!e.exklusiv && w.optionen.includes(e.exklusiv);
      const toggle = (o: string) => {
        let neu: string[];
        if (o === e.exklusiv) neu = exklusivAn ? [] : [o];
        else neu = w.optionen.includes(o) ? w.optionen.filter((x) => x !== o) : [...w.optionen.filter((x) => x !== e.exklusiv), o];
        const grundBleibt = !!e.exklusiv && neu.includes(e.exklusiv) && !!w.grund;
        antworte({
          typ: "mehrfach",
          optionen: neu,
          ...(w.sonstiges ? { sonstiges: w.sonstiges } : {}),
          ...(grundBleibt ? { grund: w.grund } : {}),
        });
      };
      const voll = !!e.max && w.optionen.length >= e.max;
      return (
        <div className="space-y-3">
          {e.max ? <p className="text-sm text-[var(--color-faint)]">{w.optionen.length} von {e.max} gewählt.</p> : null}
          <div className="flex flex-wrap gap-2">
            {e.optionen.map((o) => {
              const an = w.optionen.includes(o);
              return (
                <button key={o} type="button" aria-pressed={an} disabled={!an && voll && o !== e.exklusiv} className={chip(an)} onClick={() => toggle(o)}>
                  {o}
                </button>
              );
            })}
          </div>
          {exklusivAn && e.exklusivFrage ? (
            <label className="block space-y-1.5 text-sm text-[var(--color-faint)]">
              <span>{e.exklusivFrage} (optional)</span>
              <textarea className={`${feld} min-h-22`} defaultValue={w.grund ?? ""} onChange={(ev) => antworte({ ...w, grund: ev.target.value }, true)} />
            </label>
          ) : null}
          {e.sonstiges ? (
            <input className={feld} placeholder={e.sonstiges} aria-label={e.sonstiges} defaultValue={w.sonstiges ?? ""} onChange={(ev) => antworte({ ...w, sonstiges: ev.target.value }, true)} />
          ) : null}
        </div>
      );
    }
    case "skala": {
      const w = wert?.typ === "skala" ? wert.zahl : null;
      const stufen = Array.from({ length: e.bis - e.von + 1 }, (_, i) => e.von + i);
      return (
        <div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${stufen.length}, minmax(0, 1fr))` }}>
            {stufen.map((z) => (
              <button
                key={z}
                type="button"
                aria-pressed={w === z}
                aria-label={`${frage.titel}: ${z}`}
                className={`min-h-11 rounded-[var(--radius)] border font-mono text-sm ${
                  w === z ? "border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-fg)]" : "border-[var(--color-border)] bg-[var(--color-surface-2)]"
                }`}
                onClick={() => antworte({ typ: "skala", zahl: z })}
              >
                {z}
              </button>
            ))}
          </div>
          <p className="mt-1.5 flex justify-between text-xs text-[var(--color-faint)]">
            <span>
              {e.von}
              {e.linksText ? ` · ${e.linksText}` : ""}
            </span>
            <span>
              {e.bis}
              {e.rechtsText ? ` · ${e.rechtsText}` : ""}
            </span>
          </p>
        </div>
      );
    }
    case "bewertung": {
      const w = wert?.typ === "bewertung" ? wert : { typ: "bewertung" as const, je: {} as Record<string, { urteil?: Urteil; satz?: string }> };
      const setze = (o: string, teil: { urteil?: Urteil; satz?: string }, getippt = false) =>
        antworte({ typ: "bewertung", je: { ...w.je, [o]: { ...w.je[o], ...teil } } }, getippt);
      return (
        <div className="divide-y divide-dashed divide-[var(--color-line)]">
          {bewertbareOptionen(frage, karte, fragen).map((o) => {
            const u = w.je[o]?.urteil;
            const knopf = (v: Urteil, inhalt: React.ReactNode) => (
              <button
                type="button"
                aria-label={v}
                title={v}
                aria-pressed={u === v}
                className={`inline-flex min-h-10 min-w-11 items-center justify-center rounded-[var(--radius)] border px-2.5 text-[13px] ${
                  u === v ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-fg)]" : "border-[var(--color-border)] bg-[var(--color-surface-2)]"
                }`}
                onClick={() => setze(o, { urteil: u === v ? undefined : v })}
              >
                {inhalt}
              </button>
            );
            return (
              <div key={o} className="grid grid-cols-[1fr_auto] items-center gap-2 py-2.5">
                <span>{o}</span>
                <span className="flex gap-1">
                  {knopf("gut", <ThumbsUp size={18} />)}
                  {knopf("geht so", "geht so")}
                  {knopf("schlecht", <ThumbsDown size={18} />)}
                </span>
                <input
                  className={`${feld} col-span-2`}
                  placeholder="Ein Satz dazu (optional)"
                  aria-label={`${o}: ein Satz dazu`}
                  defaultValue={w.je[o]?.satz ?? ""}
                  onChange={(ev) => setze(o, { satz: ev.target.value }, true)}
                />
              </div>
            );
          })}
        </div>
      );
    }
    case "freitext": {
      const w = wert?.typ === "freitext" ? wert.text : "";
      return (
        <textarea
          className={`${feld} min-h-28`}
          aria-label={frage.titel}
          placeholder={e.platzhalter}
          defaultValue={w}
          onChange={(ev) => antworte({ typ: "freitext", text: ev.target.value }, true)}
        />
      );
    }
  }
}
