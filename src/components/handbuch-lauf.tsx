"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Pause, Play, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ICON_BTN } from "@/components/ui/icon-button";
import { Input, Select } from "@/components/ui/input";
import {
  grenzeSetzen,
  laufAnhalten,
  laufDazunehmen,
  laufEntfernen,
  laufStarten,
} from "@/db/actions/handbuch-lauf";
import type { FormState } from "@/db/actions/form-state";
import type { Waehlbarkeit } from "@/lib/handbuch-katalog";
import type { LaufStand } from "@/lib/handbuch-lauf";
import { reichtFuer } from "@/lib/lauf-budget";

/*
  Auswahl und Live-Stand des Handbuch-Laufs (Seite /admin/handbuch-lauf, nur
  Dev-Betrieb). Filtert den ganzen Katalog im Browser (≈ 750 Zeilen), sammelt
  eine Auswahl und schickt sie an den Runner im Dev-Server. Den Stand holt
  sie per Polling — solange etwas läuft.
*/

export type LaufZeile = {
  ziel: string;
  titel: string;
  hersteller: string;
  jahr: number | null;
  art: string;
  scan: boolean;
  seiten: number;
  modelId: string | null;
  besitzer: number;
  charge: string;
  status: string;
  schaetzung: number;
  ist: number | null;
  generation: string;
  waehlbarkeit: Waehlbarkeit;
};

type Status = "waehlbar" | "gesperrt" | "erledigt" | "fehler" | "alle";

const geld = (x: number) => `$${x.toFixed(2).replace(".", ",")}`;
const alleWerte = (zeilen: LaufZeile[], f: (z: LaufZeile) => string) =>
  [...new Set(zeilen.map(f).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));

function passtStatus(z: LaufZeile, s: Status): boolean {
  if (s === "alle") return true;
  if (s === "waehlbar") return z.waehlbarkeit.waehlbar;
  if (s === "erledigt") return z.status === "erledigt";
  if (s === "fehler") return z.status.startsWith("Fehler:");
  return !z.waehlbarkeit.waehlbar;
}

