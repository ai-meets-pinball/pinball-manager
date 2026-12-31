"use client";

import { useActionState, useState } from "react";
import { BildFeld } from "@/components/bild-feld";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { FormLeaveGuard } from "@/components/ui/form-leave-guard";
import type { FormState } from "@/db/actions/form-state";

/* Fehlerbilder grob nach Baugruppe/Disziplin (Wunsch aus dem Feedback, 09/2026).
   Freier Text in faults.kategorie — beim Umbenennen den Bestand per SQL mitziehen. */
const KATEGORIEN = [
  "Flipperfinger",
  "Ballhänger",
  "Spule",
  "Schalter",
  "Targets & Spinner",
  "Rampen & Ballguides",
  "Beleuchtung",
  "Anzeige",
  "Elektrik/Elektronik",
  "Mechanik",
  "Plastics",
  "Gummis",
  "Gehäuse & Beine",
  "Baugruppe",
  "Software",
  "Sonstiges",
];

type FaultValues = {
  id: string;
  beschreibung: string;
  kategorie: string | null;
  prioritaet: "niedrig" | "mittel" | "hoch" | "kritisch";
  status: "offen" | "quittiert" | "in Arbeit" | "behoben";
};

/** Melder-Auswahl beim Bearbeiten: wählbare Nutzer (Club-Mitglieder bzw. der
    Eigentümer) und der aktuelle Stand (Nutzer-ID oder Gast-Name). */
type Melder = {
  optionen: { userId: string; name: string }[];
  userId: string | null;
  gastName: string | null;
};

export function FaultForm({
  action,
  machineId,
  fault,
  melder,
  fotos,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  machineId: string;
  fault?: FaultValues;
  /** Nur beim Bearbeiten: „Gemeldet von" wird wählbar (Feedback 09/2026). */
  melder?: Melder;
  /** Nur beim Bearbeiten: die Fotos, die schon am Fehler hängen. */
  fotos?: { id: string; url: string }[];
}) {
  const [state, formAction] = useActionState<FormState, FormData>(
    action,
    {},
  );
  const [melderSel, setMelderSel] = useState(melder?.userId ?? "gast");

  return (
    <form action={formAction} className="flex max-w-lg flex-col gap-4">
      <input type="hidden" name="machineId" value={machineId} />
      {fault ? <input type="hidden" name="id" value={fault.id} /> : null}

      <Field label="Beschreibung / Symptom">
        <Textarea
          name="beschreibung"
          required
          defaultValue={fault?.beschreibung}
          placeholder="Was funktioniert nicht? Wann tritt es auf?"
        />
      </Field>

      <Field label="Kategorie">
        <Select name="kategorie" defaultValue={fault?.kategorie ?? ""}>
          <option value="">— Keine —</option>
          {/* Ein gespeicherter Wert außerhalb der Liste (ältere Kategorie) bleibt
              wählbar — sonst stünde „Keine" da und Speichern würde ihn löschen. */}
          {fault?.kategorie && !KATEGORIEN.includes(fault.kategorie) ? (
            <option value={fault.kategorie}>{fault.kategorie}</option>
          ) : null}
          {KATEGORIEN.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Priorität">
          <Select
            name="prioritaet"
            defaultValue={fault?.prioritaet ?? "mittel"}
          >
            <option value="niedrig">niedrig</option>
            <option value="mittel">mittel</option>
            <option value="hoch">hoch</option>
            <option value="kritisch">kritisch</option>
          </Select>
        </Field>
        <Field label="Status">
          <Select name="status" defaultValue={fault?.status ?? "offen"}>
            <option value="offen">offen</option>
            <option value="quittiert">quittiert</option>
            <option value="in Arbeit">in Arbeit</option>
            <option value="behoben">behoben</option>
          </Select>
        </Field>
      </div>

      {/* Melder nur beim Bearbeiten: ein Nutzer aus dem Geltungsbereich oder ein
          Gast mit Namen (der Server prüft die Zugehörigkeit erneut). */}
      {fault && melder ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Gemeldet von">
            <Select
              name="gemeldetVon"
              value={melderSel}
              onChange={(e) => setMelderSel(e.target.value)}
            >
              {melder.optionen.map((o) => (
                <option key={o.userId} value={o.userId}>
                  {o.name}
                </option>
              ))}
              <option value="gast">Gast (Name daneben)</option>
            </Select>
          </Field>
          {melderSel === "gast" ? (
            <Field label="Gast-Name">
              <Input
                name="gemeldetVonName"
                defaultValue={melder.gastName ?? ""}
                placeholder="z. B. Mr. X"
              />
            </Field>
          ) : null}
        </div>
      ) : null}

      {/* Kein <label> drumherum — sonst öffnet der Klick den Dialog doppelt. */}
      <div className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium">Fotos (optional)</span>
        <BildFeld kontext={{ machineId }} vorhanden={fotos} />
      </div>

      {state.error ? (
        <p className="text-sm text-[var(--color-danger)]">{state.error}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit">
          Speichern
        </Button>
        {/* Nur beim Anlegen: mehrere Fehler am Stück erfassen (Feedback 10/2026). */}
        {!fault ? (
          <Button type="submit" name="weiter" value="1" variant="secondary">
            Speichern & nächster Fehler
          </Button>
        ) : null}
        <FormLeaveGuard backHref={`/machines/${machineId}?bereich=fehler`} />
      </div>
    </form>
  );
}
