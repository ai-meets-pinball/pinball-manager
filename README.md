# Pinball Manager

**Reparatur- und Verwaltungsdatenbank für Flipperautomaten** — Maschinen verwalten, Fehler erfassen, Reparaturen dokumentieren und Fehler KI-gestützt diagnostizieren.

> Status: 🚧 frühe Entwicklung (Phase 1 / MVP)

---

## Worum geht's

Pinball Manager hilft Einzelsammlern und Clubs, den Überblick über ihre Flipperautomaten zu behalten: Welche Maschine hat welchen Fehler, was wurde wann repariert, welche Teile sind verbaut. Faktische Daten aus Handbüchern (Solenoid-Tabellen, Switch-Matrix, Teilelisten) werden strukturiert nutzbar gemacht — die urheberrechtlich geschützte Ausdrucksform der Handbücher selbst wird **nicht** gespeichert (siehe [Rechtliche Hinweise](#rechtliche-hinweise)).

Das Projekt ist gleichzeitig das durchgängige Lehrbeispiel der Gruppe **„KI meets Pinball"** — vom PRD bis zum Live-Deployment. Details zum Produkt: [`docs/PRD-Pinball-Manager.md`](docs/PRD-Pinball-Manager.md).

## Funktionen

**Phase 1 (MVP)**
- Maschinen anlegen und verwalten (Hersteller, Modell, Baujahr, OPDB-/IPDB-Referenz, Foto)
- Fehler erfassen und nachverfolgen (offen / in Arbeit / behoben)
- Reparaturen dokumentieren, optional mit Fehlern verknüpft
- Suche & Filter

**Phase 2**
- Handbuch-Upload mit OCR-Faktenextraktion (Quell-PDF wird nach Verarbeitung gelöscht)
- Anzeige der Faktendaten im Stil der WPC-Service-Konsole

**Phase 3**
- KI-Fehlerdiagnose auf Basis erfasster Fehler + Maschinendaten
- Bildbasierte Bauteil-Erkennung
- Club-Funktionen

## Tech-Stack

- **Framework:** Next.js (Turbopack, React 19, Node 20+)
- **Auth:** Better Auth (App-Layer-Autorisierung, sichtbare TS-Konfiguration)
- **Styling:** Tailwind CSS v4, Lucide React
- **Daten:** Supabase als reine Postgres-Datenbank
- **Dateien:** Vercel Blob (Fotos, Logos, Dokumente — Upload direkt aus dem Browser)
- **Deployment:** Vercel
- **Domain:** United Domains

## Erste Schritte

Voraussetzungen: **Node 20+**, ein **Supabase-Projekt** (Postgres) und ein **Vercel-Blob-Store** (Dateien).

> **Paketmanager: npm.** `package-lock.json` ist die eine Quelle — Vercel baut
> damit. Bitte nicht mit pnpm oder yarn installieren: die lösen Versionen
> innerhalb derselben Bereiche anders auf, und `npm ci` bricht ab, sobald
> `package.json` und `package-lock.json` auseinanderlaufen. Fremde Lockdateien
> sind deshalb in `.gitignore` gesperrt.

```bash
# Repo klonen
git clone https://github.com/<dein-user>/<dein-repo>.git
cd <dein-repo>

# Abhängigkeiten installieren
npm install

# Umgebungsvariablen anlegen
cp .env.example .env.local
# .env.local mit deinen Werten füllen (siehe unten)

# Dev-Server starten
npm run dev
```

Die App läuft dann auf [http://localhost:3100](http://localhost:3100).

### Umgebungsvariablen

```env
# Datenbank (Supabase Postgres)
DATABASE_URL="postgresql://..."

# Better Auth
BETTER_AUTH_SECRET="<zufälliges-secret>"
BETTER_AUTH_URL="http://localhost:3100"

# Datei-Speicher: Vercel Blob (öffentlicher Store). Fotos, Logos, Dokumente.
# Den Wert setzt Vercel, sobald der Store mit dem Projekt verbunden ist;
# lokal aus dem Store-Dashboard übernehmen (Uploads gehen sonst nicht).
BLOB_READ_WRITE_TOKEN="vercel_blob_rw_<store-id>_<geheim>"
```

Weitere – optionale – Variablen stehen mit Erklärung in [`.env.example`](.env.example):
Match Play/OPDB (`MATCHPLAY_API_KEY`, optional — der Modell-Katalog kommt aus dem öffentlichen OPDB-Export), E-Mail-Versand (`RESEND_API_KEY`, `EMAIL_FROM`), KI
(`ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`) und der Wartungs-Reminder-Cron
(`CRON_SECRET`, siehe [`vercel.json`](vercel.json)).

Der KI-Anbieter ist umschaltbar (`AI_PROVIDER`): Claude bleibt Standard, optional
laufen die drei KI-Funktionen (Handbuch-Extraktion, Troubleshooting-Guide,
Wartungs-Import) über ein **lokales** Ollama-Modell (`OLLAMA_BASE_URL`,
`OLLAMA_MODEL`, `OLLAMA_VISION_MODEL`; mehrere Text-Modelle zur Wahl über
`OLLAMA_MODELS`). Das ist nur lokal/self-hosted sinnvoll —
`localhost` ist von Vercel aus nicht erreichbar — und der Guide entsteht dann
ohne Websuche. Details siehe [`.env.example`](.env.example).

### Datenbank einrichten

```bash
# Schema in die Datenbank schreiben (erzeugt alle Tabellen)
npm run db:status      # vorher: was ist verzeichnet, was würde db:migrate tun?
npm run db:migrate     # produktiv IMMER migrate (push schreibt kein Log — nur für die E2E-DB)
npm run db:status      # nachher: 0 ausstehend? drizzle-kit migrate ist bei Fehlern stumm
```

Außerdem im Vercel-Dashboard unter **Storage** einen **Blob-Store** anlegen
(Zugriff **Public**, Region Frankfurt) und mit dem Projekt verbinden — inklusive
Development, damit `BLOB_READ_WRITE_TOKEN` auch lokal verfügbar ist. Uploads
gehen direkt vom Browser in den Store (`/api/upload` gibt das Token aus); so gilt
Vercels 4,5-MB-Grenze pro Anfrage nicht für Fotos und Dokumente.

Für große Handbuch-PDFs (> 4 MB) einen **zweiten** Blob-Store anlegen: Zugriff
**Private**, Region Frankfurt, beim Verbinden das Env-Präfix **`HANDBUCH_BLOB`**
setzen und „read-write token" anhaken → `HANDBUCH_BLOB_READ_WRITE_TOKEN`. Die
PDFs liegen dort nur während der Auswertung und werden danach gelöscht.

> Stack-Notiz: Datenzugriff über **Drizzle ORM** (Schema in [`src/db/schema.ts`](src/db/schema.ts)),
> Auth über **Better Auth** ([`src/lib/auth.ts`](src/lib/auth.ts)). Die Autorisierung liegt
> bewusst in der App-Schicht ([`src/lib/session.ts`](src/lib/session.ts)) — kein Supabase RLS.

## Rechtliche Hinweise

Der Schutz liegt in der **Pipeline-Architektur**, nicht in Vertragsklauseln:

- Fakten aus Handbüchern (Tabellen, Matrizen, Teilelisten) sind frei nutzbar — die geschützte Ausdrucksform nicht.
- Handbücher werden nur durch Nutzer mit Eigentums-/Rechtebestätigung hochgeladen.
- Ablauf: hochladen → Fakten extrahieren → **Quelldatei serverseitig löschen**.
- Referenzen auf Einzelnutzer-Ebene, nicht auf Club-Ebene.

## Mitmachen

Das Projekt entsteht in der Gruppe „KI meets Pinball". Es gibt Live-„Driver"-Rollen (gemeinsames Bauen) und asynchrone Beiträge (Spec, Tests, Datensammlung, Inhalte). Wer welchen Hut aufhat, klären wir in den Sessions.

## Lizenz

Noch festzulegen.
