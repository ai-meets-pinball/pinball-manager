"use client";

import { Mail, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { buttonStyles } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { FormFeedback } from "@/components/ui/form-feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import type { FormState } from "@/db/actions/form-state";
import { renderUmfrageNachricht } from "@/lib/email-templates";

/*
  Nachricht an Teilnehmende — z. B. die Einladung zum Stammtisch an alle, die
  „ja, gerne" gesagt haben, und ein Danke an alle anderen. Wer in welche Gruppe
  gehört, rechnet die Seite (lib/umfrage-auswertung.ts, nachrichtGruppen); hier
  sind alle vorausgewählt und lassen sich abwählen (wer z. B. schon anders
  eingeladen ist). Der Text wird nicht gespeichert — das Mail-Protokoll ist der
  Beleg. Versand nur per Knopf mit Rückfrage.

  Derselbe Block dient „Nachricht an alle" (/admin/nachricht): an wen
  verschickt werden DARF, prüft die Action, die als `senden` hereinkommt.
*/

type Person = { id: string; name: string; email: string };

function Ergebnis({ state }: { state: FormState }) {
  if (state.message) return <p className="text-sm whitespace-pre-line text-[var(--color-success)]">{state.message}</p>;
  return <FormFeedback state={state} />;
}

export function GruppenWahl({ optionen, aktuell }: { optionen: { wert: string; label: string }[]; aktuell: string }) {
  const router = useRouter();
  return (
    <Field label="Gruppe nach der Antwort auf" hint="Nur Fragen „mit Namen“ — eine anonyme Antwort sortiert niemanden ein.">
      <Select
        value={aktuell}
        onChange={(e) => router.replace(`?tab=nachricht&gruppe=${encodeURIComponent(e.target.value)}`)}
        className="max-w-xl"
      >
        {optionen.map((o) => (
          <option key={o.wert} value={o.wert}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function NachrichtBlock({
  titel,
  senden,
  testmail,
  personen,
  betreffStandard = "",
  textStandard = "",
}: {
  titel: string;
  senden: (userIds: string[], betreff: string, text: string) => Promise<FormState>;
  testmail: (betreff: string, text: string) => Promise<FormState>;
  personen: Person[];
  betreffStandard?: string;
  textStandard?: string;
}) {
  const [gewaehlt, setGewaehlt] = useState<Set<string>>(() => new Set(personen.map((p) => p.id)));
  const [betreff, setBetreff] = useState(betreffStandard);
  const [text, setText] = useState(textStandard);
  const [state, setState] = useState<FormState>({});
  const [test, setTest] = useState<FormState>({});
  const [, start] = useTransition();
  const [testLaeuft, startTest] = useTransition();
  const alle = personen.length > 0 && personen.every((p) => gewaehlt.has(p.id));
  const einige = !alle && personen.some((p) => gewaehlt.has(p.id));
  const alleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (alleRef.current) alleRef.current.indeterminate = einige;
  }, [einige]);
  const umschalten = (id: string) =>
    setGewaehlt((g) => {
      const neu = new Set(g);
      if (neu.has(id)) neu.delete(id);
      else neu.add(id);
      return neu;
    });
  const vorschau = renderUmfrageNachricht({ betreff, text, vorname: "Max" });
  const bereit = gewaehlt.size > 0 && betreff.trim() !== "" && text.trim() !== "";

  return (
    <div className="space-y-3" data-testid={`nachricht-${titel}`}>
      <h3 className="font-semibold">
        {titel} <span className="font-normal text-[var(--color-muted)]">({personen.length})</span>
      </h3>
      {personen.length === 0 ? (
        <p className="text-sm text-[var(--color-faint)]">Niemand in dieser Gruppe.</p>
      ) : (
        <>
          <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)]">
            <label className="flex cursor-pointer items-center gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-2)] px-3 py-2 text-sm">
              <input
                ref={alleRef}
                type="checkbox"
                checked={alle}
                onChange={() => setGewaehlt(alle ? new Set() : new Set(personen.map((p) => p.id)))}
                aria-label={`Alle auswählen: ${titel}`}
              />
              <span className="flex-1 font-medium">Alle auswählen</span>
              <span className="text-xs text-[var(--color-faint)]">{gewaehlt.size} ausgewählt</span>
            </label>
            <ul className="scroll-sichtbar max-h-64 divide-y divide-[var(--color-line)] overflow-y-auto">
              {personen.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                    <input type="checkbox" checked={gewaehlt.has(p.id)} onChange={() => umschalten(p.id)} aria-label={p.name} />
                    <span className="min-w-0 flex-1 truncate" title={`${p.name} · ${p.email}`}>
                      {p.name} <span className="text-[var(--color-faint)]">· {p.email}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>

          <Field label="Betreff">
            <Input value={betreff} onChange={(e) => setBetreff(e.target.value)} />
          </Field>
          <Field label="Text" hint="Klartext mit Leerzeilen als Absätzen; Web-Adressen werden anklickbar. {{vorname}} wird je Person eingesetzt.">
            <Textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder="Text hier einfügen …" />
          </Field>
          <div className="space-y-1">
            <p className="text-sm">
              <span className="text-[var(--color-faint)]">Vorschau · Betreff:</span> {vorschau.subject}
            </p>
            <iframe
              title={`Vorschau: ${titel}`}
              srcDoc={vorschau.html}
              sandbox=""
              className="h-72 w-full rounded-[var(--radius)] border border-[var(--color-border)] bg-white"
            />
          </div>

          <div className="flex flex-wrap items-start gap-3">
            <span className="inline-flex flex-col gap-1">
              <button
                type="button"
                className={buttonStyles({ variant: "secondary", size: "sm" })}
                disabled={testLaeuft || !betreff.trim() || !text.trim()}
                onClick={() => startTest(async () => setTest(await testmail(betreff, text)))}
              >
                <Mail size={14} /> Testmail an mich
              </button>
              <Ergebnis state={test} />
            </span>
            <form action={() => start(async () => setState(await senden([...gewaehlt], betreff, text)))}>
              <ConfirmButton
                className={buttonStyles({ size: "sm" })}
                disabled={!bereit}
                question={`Nachricht an ${gewaehlt.size} ${gewaehlt.size === 1 ? "Person" : "Personen"} verschicken?`}
                confirmLabel="Ja, verschicken"
              >
                <Send size={14} /> Verschicken … ({gewaehlt.size})
              </ConfirmButton>
            </form>
          </div>
          <Ergebnis state={state} />
        </>
      )}
    </div>
  );
}
