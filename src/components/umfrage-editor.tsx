"use client";

import { ArrowDown, ArrowUp, Copy, FlaskConical, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { ActionDialog, DialogAbbrechen } from "@/components/ui/action-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { FormFeedback } from "@/components/ui/form-feedback";
import { ICON_BTN } from "@/components/ui/icon-button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import type { FormState } from "@/db/actions/form-state";
import {
  alsFeedback,
  frageLoeschen,
  frageSpeichern,
  frageVerschieben,
  testlauf,
  umfrageAnlegen,
  umfrageKopieren,
  umfrageLoeschen,
  umfrageSchliessen,
  umfrageSpeichern,
} from "@/db/actions/umfragen";
import { optionenAlsText, type Frage, type FrageTyp } from "@/lib/umfrage";
import type { FreitextEintrag } from "@/lib/umfrage-auswertung";

/*
  Admin-Bausteine für Umfragen (Super-Admin): Anlegen, Kopf und Texte, die
  Fragen als Zeilen mit Icon-Aktionen + Dialog (Franks Admin-Muster) und die
  Aktionen an der Umfrage. Gesperrtes bleibt sichtbar, ausgegraut mit Grund —
  der Grund kommt aus lib/umfrage.ts (fragenSperre/loeschSperre), dieselbe
  Regel, die die Actions prüfen.
*/

export const TYP_NAME: Record<FrageTyp, string> = {
  einzel: "Einzelauswahl",
  mehrfach: "Mehrfachauswahl",
  skala: "Skala",
  bewertung: "Bewertung je Funktion",
  freitext: "Freitext",
};

export function UmfrageNeu({ vorlagen }: { vorlagen: { key: string; titel: string }[] }) {
  const [offen, setOffen] = useState(false);
  const [vorlage, setVorlage] = useState(vorlagen[0]?.key ?? "");
  const [laeuft, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <Button type="button" size="sm" onClick={() => setOffen(true)}>
        <Plus size={14} /> Neue Umfrage
      </Button>
      {offen ? (
        <ActionDialog onClose={() => setOffen(false)}>
          <div className="space-y-4 p-5">
            <h3 className="text-base font-semibold">Neue Umfrage</h3>
            <Field label="Beginnen mit" hint="Eine Vorlage legt einen Entwurf mit ihren Fragen und Mailtexten an — alles bleibt bearbeitbar.">
              <Select value={vorlage} onChange={(e) => setVorlage(e.target.value)}>
                {vorlagen.map((v) => (
                  <option key={v.key} value={v.key}>
                    Vorlage: {v.titel}
                  </option>
                ))}
                <option value="">leer</option>
              </Select>
            </Field>
            <div className="flex justify-end gap-2">
              <DialogAbbrechen />
              <Button
                type="button"
                size="sm"
                pending={laeuft}
                onClick={() =>
                  start(async () => {
                    const { id } = await umfrageAnlegen(vorlage || null);
                    router.push(`/admin/umfragen/${id}`);
                  })
                }
              >
                Anlegen
              </Button>
            </div>
          </div>
        </ActionDialog>
      ) : null}
    </>
  );
}

type Kopf = {
  id: string;
  titel: string;
  einleitung: string;
  endetAm: string; // JJJJ-MM-TT oder ""
  mailBetreff: string;
  mailText: string;
  erinnerungBetreff: string;
  erinnerungText: string;
};

/** Kopf (Titel, Einleitung, Ende) ODER Mailtexte — ein Formular je Teil; die
    anderen Felder reisen versteckt mit, weil die Action alles zusammen speichert. */
export function UmfrageTexte({ kopf, teil }: { kopf: Kopf; teil: "kopf" | "mails" }) {
  const [state, action] = useActionState<FormState, FormData>(umfrageSpeichern, {});
  const versteckt = (name: keyof Kopf) => <input key={name} type="hidden" name={name} value={kopf[name]} />;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={kopf.id} />
      {teil === "kopf" ? (
        <>
          <Field label="Titel">
            <Input name="titel" defaultValue={kopf.titel} required />
          </Field>
          <Field label="Einleitung" hint="Steht auf der Startseite nach „Hallo <Vorname> —“.">
            <Textarea name="einleitung" defaultValue={kopf.einleitung} rows={2} />
          </Field>
          <Field label="Läuft bis einschließlich" hint="Ein neues Ende in der Zukunft öffnet eine beendete Umfrage wieder.">
            <Input name="endetAm" type="date" defaultValue={kopf.endetAm} className="max-w-48" />
          </Field>
          {(["mailBetreff", "mailText", "erinnerungBetreff", "erinnerungText"] as const).map(versteckt)}
        </>
      ) : (
        <>
          {(["titel", "einleitung", "endetAm"] as const).map(versteckt)}
          <p className="text-sm text-[var(--color-muted)]">
            Platzhalter: <code>{"{{vorname}}"}</code>, <code>{"{{endet_am}}"}</code>. Der Knopf „Zur Umfrage“ und der Hinweis zum
            persönlichen Link kommen automatisch darunter.
          </p>
          <Field label="Einladung — Betreff">
            <Input name="mailBetreff" defaultValue={kopf.mailBetreff} />
          </Field>
          <Field label="Einladung — Text">
            <Textarea name="mailText" defaultValue={kopf.mailText} rows={9} />
          </Field>
          <Field label="Erinnerung — Betreff">
            <Input name="erinnerungBetreff" defaultValue={kopf.erinnerungBetreff} />
          </Field>
          <Field label="Erinnerung — Text">
            <Textarea name="erinnerungText" defaultValue={kopf.erinnerungText} rows={6} />
          </Field>
        </>
      )}
      <FormFeedback state={state} />
      <Button type="submit" size="sm">
        Speichern
      </Button>
    </form>
  );
}

