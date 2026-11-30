"use client";

import Link from "next/link";
import { Check, TriangleAlert, Users, Wrench } from "lucide-react";
import { CountPill } from "@/components/ui/count-pill";
import { modellName } from "@/lib/format";
import { listenFoto } from "@/lib/foto";

type Machine = {
  id: string;
  hersteller: string;
  modell: string;
  baujahr: number | null;
  fotoUrl: string | null;
  fotoKleinUrl?: string | null;
  club?: { name: string } | null;
};

export function MachineCard({
  machine,
  wartungFaellig = 0,
  offeneFehler = null,
  selection,
  hinweis,
}: {
  machine: Machine;
  /** Anzahl fälliger Wartungen — zeigt eine „needs attention"-Badge. */
  wartungFaellig?: number;
  /** Offene Fehler: Anzahl + neueste Beschreibung — Badge plus eine Zeile Text. */
  offeneFehler?: { anzahl: number; neueste: string } | null;
  /** Gesetzt = Auswahlmodus: die Karte wird zum Auswahl-Umschalter statt Link. */
  selection?: {
    selected: boolean;
    onToggle: () => void;
    /** Grund, warum die Karte nicht anhakbar ist — oder null. */
    gesperrt?: string | null;
  };
  /** Optionaler Status-Chip, z. B. „bereits zugewiesen" im Zuweisungs-Modus. */
  hinweis?: string;
}) {
  const inner = (
    <>
      <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[var(--radius)] bg-[var(--color-border)]/40">
        {machine.fotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={listenFoto(machine.fotoUrl, machine.fotoKleinUrl)!}
            alt={modellName(machine)}
            width={64}
            height={64}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain"
          />
        ) : null}
      </div>
      <div className="min-w-0">
        <p className="truncate font-medium">
          {modellName(machine)}
        </p>
        <p className="text-sm text-[var(--color-muted)]">
          {machine.baujahr ?? "Baujahr unbekannt"}
        </p>
        {machine.club ? (
          <p className="mt-1 flex items-center gap-1 text-xs text-[var(--color-muted)]">
            <Users size={12} /> {machine.club.name}
          </p>
        ) : null}
        {offeneFehler ? (
          <div className="mt-1.5 space-y-1">
            <CountPill tone="danger">
              <TriangleAlert size={11} /> {offeneFehler.anzahl} offene
              {offeneFehler.anzahl === 1 ? "r Fehler" : " Fehler"}
            </CountPill>
            <p
              className="truncate text-xs text-[var(--color-muted)]"
              title={offeneFehler.neueste}
            >
              {offeneFehler.neueste}
            </p>
          </div>
        ) : null}
        {wartungFaellig > 0 ? (
          <p className="mt-1.5">
            <CountPill tone="danger">
              <Wrench size={11} /> {wartungFaellig} Wartung
              {wartungFaellig === 1 ? "" : "en"} fällig
            </CountPill>
          </p>
        ) : null}
        {hinweis ? (
          <p className="mt-1.5">
            <CountPill tone="success">
              <Check size={11} /> {hinweis}
            </CountPill>
          </p>
        ) : null}
      </div>
    </>
  );

  // Auswahlmodus: die ganze Karte ist ein Umschalter (kein Link), mit Häkchen
  // und hervorgehobenem Rahmen für die aktuelle Auswahl.
  if (selection) {
    return (
      <button
        type="button"
        onClick={selection.onToggle}
        aria-pressed={selection.selected}
        disabled={Boolean(selection.gesperrt)}
        title={selection.gesperrt ?? undefined}
        className={`relative flex gap-4 rounded-[var(--radius)] border bg-[var(--color-surface)] p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          selection.selected
            ? "border-[var(--color-primary)] ring-1 ring-[var(--color-primary)]"
            : "border-[var(--color-border)] hover:border-[var(--color-primary)]"
        }`}
      >
        <span
          className={`absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded border ${
            selection.selected
              ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-primary-fg)]"
              : "border-[var(--color-border)] bg-[var(--color-surface)]"
          }`}
        >
          {selection.selected ? <Check size={13} /> : null}
        </span>
        {inner}
      </button>
    );
  }

  return (
    <Link
      href={`/machines/${machine.id}`}
      className="flex gap-4 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] p-3 transition-colors hover:border-[var(--color-primary)]"
    >
      {inner}
    </Link>
  );
}
