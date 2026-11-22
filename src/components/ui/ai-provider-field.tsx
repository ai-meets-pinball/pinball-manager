"use client";

import { useState } from "react";
import { Cloud, Cpu, Zap } from "lucide-react";
import { ApiKeyField } from "@/components/ui/api-key-field";
import { InfoPopover } from "@/components/ui/info-popover";
import type { AiProvider } from "@/lib/ai/provider";

/*
  Bewusste Anbieter-Wahl je KI-Aktion. Sind beide Wege verfügbar (lokales Ollama
  UND Claude), zeigt sich eine Umschaltung; sonst gibt es nichts zu wählen und die
  Komponente reicht nur den einen Anbieter (versteckt) durch. Der Claude-Weg
  blendet zusätzlich das ephemere BYO-Schlüsselfeld ein, wenn kein zentraler Key
  hinterlegt ist. Der gewählte Anbieter geht als Feld „provider" an die Server-
  Action (dort via resolveProvider geprüft).
*/

const META: Record<
  AiProvider,
  { label: string; hint: string; icon: typeof Cpu }
> = {
  ollama: {
    label: "Lokal (Ollama)",
    hint: "Läuft auf diesem Rechner — kein Schlüssel, Daten bleiben lokal. Langsamer, bei kleinen Modellen ungenauer.",
    icon: Cpu,
  },
  mlx: {
    label: "Lokal (MLX)",
    hint: "Läuft lokal über MLX — Daten bleiben auf dem Rechner. Text-Modell mit langem Kontext (ganzes Handbuch); gescannte Handbücher brauchen den OCR-Server.",
    icon: Cpu,
  },
  auto: {
    label: "Claude günstig (Auto)",
    hint: "Cloud, kostenoptimiert: erst das günstige Haiku, nur bei leerem Ergebnis automatisch Sonnet. Liest PDFs nativ; große Handbücher werden geteilt. Nutzt API-Schlüssel/Guthaben.",
    icon: Zap,
  },
  anthropic: {
    label: "Claude genau (Sonnet)",
    hint: "Cloud, höchste Qualität (Sonnet). Liest PDFs nativ; große Handbücher werden automatisch in Pakete geteilt. Nutzt API-Schlüssel/Guthaben; Guide mit Websuche.",
    icon: Cloud,
  },
};

export function AiProviderField({
  providers,
  centralKey,
  byoErlaubt = true,
  ollamaModelle,
}: {
  /** Verfügbare Anbieter (erster = Vorauswahl). */
  providers: AiProvider[];
  /** Zentraler Anthropic-Key vorhanden? Wenn nicht, braucht der Claude-Weg BYO. */
  centralKey: boolean;
  /** Darf dieser Nutzer einen eigenen Schlüssel mitgeben (lib/ki-zugang:
      nur der Betreiber)? Sonst erscheint statt des Felds ein Hinweis. */
  byoErlaubt?: boolean;
  /** Mehrere Ollama-Modelle zur Wahl (provider.ts ollamaModelle)? Dann ein
      Auswahlfeld unter „Lokal (Ollama)". Ohne Prop/mit einem Modell: nichts. */
  ollamaModelle?: string[];
}) {
  const [selected, setSelected] = useState<AiProvider>(
    providers[0] ?? "anthropic",
  );
  const mehrere = providers.length > 1;
  // Alle Claude-Stufen (Sonnet & Auto/Haiku) laufen über den Anthropic-Key.
  const braucheKey = (selected === "anthropic" || selected === "auto") && !centralKey;

  return (
    <div className="flex flex-col gap-2">
      {mehrere ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
          <span className="flex items-center gap-1.5 font-medium">
            Verarbeiten mit
            <InfoPopover label="Was bedeuten die Optionen?">
              {META[selected].hint}
            </InfoPopover>
          </span>
          <div role="radiogroup" className="flex flex-wrap gap-2">
            {providers.map((p) => {
              const aktiv = selected === p;
              const Icon = META[p].icon;
              return (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={aktiv}
                  onClick={() => setSelected(p)}
                  className={`inline-flex items-center gap-1.5 rounded-[var(--radius)] border px-2.5 py-1 ${
                    aktiv
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                      : "border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-fg)]"
                  }`}
                >
                  <Icon size={14} /> {META[p].label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Der tatsächlich gewählte Anbieter geht an die Server-Action. */}
      <input type="hidden" name="provider" value={selected} />

      {selected === "ollama" && ollamaModelle && ollamaModelle.length > 1 ? (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Ollama-Modell</span>
          <select
            name="ollamaModell"
            defaultValue={ollamaModelle[0]}
            className="w-full rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-fg)] outline-none focus:border-[var(--color-accent)]"
          >
            {ollamaModelle.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <span className="text-xs text-[var(--color-muted)]">
            Gilt für Text-PDFs — gescannte Seiten laufen über das Vision-Modell.
          </span>
        </label>
      ) : null}

      {braucheKey ? (
        byoErlaubt ? (
          <ApiKeyField />
        ) : (
          <p className="text-sm text-[var(--color-muted)]">
            Kein Plattform-Schlüssel konfiguriert — diese Funktion steht derzeit
            nicht zur Verfügung.
          </p>
        )
      ) : null}
    </div>
  );
}
