import { expect, test } from "@playwright/test";
import { del } from "@vercel/blob";
import { createMachine, sql, userIdByEmail } from "./helpers/db";
import { loginAs, USERS } from "./helpers/auth";
import { png } from "./helpers/png";

/*
  Verkleinerte Fassungen (lib/foto.ts) an Maschinenfoto und Profilbild — das
  Fehlerfoto und das Nachtragen stehen in fehler-erfassen.spec.ts. Schreibt in
  den ECHTEN Store und löscht seine Dateien in afterAll.
*/
test.describe("Foto-Fassungen", () => {
  let machineId: string;
  const hochgeladen: string[] = [];

  test.beforeAll(async () => {
    const ownerId = await userIdByEmail(USERS.owner);
    ({ machineId } = await createMachine({ ownerId, opdbRef: "E2E9-FOTO", modell: "E2E Fotoautomat" }));
  });

  test.afterAll(async () => {
    if (hochgeladen.length > 0) await del(hochgeladen);
    await sql`DELETE FROM machines WHERE id = ${machineId}`;
    await sql`UPDATE "user" SET image = NULL, image_klein = NULL WHERE email = ${USERS.owner}`;
  });

  test("Maschinenfoto: Liste zeigt die kleine Fassung, die Seite öffnet die mittlere", async ({ page }) => {
    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}/edit`);
    // Erst wenn die Seite hydriert ist, hört das Dateifeld auf die Auswahl.
    await page.waitForLoadState("networkidle");
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "automat.png",
      mimeType: "image/png",
      buffer: png(2000, 1200),
    });
    await expect(page.locator('input[name="fotoUrl"]')).toHaveCount(1, { timeout: 60_000 });
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await page.waitForURL((u) => u.pathname === `/machines/${machineId}`);

    const [m] = await sql`SELECT foto_url, foto_klein_url, foto_mittel_url FROM machines WHERE id = ${machineId}`;
    const { foto_url: foto, foto_klein_url: klein, foto_mittel_url: mittel } = m as Record<string, string>;
    hochgeladen.push(foto, klein, mittel);
    expect(klein).toBe(foto.replace(/\.png$/, ".klein.jpg"));
    expect(mittel).toBe(foto.replace(/\.png$/, ".mittel.jpg"));

    await expect(page.locator(`a[href="${mittel}"] img[src="${klein}"]`)).toBeVisible();
    await page.goto("/machines?ansicht=karten");
    await expect(page.locator(`img[src="${klein}"]`).first()).toBeVisible();
  });

  test("Profilbild: nur die kleine Fassung, und sie steht in der Kopfzeile", async ({ page }) => {
    await loginAs(page, USERS.owner);
    await page.goto("/account");
    await page.getByLabel("Vorname", { exact: true }).fill("E2E");
    await page.getByLabel("Nachname", { exact: true }).fill("Owner");
    await page.locator('input[type="file"]').first().setInputFiles({
      name: "ich.png",
      mimeType: "image/png",
      buffer: png(1800, 1800),
    });
    await expect(page.locator('input[name="avatarUrl"]')).toHaveCount(1, { timeout: 60_000 });
    await page.getByRole("button", { name: "Profil speichern" }).click();
    await expect(page.getByText("Profil gespeichert.")).toBeVisible();

    const [u] = await sql`SELECT image, image_klein FROM "user" WHERE email = ${USERS.owner}`;
    hochgeladen.push(u.image as string, u.image_klein as string);
    expect(u.image_klein).toBe((u.image as string).replace(/\.png$/, ".klein.jpg"));
    // Für ein Profilbild gibt es keine mittlere Fassung.
    const mittel = await fetch((u.image as string).replace(/\.png$/, ".mittel.jpg"), { method: "HEAD" });
    expect(mittel.status).toBe(404);

    await page.goto("/machines");
    await expect(page.getByLabel("Nutzermenü").locator(`img[src="${u.image_klein}"]`)).toBeVisible();
  });
});
