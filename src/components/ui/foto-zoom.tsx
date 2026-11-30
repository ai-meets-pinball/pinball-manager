import { Maximize2, ZoomIn } from "lucide-react";

/*
  Klickbares Foto mit Lupe unten rechts (Klick öffnet das Bild groß). Zwei
  Formen:
  - frei (Standard, Kopf einer Detailseite — Maschine, Modell): eigenes
    Seitenverhältnis, nur nach oben begrenzt. Uploads und Katalogbilder sind
    heterogen (Backglass hochkant, Gerät quer), ein fester Rahmen beschneidet
    oder letterboxt.
  - quadrat (Vorschauen in Listen, z. B. Fehler-Fotos): festes Quadrat,
    das Bild darin EINGEPASST (nichts abgeschnitten) — nebeneinander wären
    wechselnde Rahmen unruhig, ein Beschnitt nähme Translites den Rand.

  Bei Uploads mit verkleinerten Fassungen (lib/foto.ts) zeigt `src` die kleine,
  die Lupe öffnet die mittlere (`gross`), und ein zweiter Knopf unten links
  führt zum Original in voller Auflösung — etwa um eine Teilenummer zu lesen.
*/
const KNOPF =
  "absolute bottom-1 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)]/90 text-[var(--color-muted)]";

export function FotoZoom({
  src,
  gross,
  original,
  alt,
  quadrat = false,
}: {
  src: string;
  /** Was sich beim Antippen öffnet — ohne Angabe dasselbe Bild. Bei Uploads
      zeigt `src` die kleine Fassung und `gross` die mittlere (lib/foto.ts). */
  gross?: string;
  /** Das Original — bekommt einen eigenen Knopf, wenn es nicht ohnehin das
      ist, was die Lupe öffnet. */
  original?: string;
  alt: string;
  /** Festes 80-px-Quadrat (Bild eingepasst) statt freiem Seitenverhältnis. */
  quadrat?: boolean;
}) {
  const ziel = gross ?? src;
  return (
    <span className="relative inline-block flex-none">
      <a
        href={ziel}
        target="_blank"
        rel="noopener noreferrer"
        title="Foto vergrößern"
        className={
          quadrat
            ? "relative block h-20 w-20 overflow-hidden rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-inset)]"
            : "relative block"
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          className={
            quadrat
              ? "h-full w-full object-contain"
              : "h-auto max-h-24 w-auto max-w-40 rounded-[var(--radius)] border border-[var(--color-border)] sm:max-h-36 sm:max-w-56"
          }
        />
        <span aria-hidden className={`${KNOPF} right-1`}>
          <ZoomIn size={13} />
        </span>
      </a>
      {original && original !== ziel ? (
        <a
          href={original}
          target="_blank"
          rel="noopener noreferrer"
          title="Original öffnen (volle Auflösung)"
          aria-label="Original öffnen (volle Auflösung)"
          className={`${KNOPF} left-1 hover:text-[var(--color-fg)]`}
        >
          <Maximize2 size={12} />
        </a>
      ) : null}
    </span>
  );
}
