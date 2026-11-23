"use client";

import { Bell, Mail, Send } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { buttonStyles } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { FormFeedback } from "@/components/ui/form-feedback";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/db/actions/form-state";
import { einladen, erinnern, umfrageTestmail } from "@/db/actions/umfragen";

/*
  Einladen und Erinnern — nur per Knopf mit Rückfrage, nichts geht von selbst.
  Die Auswahl ist LEER vorbelegt (Frank wählt, wer eingeladen wird); schon
  Eingeladene sind ausgegraut. Ergebnis: eine Zeile je Person.
*/

function Ergebnis({ state }: { state: FormState }) {
  if (state.message) return <p className="text-sm whitespace-pre-line text-[var(--color-success)]">{state.message}</p>;
  return <FormFeedback state={state} />;
}

export function NutzerAuswahl({
  umfrageId,
  nutzer,
  sperre,
}: {
  umfrageId: string;
  nutzer: { id: string; name: string; email: string; eingeladen: boolean; eingeladenAm: string | null }[];
  sperre: string | null;
}) {
  const [suche, setSuche] = useState("");
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(new Set());
  const [state, setState] = useState<FormState>({});
  const [, start] = useTransition();
  const q = suche.trim().toLowerCase();
  const sichtbar = nutzer.filter((n) => !q || n.name.toLowerCase().includes(q) || n.email.toLowerCase().includes(q));
  // „Alle auswählen" gilt für die gerade sichtbaren (Suche!), noch nicht Eingeladenen.
  const waehlbar = sichtbar.filter((n) => !n.eingeladen);
  const alleGewaehlt = waehlbar.length > 0 && waehlbar.every((n) => gewaehlt.has(n.id));
  const einige = !alleGewaehlt && waehlbar.some((n) => gewaehlt.has(n.id));
  const alleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (alleRef.current) alleRef.current.indeterminate = einige;
  }, [einige]);
  const alleUmschalten = () =>
    setGewaehlt((g) => {
      const neu = new Set(g);
      for (const n of waehlbar) {
        if (alleGewaehlt) neu.delete(n.id);
        else neu.add(n.id);
      }
      return neu;
    });
  const umschalten = (id: string) =>
    setGewaehlt((g) => {
      const neu = new Set(g);
      if (neu.has(id)) neu.delete(id);
      else neu.add(id);
      return neu;
    });

  return (
    <div className="space-y-3">
      <Input placeholder="Name oder E-Mail suchen" value={suche} onChange={(e) => setSuche(e.target.value)} aria-label="Personen suchen" className="max-w-sm" />
      <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)]">
        <label className={`flex items-center gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm ${waehlbar.length && !sperre ? "cursor-pointer" : "opacity-50"}`}>
          <input
            ref={alleRef}
            type="checkbox"
            disabled={waehlbar.length === 0 || !!sperre}
            checked={alleGewaehlt}
            onChange={() => alleUmschalten()}
            aria-label="Alle auswählen"
          />
          <span className="flex-1 font-medium">Alle auswählen{q ? " (Treffer)" : ""}</span>
          <span className="text-xs text-[var(--color-faint)]">{gewaehlt.size} ausgewählt</span>
        </label>
        <ul className="scroll-sichtbar max-h-80 divide-y divide-[var(--color-line)] overflow-y-auto">
          {sichtbar.map((n) => (
            <li key={n.id}>
              <label className={`flex items-center gap-3 px-3 py-2 text-sm ${n.eingeladen ? "opacity-50" : "cursor-pointer"}`} title={n.eingeladen ? "Schon eingeladen" : undefined}>
                <input type="checkbox" disabled={n.eingeladen || !!sperre} checked={gewaehlt.has(n.id)} onChange={() => umschalten(n.id)} aria-label={n.name} />
                <span className="min-w-0 flex-1 truncate" title={`${n.name} · ${n.email}`}>
                  {n.name} <span className="text-[var(--color-faint)]">· {n.email}</span>
                </span>
                {n.eingeladen ? <span className="shrink-0 text-xs text-[var(--color-faint)]">eingeladen {n.eingeladenAm ? `am ${n.eingeladenAm}` : ""}</span> : null}
              </label>
            </li>
          ))}
          {sichtbar.length === 0 ? <li className="px-3 py-3 text-sm text-[var(--color-faint)]">Niemand gefunden.</li> : null}
        </ul>
      </div>
      {sperre ? (
        <p className="text-sm text-[var(--color-muted)]">{sperre}</p>
      ) : (
        <form
          action={() =>
            start(async () => {
              const r = await einladen(umfrageId, [...gewaehlt]);
              setState(r);
              if (!r.error) setGewaehlt(new Set());
            })
          }
        >
          <ConfirmButton
            className={buttonStyles({ size: "sm" })}
            disabled={gewaehlt.size === 0}
            question={`${gewaehlt.size} ${gewaehlt.size === 1 ? "Person" : "Personen"} einladen? Jede bekommt eine Mail mit ihrem persönlichen Link.`}
            confirmLabel="Ja, einladen"
          >
            <Send size={14} /> Einladen … ({gewaehlt.size})
          </ConfirmButton>
        </form>
      )}
      <Ergebnis state={state} />
    </div>
  );
}

export function ErinnernKnopf({ umfrageId, offene, sperre }: { umfrageId: string; offene: number; sperre: string | null }) {
  const [state, setState] = useState<FormState>({});
  const [, start] = useTransition();
  return (
    <div className="space-y-2">
      {sperre ? (
        <button type="button" disabled title={sperre} className={`${buttonStyles({ variant: "secondary", size: "sm" })} opacity-50`}>
          <Bell size={14} /> Erinnerung senden …
        </button>
      ) : (
        <form action={() => start(async () => setState(await erinnern(umfrageId)))}>
          <ConfirmButton
            className={buttonStyles({ variant: "secondary", size: "sm" })}
            question={`Erinnerung an ${offene} ${offene === 1 ? "Person" : "Personen"} senden, die noch nicht fertig ${offene === 1 ? "ist" : "sind"}?`}
            confirmLabel="Ja, erinnern"
          >
            <Bell size={14} /> Erinnerung senden …
          </ConfirmButton>
        </form>
      )}
      {sperre ? <p className="text-xs text-[var(--color-muted)]">{sperre}</p> : null}
      <Ergebnis state={state} />
    </div>
  );
}

export function TestmailKnopf({ umfrageId, art }: { umfrageId: string; art: "einladung" | "erinnerung" }) {
  const [state, setState] = useState<FormState>({});
  const [laeuft, start] = useTransition();
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        className={buttonStyles({ variant: "secondary", size: "sm" })}
        disabled={laeuft}
        onClick={() => start(async () => setState(await umfrageTestmail(umfrageId, art)))}
      >
        <Mail size={14} /> Testmail {art === "einladung" ? "Einladung" : "Erinnerung"} an mich
      </button>
      <FormFeedback state={state} />
    </span>
  );
}
