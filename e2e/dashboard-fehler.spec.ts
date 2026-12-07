import { expect, test } from "@playwright/test";
import { addFault, createMachine, sql, userIdByEmail } from "./helpers/db";
import { loginAs, USERS } from "./helpers/auth";

/*
  Übersicht: offene Fehler nach Priorität (Standard) oder Neueste — Umschalter
  über der Liste, Wahl gemerkt (Feedback 09/2026). Aus der Umfrage 11/2026:
  ein Klick führt direkt zum Fehler, die Liste lässt sich drucken, und am
  Handy bricht der Fehlertext nicht mehr Buchstabe für Buchstabe um.
*/
test.describe("Übersicht: Fehler-Sortierung", () => {
  let machineId: string;

  test.beforeAll(async () => {
    const ownerId = await userIdByEmail(USERS.owner);
    ({ machineId } = await createMachine({ ownerId, opdbRef: "E2E-DASHF" }));
    await addFault({ machineId, beschreibung: "E2E Sortierung mittel neu", prioritaet: "mittel" });
    const kritisch = await addFault({
      machineId,
      beschreibung: "E2E Sortierung kritisch alt",
      prioritaet: "kritisch",
    });
    await sql`UPDATE faults SET datum = now() - interval '2 days' WHERE id = ${kritisch}`;
  });

  test.afterAll(async () => {
    await sql`DELETE FROM machines WHERE id = ${machineId}`;
  });

  const reihenfolge = async (page: import("@playwright/test").Page) => {
    const texte = await page.locator("section#fehler li").allInnerTexts();
    return {
      kritisch: texte.findIndex((t) => t.includes("E2E Sortierung kritisch alt")),
      mittel: texte.findIndex((t) => t.includes("E2E Sortierung mittel neu")),
    };
  };

  test("Priorität zuerst, Umschalter auf Neueste dreht die Reihenfolge", async ({ page }) => {
    await loginAs(page, USERS.owner);
    await page.goto("/dashboard?bereich=&ansicht=liste&fehlerSort=prioritaet");
    let r = await reihenfolge(page);
    expect(r.kritisch).toBeGreaterThanOrEqual(0);
    expect(r.kritisch).toBeLessThan(r.mittel);

    await page.getByRole("link", { name: "Neueste" }).click();
    await expect(page).toHaveURL(/fehlerSort=neueste/);
    r = await reihenfolge(page);
    expect(r.mittel).toBeLessThan(r.kritisch);
  });

  test("Klick auf einen Fehler öffnet den Fehler-Reiter an genau dieser Zeile", async ({ page }) => {
    await loginAs(page, USERS.owner);
    await page.goto("/dashboard?bereich=&ansicht=liste&fehlerSort=prioritaet");
    const zeile = page.locator("section#fehler li").filter({ hasText: "E2E Sortierung kritisch alt" });
    await zeile.getByRole("link").first().click();
    await expect(page).toHaveURL(new RegExp(`/machines/${machineId}\\?bereich=fehler&fehler=[0-9a-f-]{36}#fehler-`));
    const gemeint = page.locator("li[data-hervorgehoben]");
    await expect(gemeint).toHaveCount(1);
    await expect(gemeint).toContainText("E2E Sortierung kritisch alt");
    await expect(gemeint).toBeInViewport();
  });

  test("Liste drucken: je Maschine gruppiert, der dringendste Fehler zuerst", async ({ page }) => {
    await loginAs(page, USERS.owner);
    await page.goto("/dashboard?bereich=&ansicht=liste");
    await page.getByRole("link", { name: "Liste drucken" }).click();
    await expect(page).toHaveURL(/\/dashboard\/fehler-liste/);
    await expect(page.getByRole("button", { name: "Drucken" })).toBeVisible();
    const gruppe = page.locator("section").filter({ hasText: "E2E Sortierung kritisch alt" });
    const texte = await gruppe.getByRole("listitem").allInnerTexts();
    const kritisch = texte.findIndex((t) => t.includes("E2E Sortierung kritisch alt"));
    const mittel = texte.findIndex((t) => t.includes("E2E Sortierung mittel neu"));
    expect(kritisch).toBeGreaterThanOrEqual(0);
    expect(kritisch).toBeLessThan(mittel);
  });

  test("Handy im Hochformat: der Fehlertext bekommt die Zeilenbreite, Badges rutschen darunter", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}?bereich=fehler`);
    const text = page.getByText("E2E Sortierung kritisch alt", { exact: true });
    await expect(text).toBeVisible();
    const breite = (await text.boundingBox())?.width ?? 0;
    expect(breite).toBeGreaterThan(190);
  });
});