export function HandbuchLaufAuswahl({
  zeilen,
  ausgegeben,
  faktor,
  grenze,
  dbHost,
  katalog,
}: {
  zeilen: LaufZeile[];
  ausgegeben: number;
  faktor: number;
  grenze: number;
  dbHost: string;
  katalog: string;
}) {
  const router = useRouter();
  const [hersteller, setHersteller] = useState("");
  const [generation, setGeneration] = useState("");
  const [art, setArt] = useState("");
  const [quelle, setQuelle] = useState<"" | "scan" | "text">("");
  const [charge, setCharge] = useState("");
  const [status, setStatus] = useState<Status>("waehlbar");
  const [jahrVon, setJahrVon] = useState("");
  const [jahrBis, setJahrBis] = useState("");
  const [nurMitMaschinen, setNurMitMaschinen] = useState(false);
  const [suche, setSuche] = useState("");
  const [auswahl, setAuswahl] = useState<Set<string>>(new Set());
  const [rechte, setRechte] = useState(false);
  const [grenzeEingabe, setGrenzeEingabe] = useState(String(grenze));
  const [lauf, setLauf] = useState<LaufStand | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Stand holen; solange etwas läuft, alle 2 s. Ist ein Handbuch fertig
  // geworden, die Seite neu laden — Status und Kosten kommen aus dem Katalog.
  const verlaufLaenge = useRef(0);
  const [nachfragen, setNachfragen] = useState(0);
  useEffect(() => {
    let aus = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function hole() {
      const res = await fetch("/api/admin/handbuch-lauf", { cache: "no-store" });
      if (aus) return;
      if (!res.ok) {
        setMeldung(`Stand nicht abrufbar (${res.status}).`);
        return;
      }
      const s = (await res.json()) as LaufStand;
      setLauf(s);
      if (s.verlauf.length !== verlaufLaenge.current) {
        verlaufLaenge.current = s.verlauf.length;
        router.refresh();
      }
      if (s.laeuft) timer = setTimeout(hole, 2000);
    }
    void hole();
    return () => {
      aus = true;
      clearTimeout(timer);
    };
  }, [nachfragen, router]);

  const gefiltert = useMemo(() => {
    const q = suche.trim().toLowerCase();
    const von = Number(jahrVon) || 0;
    const bis = Number(jahrBis) || 9999;
    return zeilen.filter(
      (z) =>
        passtStatus(z, status) &&
        (!hersteller || z.hersteller === hersteller) &&
        (!generation || z.generation === generation) &&
        (!art || z.art === art) &&
        (!quelle || (quelle === "scan") === z.scan) &&
        (!charge || z.charge === charge) &&
        (!nurMitMaschinen || z.besitzer > 0) &&
        (!jahrVon && !jahrBis ? true : z.jahr !== null && z.jahr >= von && z.jahr <= bis) &&
        (!q || z.titel.toLowerCase().includes(q) || z.ziel.toLowerCase().includes(q)),
    );
  }, [zeilen, status, hersteller, generation, art, quelle, charge, nurMitMaschinen, jahrVon, jahrBis, suche]);

  const waehlbarGefiltert = gefiltert.filter((z) => z.waehlbarkeit.waehlbar);
  const alleGewaehlt = waehlbarGefiltert.length > 0 && waehlbarGefiltert.every((z) => auswahl.has(z.ziel));
  const ausgewaehlt = zeilen.filter((z) => auswahl.has(z.ziel));
  const seiten = ausgewaehlt.reduce((s, z) => s + z.seiten, 0);
  const schaetzung = ausgewaehlt.reduce((s, z) => s + z.schaetzung, 0);
  const passen = reichtFuer({ bisher: ausgegeben, grenze, faktor, schaetzungen: ausgewaehlt.map((z) => z.schaetzung) });
  const nochUnkalibriert = faktor === 1 && !zeilen.some((z) => z.status === "erledigt" && z.ist !== null);

  const laeuft = lauf?.laeuft ?? false;
  const wartet = new Set(lauf?.warteschlange ?? []);

  function umschalten(ziel: string) {
    setAuswahl((a) => {
      const n = new Set(a);
      if (n.has(ziel)) n.delete(ziel);
      else n.add(ziel);
      return n;
    });
  }

  function alleUmschalten() {
    setAuswahl((a) => {
      const n = new Set(a);
      for (const z of waehlbarGefiltert) {
        if (alleGewaehlt) n.delete(z.ziel);
        else n.add(z.ziel);
      }
      return n;
    });
  }

  function befehl(aktion: () => Promise<FormState>, danach?: () => void) {
    startTransition(async () => {
      const r = await aktion();
      setMeldung(r.error ?? null);
      if (!r.error) {
        danach?.();
        setNachfragen((n) => n + 1);
      }
    });
  }

  const umwandeln = (ziele: string[]) =>
    befehl(
      () => (laeuft ? laufDazunehmen(ziele, rechte) : laufStarten(ziele, rechte)),
      () => setAuswahl(new Set()),
    );

  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--color-muted)]">
        Nur im Dev-Betrieb. Ziel-DB: <strong className="text-[var(--color-fg)]">{dbHost}</strong> · Katalog:{" "}
        <code>{katalog}</code>. Jeder Start kostet echtes Geld (Claude Sonnet); Einträge werden öffentlich am
        Modell angelegt.
      </p>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-faint)]">Budget (gesamt)</div>
          <div className="text-xl">
            <strong>{geld(lauf?.laeuft ? lauf.ausgegeben : ausgegeben)}</strong> von {geld(grenze)}
          </div>
          <div className="h-2 rounded bg-[var(--color-inset)]">
            <div
              className="h-2 rounded bg-[var(--color-accent)]"
              style={{ width: `${Math.min(100, ((lauf?.laeuft ? lauf.ausgegeben : ausgegeben) / grenze) * 100)}%` }}
            />
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              step={1}
              value={grenzeEingabe}
              onChange={(e) => setGrenzeEingabe(e.target.value)}
              className="w-24"
              aria-label="Grenze in USD"
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              pending={pending}
              disabled={Number(grenzeEingabe) === grenze}
              onClick={() => befehl(() => grenzeSetzen(Number(grenzeEingabe)))}
            >
              Grenze speichern
            </Button>
          </div>
          <div className="text-xs text-[var(--color-muted)]">
            Schätzungen × {faktor.toFixed(2).replace(".", ",")} (gemessen an erledigten Handbüchern)
          </div>
        </Card>

        <Card className="space-y-2 md:col-span-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--color-faint)]">Auswahl</div>
          <div>
            <strong>{ausgewaehlt.length} Handbücher</strong> · {seiten.toLocaleString("de-DE")} Seiten · ≈{" "}
            <strong>{geld(faktor * schaetzung)}</strong>
            {ausgewaehlt.length > 0 && passen < ausgewaehlt.length ? (
              <span className="text-[var(--color-warn)]"> · die Grenze reicht für ≈ {passen}</span>
            ) : null}
          </div>
          {nochUnkalibriert ? (
            <div className="text-xs text-[var(--color-warn)]">
              Noch nichts gemessen: bei kleinen Operator-Handbüchern lag das Ist bisher 2–4× über der Schätzung.
            </div>
          ) : null}
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={rechte} onChange={(e) => setRechte(e.target.checked)} className="mt-1" />
            Ich besitze diese Handbücher bzw. habe die Rechte daran. Gespeichert werden nur die Fakten, das PDF nicht.
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              pending={pending}
              disabled={ausgewaehlt.length === 0 || !rechte}
              onClick={() => umwandeln(ausgewaehlt.map((z) => z.ziel))}
            >
              {laeuft ? <Plus size={16} /> : <Play size={16} />}
              {laeuft ? "Zum Lauf dazunehmen" : "Auswahl umwandeln"}
            </Button>
            {!laeuft && (lauf?.warteschlange.length ?? 0) > 0 ? (
              <Button type="button" variant="secondary" pending={pending} disabled={!rechte} onClick={() => umwandeln([])}>
                <Play size={16} /> Warteschlange fortsetzen ({lauf?.warteschlange.length})
              </Button>
            ) : null}
            {laeuft ? (
              <Button
                type="button"
                variant="secondary"
                pending={pending}
                disabled={lauf?.anhaltenAngefordert}
                onClick={() => befehl(laufAnhalten)}
              >
                <Pause size={16} /> {lauf?.anhaltenAngefordert ? "Hält nach diesem Handbuch an …" : "Nach diesem Handbuch anhalten"}
              </Button>
            ) : null}
            {auswahl.size > 0 ? (
              <Button type="button" variant="secondary" onClick={() => setAuswahl(new Set())}>
                Auswahl leeren
              </Button>
            ) : null}
          </div>
          {meldung ? <div className="text-sm text-[var(--color-danger)]">{meldung}</div> : null}
        </Card>
      </div>

      {lauf && (lauf.laeuft || lauf.haltGrund || lauf.verlauf.length > 0) ? (
        <Card className="space-y-2">
          {lauf.aktuell ? (
            <div>
              <strong>Läuft:</strong> {lauf.aktuell.modell} — {lauf.aktuell.ziel} ({lauf.aktuell.seiten} S.) ·{" "}
              {lauf.aktuell.meldung || "startet …"} · seit{" "}
              {new Date(lauf.aktuell.seit).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
            </div>
          ) : null}
          {lauf.haltGrund ? <div className="text-[var(--color-warn)]">⏹ {lauf.haltGrund}</div> : null}
          {lauf.warteschlange.length > 0 ? (
            <div className="text-sm text-[var(--color-muted)]">Wartet: {lauf.warteschlange.length}</div>
          ) : null}
          <ul className="space-y-1 text-sm">
            {lauf.verlauf.slice(0, 10).map((v, i) => (
              <li key={`${v.ziel}-${i}`}>
                {v.ergebnis === "erledigt" ? "✓" : v.ergebnis === "fehler" ? "✗" : "–"} {v.ziel}: {v.text}
                {v.kosten > 0 ? ` · ${geld(v.kosten)}` : ""}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 items-center gap-2 rounded-[var(--radius)] bg-[var(--color-surface-2)] p-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <Select value={status} onChange={(e) => setStatus(e.target.value as Status)} aria-label="Status">
          <option value="waehlbar">wählbar</option>
          <option value="gesperrt">gesperrt</option>
          <option value="erledigt">erledigt</option>
          <option value="fehler">Fehler</option>
          <option value="alle">alle</option>
        </Select>
        <Select value={hersteller} onChange={(e) => setHersteller(e.target.value)} aria-label="Hersteller">
          <option value="">alle Hersteller</option>
          {alleWerte(zeilen, (z) => z.hersteller).map((h) => (
            <option key={h}>{h}</option>
          ))}
        </Select>
        <Select value={generation} onChange={(e) => setGeneration(e.target.value)} aria-label="Generation">
          <option value="">alle Generationen</option>
          {alleWerte(zeilen, (z) => z.generation).map((g) => (
            <option key={g}>{g}</option>
          ))}
        </Select>
        <Select value={art} onChange={(e) => setArt(e.target.value)} aria-label="Art">
          <option value="">alle Arten</option>
          {alleWerte(zeilen, (z) => z.art).map((a) => (
            <option key={a}>{a}</option>
          ))}
        </Select>
        <Select value={quelle} onChange={(e) => setQuelle(e.target.value as "" | "scan" | "text")} aria-label="Scan oder Text">
          <option value="">Scan + Text</option>
          <option value="scan">nur Scan</option>
          <option value="text">nur Text</option>
        </Select>
        <Input value={jahrVon} onChange={(e) => setJahrVon(e.target.value)} placeholder="Jahr von" inputMode="numeric" />
        <Input value={jahrBis} onChange={(e) => setJahrBis(e.target.value)} placeholder="Jahr bis" inputMode="numeric" />
        <label className="col-span-2 flex items-center gap-1">
          <input type="checkbox" checked={nurMitMaschinen} onChange={(e) => setNurMitMaschinen(e.target.checked)} />
          nur Modelle mit Maschinen
        </label>
        <Input value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Titel suchen …" />
        <div className="col-span-2 flex flex-wrap items-center gap-1 sm:col-span-3 lg:col-span-3">
        <span className="text-[var(--color-faint)]">Charge:</span>
        {["", "1a", "1b", "2", "3"].map((c) => (
          <button
            key={c || "alle"}
            type="button"
            onClick={() => setCharge(c)}
            className={`rounded-full border px-2 py-0.5 ${charge === c ? "border-[var(--color-accent)] text-[var(--color-accent)]" : "border-[var(--color-border)]"}`}
          >
            {c || "alle"}
          </button>
        ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--color-border)] text-left">
              <th className="p-2">
                <input
                  type="checkbox"
                  checked={alleGewaehlt}
                  disabled={waehlbarGefiltert.length === 0}
                  onChange={alleUmschalten}
                  title={`alle ${waehlbarGefiltert.length} wählbaren der Filterung`}
                  aria-label="alle gefilterten auswählen"
                />
              </th>
              <th className="p-2">Modell</th>
              <th className="p-2">Hersteller</th>
              <th className="p-2">Generation</th>
              <th className="p-2">Jahr</th>
              <th className="p-2">Art</th>
              <th className="p-2 text-right">Seiten</th>
              <th className="p-2 text-right">Schätzung</th>
              <th className="p-2 text-right">Ist</th>
              <th className="p-2">Status</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {gefiltert.map((z) => {
              const w = z.waehlbarkeit;
              const laeuftGerade = lauf?.aktuell?.ziel === z.ziel;
              return (
                <tr
                  key={z.ziel}
                  className={`border-b border-[var(--color-line)] ${w.waehlbar ? "" : "text-[var(--color-faint)]"} ${laeuftGerade ? "bg-[var(--color-inset)]" : ""}`}
                >
                  <td className="p-2">
                    <input
                      type="checkbox"
                      checked={auswahl.has(z.ziel)}
                      disabled={!w.waehlbar}
                      onChange={() => umschalten(z.ziel)}
                      title={w.waehlbar ? undefined : w.grund}
                      aria-label={`${z.titel} auswählen`}
                    />
                  </td>
                  <td className="p-2">
                    {z.modelId ? <Link href={`/modelle/${z.modelId}`} className="hover:underline">{z.titel}</Link> : z.titel}
                    <div className="text-xs text-[var(--color-faint)]">{z.ziel}</div>
                  </td>
                  <td className="p-2">{z.hersteller}</td>
                  <td className="p-2">{z.generation}</td>
                  <td className="p-2">{z.jahr ?? ""}</td>
                  <td className="p-2">
                    {z.art} · {z.scan ? "Scan" : "Text"}
                  </td>
                  <td className="p-2 text-right">{z.seiten}</td>
                  <td className="p-2 text-right">{z.schaetzung ? geld(z.schaetzung) : ""}</td>
                  <td className="p-2 text-right">{z.ist !== null ? geld(z.ist) : ""}</td>
                  <td className="p-2">
                    {laeuftGerade ? "● läuft" : wartet.has(z.ziel) ? "wartet" : w.waehlbar ? z.status : w.grund}
                  </td>
                  <td className="p-2">
                    {wartet.has(z.ziel) ? (
                      <button
                        type="button"
                        className={ICON_BTN}
                        title="aus der Warteschlange nehmen"
                        aria-label="aus der Warteschlange nehmen"
                        onClick={() => befehl(() => laufEntfernen(z.ziel))}
                      >
                        <X size={14} />
                      </button>
                    ) : z.status.startsWith("Fehler:") && w.waehlbar && !laeuftGerade ? (
                      <button
                        type="button"
                        className={ICON_BTN}
                        disabled={!rechte}
                        title={!rechte ? "erst die Rechte bestätigen" : "nochmal umwandeln"}
                        aria-label="nochmal umwandeln"
                        onClick={() => umwandeln([z.ziel])}
                      >
                        <RotateCcw size={14} />
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {gefiltert.length === 0 ? (
          <p className="p-4 text-sm text-[var(--color-muted)]">Keine Zeile passt zu den Filtern.</p>
        ) : null}
      </div>
    </div>
  );
}
