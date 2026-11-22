/*
  Lange digitale Handbücher für Ollama in Text-Pakete schneiden. Ollama läuft
  mit num_ctx 32768 (ollama.ts) — ein 200-Seiten-Handbuch hat ~150k Tokens und
  würde sonst stumm abgeschnitten (Frank 2026-11-21, LOTR-Handbuch). MLX braucht
  das nicht (ganzes Handbuch in einem Kontext, siehe mlx.ts).

  Reine Regel: der Text kommt aus prepare-pdf.ts mit „--- Seite N ---"-Marken.
  Geschnitten wird an Seitengrenzen; nur eine einzelne überlange Seite wird an
  Zeilenumbrüchen geteilt — nie mitten in einer Zeile, damit keine Tabellenzeile
  zerrissen wird. Die Ergebnisse der Pakete vereint mergeFactResults
  (manual-extract.ts), Dubletten fallen dort heraus.
*/

/** ≈20k Tokens — mit Prompt und Antwort sicher unter 32k. */
export const TEXT_PAKET_MAX_ZEICHEN = 80_000;

export type TextPaket = { text: string; vonSeite: number; bisSeite: number };

const SEITENMARKE = /^--- Seite (\d+) ---$/m;

type Seite = { nummer: number; text: string };

/** Den Text an seinen Seitenmarken auseinandernehmen; ohne Marken = eine Seite. */
function seiten(text: string): Seite[] {
  const teile = text.split(/^(?=--- Seite \d+ ---$)/m).filter((t) => t.trim().length > 0);
  return teile.map((t, i) => {
    const m = SEITENMARKE.exec(t);
    return { nummer: m ? Number(m[1]) : i + 1, text: t.trim() };
  });
}

/** Eine überlange Seite an Zeilenumbrüchen in Stücke unter dem Budget teilen. */
function zeilenStuecke(text: string, max: number): string[] {
  const stuecke: string[] = [];
  let aktuell = "";
  for (const zeile of text.split("\n")) {
    if (aktuell && aktuell.length + 1 + zeile.length > max) {
      stuecke.push(aktuell);
      aktuell = zeile;
    } else {
      aktuell = aktuell ? `${aktuell}\n${zeile}` : zeile;
    }
  }
  if (aktuell) stuecke.push(aktuell);
  return stuecke;
}

export function textPakete(text: string, max = TEXT_PAKET_MAX_ZEICHEN): TextPaket[] {
  const pakete: TextPaket[] = [];
  let offen: TextPaket | null = null;

  const abschliessen = () => {
    if (offen) pakete.push(offen);
    offen = null;
  };

  for (const s of seiten(text)) {
    if (s.text.length > max) {
      // Eine einzelne Seite sprengt das Budget: eigene Pakete je Zeilenstück.
      abschliessen();
      for (const stueck of zeilenStuecke(s.text, max)) {
        pakete.push({ text: stueck, vonSeite: s.nummer, bisSeite: s.nummer });
      }
      continue;
    }
    if (offen && offen.text.length + 2 + s.text.length > max) abschliessen();
    offen = offen
      ? { text: `${offen.text}\n\n${s.text}`, vonSeite: offen.vonSeite, bisSeite: s.nummer }
      : { text: s.text, vonSeite: s.nummer, bisSeite: s.nummer };
  }
  abschliessen();
  return pakete;
}