export function FragenListe({
  umfrageId,
  fragen,
  sperre,
  loeschSperren,
}: {
  umfrageId: string;
  fragen: Frage[];
  sperre: string | null;
  loeschSperren: Record<string, string | null>;
}) {
  const [dialog, setDialog] = useState<{ frage: Frage | null } | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [, start] = useTransition();
  const ausfuehren = (f: () => Promise<FormState>) =>
    start(async () => {
      const r = await f();
      setFehler(r.error ?? null);
    });

  return (
    <div className="space-y-3">
      {sperre ? (
        <p className="flex items-center gap-2 text-sm text-[var(--color-muted)]">
          <Lock size={14} /> {sperre}
        </p>
      ) : null}
      <ol className="divide-y divide-[var(--color-line)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)]">
        {fragen.map((f, i) => {
          const loeschGrund = sperre ?? loeschSperren[f.id] ?? null;
          return (
            <li key={f.id} className="flex items-start gap-3 px-3 py-2.5">
              <span className="w-6 pt-0.5 text-right font-mono text-xs text-[var(--color-faint)]">{f.position}</span>
              <div className="min-w-0 flex-1">
                {f.abschnitt ? <p className="text-[11px] tracking-wide text-[var(--color-faint)] uppercase">{f.abschnitt}</p> : null}
                <p className="text-sm">{f.titel}</p>
                <p className="mt-0.5 flex flex-wrap gap-1.5">
                  <Badge tone="muted">{TYP_NAME[f.einstellungen.typ]}</Badge>
                  {f.mitNamen ? <Badge tone="warn">mit Namen</Badge> : null}
                </p>
              </div>
              <div className="flex shrink-0 gap-0.5">
                <button type="button" className={ICON_BTN} aria-label="Bearbeiten" title={sperre ?? "Bearbeiten"} disabled={!!sperre} onClick={() => setDialog({ frage: f })}>
                  <Pencil size={14} />
                </button>
                <button type="button" className={ICON_BTN} aria-label="Nach oben" title={sperre ?? "Nach oben"} disabled={!!sperre || i === 0} onClick={() => ausfuehren(() => frageVerschieben(f.id, "hoch"))}>
                  <ArrowUp size={14} />
                </button>
                <button
                  type="button"
                  className={ICON_BTN}
                  aria-label="Nach unten"
                  title={sperre ?? "Nach unten"}
                  disabled={!!sperre || i === fragen.length - 1}
                  onClick={() => ausfuehren(() => frageVerschieben(f.id, "runter"))}
                >
                  <ArrowDown size={14} />
                </button>
                {loeschGrund ? (
                  <button type="button" className={ICON_BTN} aria-label="Löschen" title={loeschGrund} disabled>
                    <Trash2 size={14} />
                  </button>
                ) : (
                  <form action={() => ausfuehren(() => frageLoeschen(f.id))}>
                    <ConfirmButton aria-label="Löschen" title="Löschen" className={ICON_BTN} question={`Frage ${f.position} löschen?`}>
                      <Trash2 size={14} />
                    </ConfirmButton>
                  </form>
                )}
              </div>
            </li>
          );
        })}
        {fragen.length === 0 ? <li className="px-3 py-4 text-sm text-[var(--color-faint)]">Noch keine Fragen.</li> : null}
      </ol>
      {fehler ? <p className="text-sm text-[var(--color-danger)]">{fehler}</p> : null}
      <Button type="button" variant="secondary" size="sm" disabled={!!sperre} title={sperre ?? undefined} onClick={() => setDialog({ frage: null })}>
        <Plus size={14} /> Frage hinzufügen
      </Button>
      {dialog ? <FrageDialog umfrageId={umfrageId} frage={dialog.frage} fragen={fragen} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

function FrageDialog({ umfrageId, frage, fragen, onClose }: { umfrageId: string; frage: Frage | null; fragen: Frage[]; onClose: () => void }) {
  const [state, action] = useActionState<FormState, FormData>(frageSpeichern, {});
  const [typ, setTyp] = useState<FrageTyp>(frage?.einstellungen.typ ?? "einzel");
  const e = frage?.einstellungen;
  const mehrfachVorher = fragen.filter((f) => f.einstellungen.typ === "mehrfach" && (!frage || f.position < frage.position));

  return (
    <ActionDialog onClose={onClose} ok={Boolean(state.ok)} breit>
      <form action={action} className="space-y-4 p-5">
        <h3 className="text-base font-semibold">{frage ? `Frage ${frage.position} bearbeiten` : "Frage hinzufügen"}</h3>
        <input type="hidden" name="umfrageId" value={umfrageId} />
        {frage ? <input type="hidden" name="id" value={frage.id} /> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Art">
            <Select name="typ" value={typ} onChange={(ev) => setTyp(ev.target.value as FrageTyp)}>
              {(Object.keys(TYP_NAME) as FrageTyp[]).map((t) => (
                <option key={t} value={t}>
                  {TYP_NAME[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Abschnitt (optional)" hint="Kleine Überschrift über der Frage.">
            <Input name="abschnitt" defaultValue={frage?.abschnitt ?? ""} />
          </Field>
        </div>
        <Field label="Frage">
          <Input name="titel" defaultValue={frage?.titel ?? ""} required />
        </Field>
        <Field label="Hinweis (optional)">
          <Textarea name="hinweis" defaultValue={frage?.hinweis ?? ""} rows={2} />
        </Field>

        {typ === "einzel" ? (
          <Field label="Optionen" hint="Eine je Zeile. „Gruppe: Option“ ordnet unter eine Überschrift (z. B. „monatlich: 5 €“); „[Feld]“ am Ende zeigt ein Text-/Betragsfeld.">
            <Textarea name="optionen" rows={6} defaultValue={e?.typ === "einzel" ? optionenAlsText(e.optionen) : ""} />
          </Field>
        ) : null}
        {typ === "mehrfach" ? (
          <>
            <Field label="Optionen" hint="Eine je Zeile.">
              <Textarea name="optionen" rows={6} defaultValue={e?.typ === "mehrfach" ? e.optionen.join("\n") : ""} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Höchstens (optional)">
                <Input name="max" type="number" min={1} defaultValue={e?.typ === "mehrfach" && e.max ? String(e.max) : ""} />
              </Field>
              <Field label="Freitextfeld (optional)" hint="Platzhalter, z. B. „Etwas anderes?“">
                <Input name="sonstiges" defaultValue={e?.typ === "mehrfach" ? (e.sonstiges ?? "") : ""} />
              </Field>
              <Field label="Exklusive Option (optional)" hint="Wählt alle anderen ab, z. B. „kaum/gar nicht“.">
                <Input name="exklusiv" defaultValue={e?.typ === "mehrfach" ? (e.exklusiv ?? "") : ""} />
              </Field>
              <Field label="Nachfrage dazu (optional)" hint="z. B. „Was hält dich davon ab?“">
                <Input name="exklusivFrage" defaultValue={e?.typ === "mehrfach" ? (e.exklusivFrage ?? "") : ""} />
              </Field>
            </div>
          </>
        ) : null}
        {typ === "skala" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="von">
              <Input name="von" type="number" defaultValue={e?.typ === "skala" ? String(e.von) : "0"} />
            </Field>
            <Field label="bis">
              <Input name="bis" type="number" defaultValue={e?.typ === "skala" ? String(e.bis) : "10"} />
            </Field>
            <Field label="Text am Anfang">
              <Input name="linksText" defaultValue={e?.typ === "skala" ? e.linksText : ""} />
            </Field>
            <Field label="Text am Ende">
              <Input name="rechtsText" defaultValue={e?.typ === "skala" ? e.rechtsText : ""} />
            </Field>
          </div>
        ) : null}
        {typ === "bewertung" ? (
          <Field label="Bewertet die Auswahl aus" hint="Je gewählter Option: gut / geht so / schlecht und ein optionaler Satz.">
            <Select name="bezugFrageId" defaultValue={e?.typ === "bewertung" ? e.bezugFrageId : (mehrfachVorher[0]?.id ?? "")}>
              {mehrfachVorher.map((f) => (
                <option key={f.id} value={f.id}>
                  Frage {f.position}: {f.titel}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        {typ === "freitext" ? (
          <Field label="Platzhalter (optional)">
            <Input name="platzhalter" defaultValue={e?.typ === "freitext" ? (e.platzhalter ?? "") : ""} />
          </Field>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ausklapptext — Überschrift (optional)">
            <Input name="ausklappTitel" defaultValue={frage?.ausklappTitel ?? ""} />
          </Field>
          <Field label="Ausklapptext (optional)" hint="Zeilen mit „- “ werden eine Liste.">
            <Textarea name="ausklappText" defaultValue={frage?.ausklappText ?? ""} rows={3} />
          </Field>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="mitNamen" defaultChecked={frage?.mitNamen ?? false} className="mt-1" />
          <span>
            <span className="font-medium">Mit Namen auswerten</span>
            <span className="block text-xs text-[var(--color-muted)]">
              Für Fragen, bei denen du nachfassen willst (Beitrag, Interesse, Benachrichtigung). Die Teilnehmer sehen den Hinweis an der Frage.
            </span>
          </span>
        </label>

        <FormFeedback state={state} />
        <div className="flex justify-end gap-2">
          <DialogAbbrechen />
          <Button type="submit" size="sm">
            Speichern
          </Button>
        </div>
      </form>
    </ActionDialog>
  );
}

export function UmfrageAktionen({ id, status }: { id: string; status: "entwurf" | "laufend" | "geschlossen" }) {
  const [meldung, setMeldung] = useState<FormState>({});
  const [laeuft, start] = useTransition();
  const router = useRouter();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={status !== "entwurf"}
          title={status === "entwurf" ? "Die Umfrage selbst ausprobieren — zählt nicht" : "Einen Testlauf gibt es nur im Entwurf."}
          pending={laeuft}
          onClick={() =>
            start(async () => {
              const r = await testlauf(id);
              if ("url" in r) window.open(r.url, "_blank", "noopener");
              else setMeldung({ error: r.error });
            })
          }
        >
          <FlaskConical size={14} /> Testlauf
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            start(async () => {
              const r = await umfrageKopieren(id);
              router.push(`/admin/umfragen/${r.id}`);
            })
          }
        >
          <Copy size={14} /> Als neue Umfrage kopieren
        </Button>
        {status === "laufend" ? (
          <form action={() => start(async () => setMeldung(await umfrageSchliessen(id)))}>
            <ConfirmButton question="Umfrage jetzt schließen? Die Links nehmen dann keine Antworten mehr an." confirmLabel="Ja, schließen">
              Umfrage schließen
            </ConfirmButton>
          </form>
        ) : null}
        {status === "entwurf" ? (
          <form
            action={() =>
              start(async () => {
                const r = await umfrageLoeschen(id);
                if (r.ok) router.push("/admin/umfragen");
                else setMeldung(r);
              })
            }
          >
            <ConfirmButton question="Entwurf löschen?">Entwurf löschen</ConfirmButton>
          </form>
        ) : null}
      </div>
      <FormFeedback state={meldung} />
    </div>
  );
}

export function AlsFeedbackKnopf({ eintrag }: { eintrag: FreitextEintrag }) {
  const [state, setState] = useState<FormState>({});
  const [laeuft, start] = useTransition();
  if (eintrag.feedbackId || state.message) {
    return <span className="text-xs whitespace-nowrap text-[var(--color-success)]">✓ als Feedback angelegt</span>;
  }
  return (
    <span className="flex flex-col items-end gap-1">
      <Button type="button" variant="secondary" size="sm" pending={laeuft} onClick={() => start(async () => setState(await alsFeedback(eintrag.antwortId, eintrag.art, eintrag.option)))}>
        → Feedback
      </Button>
      {state.error ? <span className="text-xs text-[var(--color-danger)]">{state.error}</span> : null}
    </span>
  );
}
