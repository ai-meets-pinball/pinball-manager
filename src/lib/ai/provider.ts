/*
  KI-Anbieter-Umschaltung (Lehrbeispiel: bewusst sichtbar statt versteckt).

  Standard ist Anthropic (Claude) — so läuft die produktive Vercel-Deployment
  unverändert. Optional lässt sich ein LOKALES Modell über Ollama einschalten
  (AI_PROVIDER=ollama), gedacht für lokale/self-hosted Läufe: das Handbuch bleibt
  komplett auf der Maschine (passt zur Copyright-Pipeline). Auf Vercel ist ein
  Ollama unter localhost NICHT erreichbar — der Ollama-Pfad ist kein Cloud-Pfad.

  Diese Datei importiert bewusst KEIN SDK, damit sie auch aus einer Server-
  Component (page.tsx) billig importierbar ist.
*/

// "anthropic" = Claude Sonnet (höchste Qualität, via ANTHROPIC_MODEL);
// "auto"      = günstig zuerst (Haiku) und nur bei leerem Ergebnis auf Sonnet
//               hochschalten — spart, wo Haiku reicht, bleibt aber zuverlässig;
// "ollama"    = lokales Modell über Ollama (wird von MLX abgelöst);
// "mlx"       = lokales Modell über selbst gehostetes MLX (Text-Long-Context +
//               separater OCR-Server für Scans). Alle Claude-Wege teilen Key & Code.
export type AiProvider = "anthropic" | "auto" | "ollama" | "mlx";

// Modell für die günstige Auto-Stufe bzw. den Sonnet-Fallback.
export const HAIKU_MODEL = () => process.env.ANTHROPIC_HAIKU_MODEL || "claude-haiku-4-5";
export const SONNET_MODEL = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5";

/*
  Ollama-Modelle zur Wahl (Frank 2026-11-21: gpt-oss:120b und nemotron auf dem
  Mac Studio gegen Claude testen). OLLAMA_MODELS = Komma-Liste, erstes = Vorauswahl;
  ohne Liste gilt das eine OLLAMA_MODEL wie bisher. Nur für TEXT-PDFs — Scans
  laufen weiter über OLLAMA_VISION_MODEL (ollama.ts).
*/
export function ollamaModelle(): string[] {
  const liste = (process.env.OLLAMA_MODELS ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  return liste.length > 0 ? liste : [process.env.OLLAMA_MODEL || "gemma3:12b"];
}

/** Das im Formular gewählte Ollama-Modell (Feld „ollamaModell") — nur aus der
    konfigurierten Liste; sonst undefined = Adapter-Standard. */
export function resolveOllamaModell(formData: FormData): string | undefined {
  const raw = String(formData.get("ollamaModell") ?? "");
  return ollamaModelle().includes(raw) ? raw : undefined;
}

/** Standard-Anbieter (Vorauswahl). Claude‑Sonnet, außer AI_PROVIDER=ollama|mlx. */
export function getAiProvider(): AiProvider {
  if (process.env.AI_PROVIDER === "mlx") return "mlx";
  if (process.env.AI_PROVIDER === "ollama") return "ollama";
  return "anthropic";
}

/** Claude-Modell-ID je Anbieter. "auto" startet mit dem günstigen Haiku (der
    Fallback auf Sonnet steckt in der Extraktion), "anthropic" = Sonnet. */
export function anthropicModelFor(provider: AiProvider): string {
  return provider === "auto" ? HAIKU_MODEL() : SONNET_MODEL();
}

/** Claude-PDF-Seitenlimit je Stufe. Die API erlaubt 100 Seiten (200k-Kontext,
    Haiku) bzw. 600 (1M, Sonnet) — aber eine Handbuchseite kostet Text PLUS Bild,
    gemessen ~2.700 Tokens (LOTR, 2026-11-21: 100 Seiten = 272k Tokens → 400).
    Darum für Haiku 50 Seiten (≈135k + Prompt); die Pakete passen so auch für den
    Sonnet-Fallback. Größere Handbücher werden in solche Pakete geteilt (split-pdf.ts). */
export const CLAUDE_TOKENS_JE_SEITE = 2_800;
export function claudePdfMaxPages(provider: AiProvider): number {
  return provider === "auto" ? 50 : 300;
}

/*
  Welche Anbieter stehen dem Nutzer zur Auswahl? Sind mehrere verfügbar, darf er
  je Aktion bewusst wählen (Auswahl im Formular). Regeln:
  - Ollama: verfügbar, sobald es konfiguriert ist (AI_PROVIDER=ollama oder eine
    OLLAMA_BASE_URL gesetzt).
  - Anthropic: verfügbar mit zentralem Key — oder wenn Ollama NICHT verfügbar ist
    (dann ist Claude der einzige Weg, ggf. über den eigenen BYO-Schlüssel).
  Der Standard-Anbieter (getAiProvider) steht vorne → Vorauswahl im UI.
*/
export function availableProviders(): AiProvider[] {
  const ollamaConfigured =
    process.env.AI_PROVIDER === "ollama" || Boolean(process.env.OLLAMA_BASE_URL);
  // MLX „konfiguriert" = AI_PROVIDER=mlx oder eine MLX_TEXT_URL gesetzt.
  const mlxConfigured =
    process.env.AI_PROVIDER === "mlx" || Boolean(process.env.MLX_TEXT_URL);
  const lokalConfigured = ollamaConfigured || mlxConfigured;
  const anthropicConfigured =
    Boolean(process.env.ANTHROPIC_API_KEY) || !lokalConfigured;

  // Claude bietet zwei Stufen zur Wahl: "auto" (günstig, mit Sonnet-Fallback) und
  // "anthropic" (immer Sonnet). Beide über denselben Key/Weg.
  const list: AiProvider[] = [];
  if (anthropicConfigured) list.push("anthropic", "auto");
  if (ollamaConfigured) list.push("ollama");
  if (mlxConfigured) list.push("mlx");

  const def = getAiProvider();
  return list.sort((a, b) => (a === def ? -1 : b === def ? 1 : 0));
}

/*
  Den vom Nutzer gewählten Anbieter aus dem Formular lesen (Feld „provider") und
  gegen die tatsächlich verfügbaren prüfen. Fällt auf den Standard zurück, falls
  nichts oder etwas Unerwartetes ankommt — die Auswahl ist also nie erzwingbar
  auf einen nicht konfigurierten Anbieter.
*/
export function resolveProvider(formData: FormData): AiProvider {
  const raw = String(formData.get("provider") ?? "");
  const avail = availableProviders();
  if (
    (raw === "anthropic" ||
      raw === "auto" ||
      raw === "ollama" ||
      raw === "mlx") &&
    avail.includes(raw)
  ) {
    return raw;
  }
  return avail[0] ?? getAiProvider();
}
