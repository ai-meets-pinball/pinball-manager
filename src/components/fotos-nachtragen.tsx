"use client";

import { ImageDown } from "lucide-react";
import { useState, useTransition } from "react";
import { buttonStyles } from "@/components/ui/button";
import { fassungenNachtragen } from "@/db/actions/fotos";
import type { FotoOhneFassung } from "@/db/queries/dateien";
import { ladeFassungen } from "@/lib/bild-verkleinern";

/*
  Verkleinerte Fassungen für ALTE Fotos nachtragen (lib/foto.ts). Verkleinert
  wird im Browser — also hier, im Browser des Super-Admins: jedes Original
  laden, Fassungen erzeugen, neben das Original legen (`nachtrag` erlaubt das
  auch in fremden Ordnern, /api/upload). Danach trägt der Server ein, was er
  vorfindet und für echt befindet (db/actions/fotos.ts).
*/
export function FotosNachtragen({ fotos }: { fotos: FotoOhneFassung[] }) {
  const [stand, setStand] = useState<string | null>(null);
  const [laeuft, start] = useTransition();

  const lauf = () =>
    start(async () => {
      let fehler = 0;
      for (const [i, foto] of fotos.entries()) {
        setStand(`Foto ${i + 1} von ${fotos.length} …`);
        try {
          const antwort = await fetch(foto.url);
          if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
          const pfad = decodeURIComponent(new URL(foto.url).pathname.slice(1));
          await ladeFassungen(foto.zweck, pfad, await antwort.blob(), {
            zweck: foto.zweck,
            nachtrag: "1",
          });
        } catch (e) {
          fehler++;
          console.warn("Fassungen nicht erzeugt:", foto.url, e);
        }
      }
      setStand("Trage ein …");
      const { nachgetragen, offen } = await fassungenNachtragen();
      setStand(
        `${nachgetragen} nachgetragen` +
          (offen > 0 ? `, ${offen} ohne Fassung (schon klein genug oder nicht lesbar)` : "") +
          (fehler > 0 ? ` — ${fehler} mit Fehler, Einzelheiten in der Browser-Konsole` : "") +
          ".",
      );
    });

  return (
    <div className="space-y-2">
      <button type="button" className={buttonStyles({ size: "sm" })} disabled={laeuft || fotos.length === 0} onClick={lauf}>
        <ImageDown size={14} /> Kleine Fassungen erzeugen ({fotos.length})
      </button>
      {stand ? (
        <p role="status" className="text-sm text-[var(--color-muted)]">
          {stand}
        </p>
      ) : null}
    </div>
  );
}
