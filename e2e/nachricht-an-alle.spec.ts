import { expect, test } from "@playwright/test";
import { BASE_URL, loginAs, USERS } from "./helpers/auth";

/*
  Nachricht an alle Nutzer (Super-Admin): alle Konten mit bestätigter Adresse
  sind vorausgewählt, die Vorschau zeigt den gerenderten Text, verschickt wird
  nur an die Auswahl. Ohne RESEND_API_KEY (playwright.config.ts) scheitert der
  Versand vor dem Mail-Protokoll — der Beleg ist die Ergebniszeile je Person.
*/
const BETREFF = "E2E Nachricht an alle";

test.describe("Nachricht an alle", () => {
  test("alle vorausgewählt; verschickt wird nur an die Auswahl", async ({ page }) => {
    await loginAs(page, USERS.admin);
    await page.goto("/admin/nachricht");
    const block = page.getByTestId("nachricht-Alle Nutzer");
    await expect(block.getByRole("checkbox", { name: USERS.member, exact: true })).toBeChecked();
    await expect(block.getByRole("checkbox", { name: USERS.outsider, exact: true })).toBeChecked();

    await block.getByRole("checkbox", { name: "Alle auswählen: Alle Nutzer" }).uncheck();
    await block.getByRole("checkbox", { name: USERS.member, exact: true }).check();
    await block.getByLabel("Betreff").fill(BETREFF);
    await block.getByLabel("Text").fill("Hallo {{vorname}},\n\ndas ist neu: https://example.com/ergebnisse");
    await expect(block.frameLocator("iframe").getByRole("link", { name: "https://example.com/ergebnisse" })).toBeVisible();

    await block.getByRole("button", { name: /Verschicken … \(1\)/ }).click();
    await page.getByRole("button", { name: "Ja, verschicken" }).click();
    await expect(block.getByText(`${USERS.member} — Versand fehlgeschlagen`)).toBeVisible();

    // Die Ergebniszeilen nennen nur die Auswahl — niemanden sonst.
    await expect(block.getByText(`${USERS.outsider} —`)).toHaveCount(0);
  });

  test("ein Mitglied kommt nicht auf die Seite", async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: BASE_URL });
    const mitglied = await ctx.newPage();
    await loginAs(mitglied, USERS.member);
    await mitglied.goto("/admin/nachricht");
    await expect(mitglied.getByTestId("nachricht-Alle Nutzer")).toHaveCount(0);
    await ctx.close();
  });
});
