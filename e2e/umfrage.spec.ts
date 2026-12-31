import { expect, test } from "@playwright/test";
import { sql } from "./helpers/db";
import { BASE_URL, loginAs, USERS } from "./helpers/auth";

/*
  Umfragen: aus der Vorlage anlegen → Testlauf im Entwurf (zählt nicht) →
  Personen einladen (startet die Umfrage, sperrt die Fragen, räumt den Testlauf
  weg) → unangemeldet über den persönlichen Link Frage für Frage antworten →
  Auswertung ohne Namen, „mit Namen"-Frage mit Namen, Freitext → Feedback →
  Erinnerung → Ende vorbei = Ergebnisse für Teilnehmende, sonst beendet; neues
  Ende = läuft wieder.
  Ohne RESEND_API_KEY (playwright.config.ts) scheitert der Versand; die
  Teilnahme bleibt — der Beleg ist die DB.
*/

const ZUKUNFT = "2099-12-31";
let umfrageId = "";
let memberToken = "";

test.describe.configure({ mode: "serial" });

test.describe("Umfragen", () => {
  test.afterAll(async () => {
    if (umfrageId) await sql`DELETE FROM umfragen WHERE id = ${umfrageId}`;
    await sql`DELETE FROM feedback WHERE beschreibung LIKE '%E2E genervt%'`;
  });

  test("Vorlage anlegen, Testlauf speichert und zählt nicht", async ({ page }) => {
    await loginAs(page, USERS.admin);
    await page.goto("/admin/umfragen");
    await page.getByRole("button", { name: "Neue Umfrage" }).click();
    await page.getByRole("button", { name: "Anlegen" }).click();
    await page.waitForURL(/\/admin\/umfragen\/[0-9a-f-]{36}/);
    umfrageId = page.url().split("/admin/umfragen/")[1].split("?")[0];
    await expect(page.getByRole("listitem").filter({ hasText: "Der AI-Stammtisch geht bald weiter" })).toBeVisible();
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM umfrage_fragen WHERE umfrage_id = ${umfrageId}`;
    expect(n).toBe(11);

    await page.locator('input[name="endetAm"]').fill(ZUKUNFT);
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Gespeichert.")).toBeVisible();

    const popupKommt = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Testlauf" }).click();
    const test = await popupKommt;
    await expect(test.getByText("Testlauf — zählt nicht")).toBeVisible();
    await test.getByRole("button", { name: "Los geht's" }).click();
    await test.getByRole("button", { name: "Maschinen verwalten" }).click();
    await expect(test.getByText("✓ gespeichert")).toBeVisible();
    const [{ t }] = await sql`
      SELECT count(*)::int AS t FROM umfrage_antworten a
      JOIN umfrage_teilnahmen p ON p.id = a.teilnahme_id
      WHERE p.umfrage_id = ${umfrageId} AND p.test`;
    expect(t).toBe(1);

    await page.goto(`/admin/umfragen/${umfrageId}?tab=auswertung`);
    await expect(page.getByText("0 / 0", { exact: true })).toBeVisible();
  });

  test("Einladen startet die Umfrage, sperrt die Fragen, räumt den Testlauf weg", async ({ page }) => {
    await loginAs(page, USERS.admin);
    await page.goto(`/admin/umfragen/${umfrageId}?tab=einladen`);
    // „Alle auswählen" gilt für die Treffer der Suche — und wieder abwählen.
    await page.getByRole("textbox", { name: "Personen suchen" }).fill("e2e-");
    const alle = page.getByRole("checkbox", { name: "Alle auswählen" });
    await alle.check();
    await expect(page.getByRole("checkbox", { name: USERS.member })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: USERS.outsider })).toBeChecked();
    await alle.uncheck();
    await expect(page.getByText("0 ausgewählt")).toBeVisible();
    await page.getByRole("textbox", { name: "Personen suchen" }).fill("");
    await page.getByRole("checkbox", { name: USERS.member }).check();
    await page.getByRole("checkbox", { name: USERS.outsider }).check();
    await page.getByRole("button", { name: /Einladen … \(2\)/ }).click();
    await page.getByRole("button", { name: "Ja, einladen" }).click();
    await expect(page.getByText(`${USERS.member} — Teilnahme angelegt, Versand fehlgeschlagen`)).toBeVisible();

    const [u] = await sql`SELECT status, gestartet_am FROM umfragen WHERE id = ${umfrageId}`;
    expect(u.status).toBe("laufend");
    expect(u.gestartet_am).toBeTruthy();
    const teilnahmen = await sql`
      SELECT p.test, p.token, u.email FROM umfrage_teilnahmen p JOIN "user" u ON u.id = p.user_id
      WHERE p.umfrage_id = ${umfrageId}`;
    expect(teilnahmen.filter((r) => r.test)).toHaveLength(0);
    expect(teilnahmen).toHaveLength(2);
    memberToken = teilnahmen.find((r) => r.email === USERS.member)!.token;
    expect(memberToken).toMatch(/^[0-9a-f]{48}$/);

    await page.goto(`/admin/umfragen/${umfrageId}?tab=fragen`);
    const bearbeiten = page.getByRole("button", { name: "Bearbeiten" }).first();
    await expect(bearbeiten).toBeDisabled();
    await expect(bearbeiten).toHaveAttribute("title", /Die Umfrage läuft — Fragen sind gesperrt/);
  });

  test("Unangemeldet über den Link: Frage für Frage bis Fertig", async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: BASE_URL });
    const p = await ctx.newPage();
    await p.goto(`/u/${memberToken}`);
    await expect(p.getByText("In der Auswertung erscheinen deine Antworten ohne deinen Namen.")).toBeVisible();
    await p.getByRole("button", { name: "Los geht's" }).click();

    await expect(p.getByText("Frage 1 von 10")).toBeVisible(); // Bewertung zählt erst mit Auswahl
    await p.getByRole("button", { name: "Maschinen verwalten" }).click();
    await expect(p.getByText("✓ gespeichert")).toBeVisible();
    await expect(p.getByText("Frage 1 von 11")).toBeVisible();
    await p.getByRole("button", { name: "Weiter" }).click();

    await p.getByRole("button", { name: "jede Woche" }).click(); // springt von selbst weiter
    await expect(p.getByText("Frage 3 von 11")).toBeVisible();
    await p.getByRole("button", { name: "beides" }).click();
    await expect(p.getByText("Frage 4 von 11")).toBeVisible();
    await p.getByRole("button", { name: /empfehlen\?: 8$/ }).click();
    await expect(p.getByText("Frage 5 von 11")).toBeVisible();

    await p.getByRole("button", { name: "gut", exact: true }).click();
    await expect(p.getByText("✓ gespeichert")).toBeVisible();
    await p.getByRole("button", { name: "Weiter" }).click();

    await p.getByRole("textbox", { name: "Was hat zuletzt genervt oder nicht geklappt?" }).fill("E2E genervt: der Speichern-Knopf");
    await p.getByRole("button", { name: "Weiter" }).click(); // Freitext wird beim Weiterblättern gespeichert
    await expect(p.getByText("Frage 7 von 11")).toBeVisible();
    for (const n of [8, 9, 10, 11]) {
      await p.getByRole("button", { name: "Überspringen" }).click();
      await expect(p.getByText(`Frage ${n} von 11`)).toBeVisible();
    }
    await expect(p.getByText("Diese Antwort sieht der Admin mit deinem Namen.")).toBeVisible();
    await p.getByRole("button", { name: "ja, gerne" }).click(); // letzte Frage → Fertig
    await expect(p.getByRole("heading", { name: /^Danke, / })).toBeVisible();
    await expect(p.getByText(/Du hast 7 von 11 Fragen beantwortet/)).toBeVisible();

    const [t] = await sql`SELECT id, fertig_am FROM umfrage_teilnahmen WHERE token = ${memberToken}`;
    expect(t.fertig_am).toBeTruthy();
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM umfrage_antworten WHERE teilnahme_id = ${t.id}`;
    expect(n).toBe(7);
    await ctx.close();
  });

  test("Auswertung: Meinungen ohne Namen, mit-Namen-Frage mit Namen, Freitext → Feedback", async ({ page }) => {
    await loginAs(page, USERS.admin);
    await page.goto(`/admin/umfragen/${umfrageId}?tab=auswertung`);
    await expect(page.getByText("1 / 2", { exact: true })).toBeVisible();
    const text = page.getByRole("listitem").filter({ hasText: "E2E genervt: der Speichern-Knopf" });
    await expect(text).toContainText("ohne Namen");
    await expect(page.getByRole("row").filter({ hasText: USERS.member })).toContainText("ja, gerne");

    await text.getByRole("button", { name: "→ Feedback" }).click();
    await expect(text.getByText("✓ als Feedback angelegt")).toBeVisible();
    const [fb] = await sql`SELECT typ, titel FROM feedback WHERE beschreibung LIKE '%E2E genervt%'`;
    expect(fb.typ).toBe("verbesserung");
  });

  test("Nachricht: Gruppe nach „ja, gerne“ und alle anderen; wer nie geantwortet hat, fehlt", async ({ page }) => {
    await loginAs(page, USERS.admin);
    await page.goto(`/admin/umfragen/${umfrageId}?tab=nachricht`);
    const ja = page.getByTestId("nachricht-„ja, gerne“");
    await expect(ja.getByRole("heading")).toHaveText("„ja, gerne“ (1)");
    await expect(ja.getByRole("checkbox", { name: USERS.member })).toBeChecked();
    // Der Outsider ist eingeladen, hat aber nie geantwortet — in keiner Gruppe.
    await expect(page.getByText(USERS.outsider)).toHaveCount(0);
    const andere = page.getByTestId("nachricht-Alle anderen Teilnehmenden");
    await expect(andere.getByText("Niemand in dieser Gruppe.")).toBeVisible();

    await ja.getByLabel("Betreff").fill("E2E Stammtisch");
    await ja.getByLabel("Text").fill("Hallo {{vorname}},\n\nwir treffen uns hier: https://example.com/meet");
    await expect(ja.frameLocator("iframe").getByRole("link", { name: "https://example.com/meet" })).toBeVisible();
    await ja.getByRole("button", { name: "Testmail an mich" }).click();
    await expect(ja.getByText("Testmail konnte nicht gesendet werden (siehe Mail-Protokoll).")).toBeVisible();
    await ja.getByRole("button", { name: /Verschicken … \(1\)/ }).click();
    await page.getByRole("button", { name: "Ja, verschicken" }).click();
    await expect(ja.getByText(`${USERS.member} — Versand fehlgeschlagen`)).toBeVisible();
  });

  test("Präsentation: anonym, erst ohne, dann mit Zusammenfassung; nur Super-Admin", async ({ page, browser }) => {
    await loginAs(page, USERS.admin);
    await page.goto(`/praesentation/umfragen/${umfrageId}`);
    await expect(page.getByRole("heading", { name: "Wie läuft's mit dem Pinball Manager?" })).toBeVisible();
    await expect(page.getByText("1 von 2", { exact: true })).toBeVisible();
    await expect(page.getByText("Noch keine Zusammenfassung — Themen und Maßnahmen folgen.")).toBeVisible();
    for (const verboten of [USERS.member, USERS.outsider, "E2E genervt"]) {
      await expect(page.locator("body")).not.toContainText(verboten);
    }

    await sql`UPDATE umfragen SET zusammenfassung = ${sql.json({
      stand: "2026-11-29",
      kernaussagen: ["E2E Kernaussage"],
      themen: [{ titel: "E2E Thema", text: "Seiten laden träge.", nennungen: 2 }],
      massnahmen: [{ titel: "E2E Maßnahme", warum: "Häufigste Kritik.", prioritaet: "hoch" }],
    })} WHERE id = ${umfrageId}`;
    await page.reload();
    await expect(page.getByText("E2E Kernaussage")).toBeVisible();
    await expect(page.getByText("2 Nennungen")).toBeVisible();
    await expect(page.getByText("E2E Maßnahme")).toBeVisible();
    await expect(page.locator("body")).not.toContainText(USERS.member);

    const ctx = await browser.newContext({ baseURL: BASE_URL });
    const mitglied = await ctx.newPage();
    await loginAs(mitglied, USERS.member);
    await mitglied.goto(`/praesentation/umfragen/${umfrageId}`);
    await expect(mitglied).toHaveURL(/\/machines/);
    await ctx.close();
  });

  test("Öffentliche Ergebnisse: ohne Veröffentlichungsdatum 404, mit Datum für alle sichtbar — anonym", async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: BASE_URL });
    const gast = await ctx.newPage();
    expect((await gast.goto("/ergebnisse"))?.status()).toBe(404);

    await sql`UPDATE umfragen SET zusammenfassung = ${sql.json({
      stand: "2026-11-29",
      veroeffentlicht: "2099-01-01",
      kernaussagen: ["E2E Kernaussage"],
      themen: [{ titel: "E2E Thema", text: "Seiten laden träge.", nennungen: 2 }],
      massnahmen: [
        { titel: "E2E Maßnahme", warum: "Häufigste Kritik.", prioritaet: "hoch", stand: "erledigt", kommentar: "E2E: läuft jetzt in Frankfurt." },
        { titel: "E2E Wunsch", warum: "Zweimal genannt.", prioritaet: "mittel" },
      ],
    })} WHERE id = ${umfrageId}`;
    expect((await gast.goto("/ergebnisse"))?.status()).toBe(200);
    await expect(gast.getByRole("heading", { name: "Wie läuft's mit dem Pinball Manager?" })).toBeVisible();
    await expect(gast.getByText("1 von 2", { exact: true })).toBeVisible();
    await expect(gast.getByText("Was daraus geworden ist")).toBeVisible();
    const massnahme = gast.getByRole("listitem").filter({ hasText: "E2E Maßnahme" });
    await expect(massnahme.getByText("erledigt", { exact: true })).toBeVisible();
    await expect(massnahme).toContainText("E2E: läuft jetzt in Frankfurt.");
    await expect(gast.getByRole("heading", { name: /Modelle mit Spulen/ })).toBeVisible();
    // „ja, gerne" ist die Antwort auf eine Frage „mit Namen" — öffentlich ohne Aufschlüsselung.
    for (const verboten of [USERS.member, USERS.outsider, "E2E genervt", "ja, gerne"]) {
      await expect(gast.locator("body")).not.toContainText(verboten);
    }
    await ctx.close();
  });

  test("Erinnerung geht an die, die nicht fertig sind", async ({ page }) => {
    await loginAs(page, USERS.admin);
    await page.goto(`/admin/umfragen/${umfrageId}?tab=einladen`);
    await page.getByRole("button", { name: "Erinnerung senden …" }).click();
    await expect(page.getByText(/Erinnerung an 1 Person senden/)).toBeVisible();
    await page.getByRole("button", { name: "Ja, erinnern" }).click();
    await expect(page.getByText(`${USERS.outsider} — Versand fehlgeschlagen`)).toBeVisible();
  });

  test("Ende vorbei → Ergebnisse oder beendet; unbekannter Link → ungültig; neues Ende → läuft wieder", async ({ page }) => {
    await sql`UPDATE umfragen SET endet_am = now() - interval '1 minute' WHERE id = ${umfrageId}`;
    // Wer mitgemacht hat, sieht die Ergebnisse; wer nie geantwortet hat, nur „beendet".
    await page.goto(`/u/${memberToken}`);
    await expect(page.getByText(/Danke fürs Mitmachen! Das sind die Ergebnisse/)).toBeVisible();
    await expect(page.getByText("E2E Kernaussage")).toBeVisible();
    const [outsider] = await sql`
      SELECT t.token FROM umfrage_teilnahmen t JOIN "user" u ON u.id = t.user_id
      WHERE t.umfrage_id = ${umfrageId} AND u.email = ${USERS.outsider}`;
    await page.goto(`/u/${outsider.token}`);
    await expect(page.getByText("Diese Umfrage ist beendet. Danke!")).toBeVisible();
    await page.goto(`/u/${"0".repeat(48)}`);
    await expect(page.getByText("Dieser Link ist ungültig.")).toBeVisible();

    await loginAs(page, USERS.admin);
    await page.goto(`/admin/umfragen/${umfrageId}?tab=fragen`);
    await page.locator('input[name="endetAm"]').fill(ZUKUNFT);
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Gespeichert — die Umfrage läuft wieder.")).toBeVisible();
    await page.goto(`/u/${memberToken}`);
    await expect(page.getByText("Du hast schon geantwortet")).toBeVisible();
  });

  test("Geschlossen bleibt geschlossen, auch wenn danach die Texte gespeichert werden", async ({ page }) => {
    await loginAs(page, USERS.admin);
    await page.goto(`/admin/umfragen/${umfrageId}?tab=fragen`);
    await page.getByRole("button", { name: "Umfrage schließen" }).click();
    await page.getByRole("button", { name: "Ja, schließen" }).click();
    await expect(page.getByText("Umfrage geschlossen.")).toBeVisible();

    await page.goto(`/admin/umfragen/${umfrageId}?tab=einladen`);
    await page.locator('input[name="erinnerungBetreff"]').fill("E2E Erinnerung");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Gespeichert.", { exact: true })).toBeVisible();
    const [u] = await sql`SELECT status FROM umfragen WHERE id = ${umfrageId}`;
    expect(u.status).toBe("geschlossen");
  });
});
