import { expect, test, type BrowserContext } from "@playwright/test";
import { sql } from "./helpers/db";
import { loginAs, USERS } from "./helpers/auth";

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
