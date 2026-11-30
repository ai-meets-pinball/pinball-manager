import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/*
  Eine einzige Drizzle-Instanz für die gesamte App — geteilt von den Server Actions
  und vom Better-Auth-Drizzle-Adapter (siehe src/lib/auth.ts).

  `prepare: false` ist für den Supabase-Connection-Pooler (PgBouncer im Transaction-Mode)
  nötig, der keine Prepared Statements unterstützt.

  `max: 30` (statt der zehn des Treibers) wegen desselben Poolers: sind ALLE
  Verbindungen beschäftigt, schickt postgres-js weitere Abfragen auf eine
  beschäftigte Verbindung hinterher („Pipelining"). Sind darunter mehrere
  Abfragen OHNE Parameter, beantwortet der Pooler sie nie — die Seite hängt bis
  zum Timeout, ohne Fehlerzeile; das war der Hänger vom 2026-09-26. Per Sonde
  gegen Production belegt (2026-11-30): 12 parameterlose Abfragen bei `max: 5`
  hängen, 6 laufen; dieselben 12 MIT Parameter laufen, gemischt ebenfalls.
  Abstellen lässt sich das Pipelining nicht: `max_pipeline: 0` verhindert es,
  bricht aber jede Transaktion (UNSAFE_TRANSACTION). Der Session-Modus des
  Poolers (Port 5432) hängt nicht, lässt aber nur 15 Verbindungen zu und
  antwortet darüber mit einem Fehler (EMAXCONNSESSION) — für Serverless mit
  mehreren Instanzen die schlechtere Wahl. 30 ist also ein Abstand, keine
  Heilung — deshalb bleibt die Regel „höchstens vier Abfragen gleichzeitig je
  Seite" (CLAUDE.md).

  `connect_timeout`: bei einem Pooler-Problem nach 10 s scheitern statt nach
  30 s. Bewusst KEIN `idle_timeout`: ein neuer Verbindungsaufbau zum Pooler
  kostet ≈ 250 ms (gemessen), eine warme Abfrage ≈ 25 ms — bei wenig Verkehr
  träfe der Aufbau fast jeden Seitenaufruf.

  DATABASE_URL ist unser bevorzugter Name; POSTGRES_URL ist der Fallback, den die
  Vercel-Supabase-Integration automatisch setzt (gepoolte Verbindung, Port 6543).
*/
const connectionString = process.env.DATABASE_URL ?? process.env.POSTGRES_URL!;
const client = postgres(connectionString, {
  prepare: false,
  max: 30,
  connect_timeout: 10,
});

export const db = drizzle(client, { schema });
