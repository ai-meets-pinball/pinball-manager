import { expect, request, test, type BrowserContext } from "@playwright/test";
import { sql } from "./helpers/db";
import { BASE_URL, loginAs, USERS } from "./helpers/auth";

/*
  Session-Cache im Cookie (lib/session-cache.ts): die Sitzung liegt fünf
  Minuten signiert im Cookie `session_data`, der Browser frischt es im
  Hintergrund auf. Geprüft wird, was sich dadurch ändern KÖNNTE: das Cookie
  ist da, kommt wieder, wenn es fehlt, und ein geändertes Profil steht trotz
  Cache sofort in der Kopfzeile.
*/

const hatCache = async (context: BrowserContext) =>
  (await context.cookies()).some((c) => c.name.endsWith("better-auth.session_data"));

const istAuffrischen = (url: string) =>
  url.includes("/api/auth/get-session") && url.includes("disableCookieCache=true");

test.describe("Session-Cache", () => {
  test("nach dem Anmelden liegt die Sitzung im Cookie", async ({ page, context }) => {
    await loginAs(page, USERS.member);
    expect(await hatCache(context)).toBe(true);
  });

  test("fehlt das Cookie, lädt die Seite trotzdem — und der Browser holt es wieder", async ({ page, context }) => {
    await loginAs(page, USERS.member);
    await context.clearCookies({ name: /session_data/ });
    expect(await hatCache(context)).toBe(false);

    await page.goto("/machines");
    await expect(page.getByLabel("Nutzermenü")).toBeVisible();
    await expect.poll(() => hatCache(context)).toBe(true);
  });

  test("nach vier Minuten frischt der nächste Seitenwechsel auf, vorher nicht", async ({ page }) => {
    await page.clock.install();
    await loginAs(page, USERS.member);
    const anfragen: string[] = [];
    page.on("request", (r) => {
      if (istAuffrischen(r.url())) anfragen.push(r.url());
    });

    // Frisch geladen frischt die Seite einmal auf — das ist der Ausgangsstand.
    await page.goto("/machines");
    await expect.poll(() => anfragen.length).toBeGreaterThan(0);
    await page.waitForLoadState("networkidle");
    const basis = anfragen.length;

    await page.clock.fastForward("03:00");
    await page.getByRole("link", { name: "Termine" }).first().click();
    await page.waitForURL("**/termine**");
    await page.waitForLoadState("networkidle");
    expect(anfragen.length).toBe(basis);

    await page.clock.fastForward("01:30");
    await page.getByRole("link", { name: "Maschinen" }).first().click();
    await page.waitForURL("**/machines**");
    await expect.poll(() => anfragen.length).toBe(basis + 1);
  });

  test("beendete Sitzung: Lesen geht bis zum Ablauf des Caches, Schreiben sofort nicht mehr", async ({ page, context }) => {
    await loginAs(page, USERS.member);
    await page.goto("/account");
    await page.waitForLoadState("networkidle");
    // Ohne das Auffrischen im Hintergrund — es würde die beendete Sitzung
    // bemerken und die Cookies selbst löschen. Hier zählt der härtere Fall:
    // das Cache-Cookie gilt noch.
    await page.route("**/api/auth/get-session**", (r) => r.abort());
    await sql`DELETE FROM session WHERE user_id = (SELECT id FROM "user" WHERE email = ${USERS.member})`;

    // Der bewusst hingenommene Preis des Caches: die Seite kommt noch.
    await page.goto("/account");
    await expect(page.getByRole("button", { name: "Profil speichern" })).toBeVisible();

    // Eine schreibende API-Route fragt die Datenbank: kein Upload-Token mehr.
    // Mit einer KOPIE der Cookies — die Antwort löscht sie, und das Formular
    // unten soll sein Cache-Cookie noch haben.
    const api = await request.newContext({ baseURL: BASE_URL, storageState: await context.storageState() });
    const token = await api.get("/api/upload?zweck=avatar");
    expect(token.status()).toBe(400);
    expect(await token.json()).toEqual({ error: "Nicht angemeldet." });
    await api.dispose();

    // Ein Formular fragt die Datenbank — und landet bei der Anmeldung.
    await page.getByLabel("Vorname", { exact: true }).fill("Nicht");
    await page.getByLabel("Nachname", { exact: true }).fill("Gespeichert");
    await page.getByRole("button", { name: "Profil speichern" }).click();
    await page.waitForURL("**/login**");
    const [u] = await sql`SELECT name FROM "user" WHERE email = ${USERS.member}`;
    expect(u.name).not.toBe("Nicht Gespeichert");
  });

  test("abgelaufene Sitzung: ein Formular führt zur Anmeldung, nicht auf eine Fehlerseite", async ({ page, context }) => {
    await loginAs(page, USERS.member);
    await page.goto("/account");
    await page.waitForLoadState("networkidle");
    // Wie nach Ablauf: der Browser hat keine Sitzungs-Cookies mehr.
    await context.clearCookies();

    await page.getByLabel("Vorname", { exact: true }).fill("Nicht");
    await page.getByLabel("Nachname", { exact: true }).fill("Gespeichert");
    await page.getByRole("button", { name: "Profil speichern" }).click();
    await page.waitForURL("**/login**");
    await expect(page.getByRole("button", { name: "Anmelden" })).toBeVisible();
  });

  test("ein geändertes Profil steht sofort in der Kopfzeile", async ({ page }) => {
    const [vorher] = await sql`
      SELECT name, first_name, last_name, initials FROM "user" WHERE email = ${USERS.member}`;
    try {
      await loginAs(page, USERS.member);
      await page.goto("/account");
      await page.getByLabel("Vorname", { exact: true }).fill("Cache");
      await page.getByLabel("Nachname", { exact: true }).fill("Probe");
      await page.getByRole("button", { name: "Profil speichern" }).click();
      await expect(page.getByText("Profil gespeichert.")).toBeVisible();

      await page.goto("/machines");
      await page.getByLabel("Nutzermenü").click();
      await expect(page.getByRole("menu").getByText("Cache Probe")).toBeVisible();
    } finally {
      await sql`
        UPDATE "user" SET name = ${vorher.name}, first_name = ${vorher.first_name},
          last_name = ${vorher.last_name}, initials = ${vorher.initials}
        WHERE email = ${USERS.member}`;
    }
  });
});
