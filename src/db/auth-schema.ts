/*
  Better-Auth-Tabellen (Drizzle).

  Diese Datei wird von Better Auth erzeugt und kann mit
    npm run auth:generate
  regeneriert werden, falls sich die Auth-Konfiguration ändert.
  Die App-Tabellen (machines, faults, ...) liegen in schema.ts und referenzieren `user`.
*/
import { pgTable, text, timestamp, boolean } from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified")
    .$defaultFn(() => false)
    .notNull(),
  image: text("image"),
  // App-Erweiterung: die kleine Fassung des Profilbilds (lib/foto.ts) für die
  // Kopfzeile — leer, wenn es keine gibt.
  imageKlein: text("image_klein"),
  // App-Erweiterung (NICHT von Better Auth verwaltet — beim Regenerieren dieser
  // Datei via auth:generate wieder ergänzen): Profilfelder. `name` bleibt der
  // abgeleitete Anzeigename (Vorname + Nachname); `initials` überschreibt die
  // Standard-Initialen (erste Buchstaben von Vor- und Nachname) für den Avatar.
  firstName: text("first_name"),
  lastName: text("last_name"),
  initials: text("initials"),
  // Globale Rollen liegen NICHT hier, sondern in role_assignments (clubId = NULL)
  // gegen den roles-Katalog — siehe db/schema.ts und lib/session.ts.
  createdAt: timestamp("created_at")
    .$defaultFn(() => new Date())
    .notNull(),
  updatedAt: timestamp("updated_at")
    .$defaultFn(() => new Date())
    .notNull(),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull(),
  updatedAt: timestamp("updated_at").notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").$defaultFn(() => new Date()),
  updatedAt: timestamp("updated_at").$defaultFn(() => new Date()),
});
