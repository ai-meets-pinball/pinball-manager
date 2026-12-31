import { expect, test } from "@playwright/test";
import { del, head, put } from "@vercel/blob";
import { addFault, addRepair, createMachine, sql, userIdByEmail } from "./helpers/db";
import { loginAs, USERS } from "./helpers/auth";
import { png } from "./helpers/png";

/*
  Feedback-Runde 15.10.: neue Kategorien (Amu), „Speichern & nächster Fehler"
  (Amu), die Fehler-Werkzeuge direkt in der Übersicht (Dirk) und Fotos per
  Direkt-Upload in den Blob-Speicher (Kai). Der Foto-Test schreibt in den
  ECHTEN Store (es gibt nur einen) und löscht seine Datei in afterAll.
*/
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("Fehler erfassen", () => {
  let machineId: string;

  test.beforeAll(async () => {
    const ownerId = await userIdByEmail(USERS.owner);
    ({ machineId } = await createMachine({ ownerId, opdbRef: "E2E9-ERF" }));
  });

  const hochgeladen: string[] = [];

  test.afterAll(async () => {
    if (hochgeladen.length > 0) await del(hochgeladen);
    await sql`DELETE FROM machines WHERE id = ${machineId}`;
  });

  test("Foto geht direkt in den Speicher und hängt am Fehler", async ({ page }) => {
    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}/faults/new`);
    await page.getByLabel("Beschreibung / Symptom").fill("E2E Fehler mit Foto");
    await page
      .locator('input[type="file"][accept="image/*"]')
      .setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG });
    // Hochgeladen = die URL steht als verstecktes Feld im Formular.
    await expect(page.locator('input[name="bildUrl"]')).toHaveCount(1, { timeout: 30_000 });
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await page.waitForURL((u) => u.pathname === `/machines/${machineId}`);

    const [r] = await sql`
      SELECT fi.url, fi.klein_url, fi.mittel_url FROM fault_images fi JOIN faults f ON f.id = fi.fault_id
      WHERE f.machine_id = ${machineId} AND f.beschreibung = 'E2E Fehler mit Foto'`;
    hochgeladen.push(r.url as string);
    expect(new URL(r.url as string).host).toMatch(/\.public\.blob\.vercel-storage\.com$/);
    const res = await fetch(r.url as string, { method: "HEAD" });
    expect(res.headers.get("content-type")).toBe("image/png");
    // 1 × 1 Pixel: schon klein genug, es gibt keine Fassungen.
    expect([r.klein_url, r.mittel_url]).toEqual([null, null]);
  });

  test("großes Foto: der Browser legt zwei verkleinerte Fassungen dazu, die Ansicht nutzt sie", async ({ page }) => {
    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}/faults/new`);
    await page.getByLabel("Beschreibung / Symptom").fill("E2E Fehler mit großem Foto");
    await page
      .locator('input[type="file"][accept="image/*"]')
      .setInputFiles({ name: "gross.png", mimeType: "image/png", buffer: png(2400, 1800) });
    await expect(page.locator('input[name="bildUrl"]')).toHaveCount(1, { timeout: 60_000 });
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await page.waitForURL((u) => u.pathname === `/machines/${machineId}`);

    const [r] = await sql`
      SELECT fi.url, fi.klein_url, fi.mittel_url FROM fault_images fi JOIN faults f ON f.id = fi.fault_id
      WHERE f.machine_id = ${machineId} AND f.beschreibung = 'E2E Fehler mit großem Foto'`;
    const { url, klein_url: klein, mittel_url: mittel } = r as Record<string, string>;
    hochgeladen.push(url, klein, mittel);
    const ohneEndung = url.replace(/\.png$/, "");
    expect(klein).toBe(`${ohneEndung}.klein.jpg`);
    expect(mittel).toBe(`${ohneEndung}.mittel.jpg`);

    // Echte JPEGs in den verlangten Maßen — im Browser nachgemessen.
    const masse = (quelle: string) =>
      page.evaluate(async (q) => {
        const antwort = await fetch(q);
        const bild = await createImageBitmap(await antwort.blob());
        return [antwort.headers.get("content-type"), bild.width, bild.height];
      }, quelle);
    expect(await masse(klein)).toEqual(["image/jpeg", 512, 384]);
    expect(await masse(mittel)).toEqual(["image/jpeg", 1600, 1200]);

    // Die Kachel zeigt die kleine Fassung, das Antippen öffnet die mittlere.
    await page.goto(`/machines/${machineId}?bereich=fehler`);
    const kachel = page.getByRole("link", { name: "Foto zum Fehler" }).filter({ has: page.locator(`img[src="${klein}"]`) });
    await expect(kachel).toHaveAttribute("href", mittel);
    // Das Original bleibt erreichbar: eigener Knopf an der Kachel.
    await expect(page.getByRole("link", { name: "Original öffnen (volle Auflösung)" })).toHaveAttribute("href", url);
  });

  test("Admin → Fotos trägt fehlende Fassungen nach — auch im Ordner eines anderen", async ({ page }) => {
    // Das große Foto von eben, als wäre es von früher: keine Fassungen
    // verzeichnet. Die Dateien bleiben liegen — der Nachtrag überschreibt sie
    // (ein gelöschter und gleich wieder angelegter Pfad liefert aus dem CDN
    // noch bis zu einer Minute „nicht gefunden").
    const [alt] = await sql`
      SELECT fi.id, fi.url, fi.klein_url, fi.mittel_url FROM fault_images fi JOIN faults f ON f.id = fi.fault_id
      WHERE f.machine_id = ${machineId} AND f.beschreibung = 'E2E Fehler mit großem Foto'`;
    await sql`UPDATE fault_images SET klein_url = NULL, mittel_url = NULL WHERE id = ${alt.id}`;
    const vorher = (await head(alt.klein_url as string)).uploadedAt;

    // Untergeschoben: neben dem 1-×-1-Foto (zu klein für jede Fassung) liegen
    // Dateien mit den Namen seiner Fassungen — so, wie sie jemand in einem
    // geteilten Ordner ablegen könnte. Der Nachtrag darf sie nicht eintragen.
    const [winzig] = await sql`
      SELECT fi.id, fi.url FROM fault_images fi JOIN faults f ON f.id = fi.fault_id
      WHERE f.machine_id = ${machineId} AND f.beschreibung = 'E2E Fehler mit Foto'`;
    const fremdesJpeg = Buffer.from(await (await fetch(alt.klein_url as string)).arrayBuffer());
    for (const fassung of ["klein", "mittel"]) {
      const pfad = new URL(winzig.url as string).pathname.slice(1).replace(/\.png$/, `.${fassung}.jpg`);
      const { url } = await put(pfad, fremdesJpeg, { access: "public", contentType: "image/jpeg", allowOverwrite: true });
      hochgeladen.push(url);
    }

    await loginAs(page, USERS.admin);
    await page.goto("/admin/fotos");
    await expect(page.getByText(new URL(alt.url as string).pathname.slice(1))).toBeVisible();
    await page.getByRole("button", { name: /Kleine Fassungen erzeugen/ }).click();
    // Filter statt nacktem getByRole: seit Next 16.5 trägt auch die Dev-Anzeige
    // („Rendering…") role="status" — ohne Filter trifft der Locator zwei Elemente.
    await expect(page.getByRole("status").filter({ hasText: "nachgetragen" })).toContainText("1 nachgetragen, 1 ohne Fassung", { timeout: 90_000 });
    const [unberuehrt] = await sql`SELECT klein_url, mittel_url FROM fault_images WHERE id = ${winzig.id}`;
    expect([unberuehrt.klein_url, unberuehrt.mittel_url]).toEqual([null, null]);

    const [neu] = await sql`SELECT klein_url, mittel_url FROM fault_images WHERE id = ${alt.id}`;
    expect([neu.klein_url, neu.mittel_url]).toEqual([alt.klein_url, alt.mittel_url]);
    // Wirklich neu hochgeladen (vom Admin, in den Ordner des Owners), nicht
    // bloß die alte Datei wiedergefunden.
    const jetzt = await head(neu.klein_url as string);
    expect(jetzt.contentType).toBe("image/jpeg");
    expect(jetzt.uploadedAt.getTime()).toBeGreaterThan(vorher.getTime());
  });

  test("Speichern & nächster: zwei Fehler am Stück, neue Kategorie", async ({ page }) => {
    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}/faults/new`);
    await page.getByLabel("Beschreibung / Symptom").fill("E2E Ball hängt am Scoop");
    await page.locator('select[name="kategorie"]').selectOption("Ballhänger");
    await page.getByRole("button", { name: "Speichern & nächster Fehler" }).click();

    // Zurück im leeren Formular, mit Bestätigung.
    await page.waitForURL((u) => u.pathname === `/machines/${machineId}/faults/new` && u.searchParams.has("gespeichert"));
    await expect(page.getByRole("status").filter({ hasText: "Fehler gespeichert" })).toBeVisible();
    await expect(page.getByLabel("Beschreibung / Symptom")).toHaveValue("");

    await page.getByLabel("Beschreibung / Symptom").fill("E2E Linker Finger schwach");
    await page.locator('select[name="kategorie"]').selectOption("Flipperfinger");
    await page.getByRole("button", { name: "Speichern", exact: true }).click();
    await page.waitForURL((u) => u.pathname === `/machines/${machineId}`);

    const rows = await sql`
      SELECT beschreibung, kategorie FROM faults WHERE machine_id = ${machineId}
      AND beschreibung IN ('E2E Ball hängt am Scoop', 'E2E Linker Finger schwach') ORDER BY datum`;
    expect(rows.map((r) => [r.beschreibung, r.kategorie])).toEqual([
      ["E2E Ball hängt am Scoop", "Ballhänger"],
      ["E2E Linker Finger schwach", "Flipperfinger"],
    ]);
  });

  test("alte Kategorie bleibt beim Bearbeiten erhalten", async ({ page }) => {
    const faultId = await addFault({ machineId, beschreibung: "E2E Altkategorie" });
    await sql`UPDATE faults SET kategorie = 'Elektronik' WHERE id = ${faultId}`;
    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}/faults/${faultId}/edit`);
    await expect(page.locator('select[name="kategorie"]')).toHaveValue("Elektronik");
    await page.getByRole("button", { name: "Speichern" }).click();
    await page.waitForURL((u) => u.pathname === `/machines/${machineId}`);
    const [r] = await sql`SELECT kategorie FROM faults WHERE id = ${faultId}`;
    expect(r.kategorie).toBe("Elektronik");
  });

  test("Fotos beim Bearbeiten ergänzen und entfernen (Feedback Averell)", async ({ page }) => {
    const faultId = await addFault({ machineId, beschreibung: "E2E Fotos nachträglich" });
    const fotos = () => sql`SELECT url FROM fault_images WHERE fault_id = ${faultId} ORDER BY created_at`;
    // Vier Fotos hängen schon dran (nur Zeilen, keine Dateien) — eins ist noch frei.
    for (const n of [1, 2, 3, 4]) {
      await sql`INSERT INTO fault_images (fault_id, url, created_at)
        VALUES (${faultId}, ${`https://example.invalid/alt-${n}.png`}, now() - ${10 - n} * interval '1 minute')`;
    }
    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}/faults/${faultId}/edit`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("4/5 Bilder")).toBeVisible();

    // Zwei gewählt, nur eins passt noch.
    const datei = { name: "neu.png", mimeType: "image/png", buffer: PNG };
    await page.locator('input[type="file"][accept="image/*"]').setInputFiles([datei, datei]);
    await expect(page.getByText("5/5 Bilder (Maximum erreicht)")).toBeVisible();
    await expect(page.locator('input[name="bildUrl"]')).toHaveCount(1, { timeout: 30_000 });
    hochgeladen.push(await page.locator('input[name="bildUrl"]').inputValue());

    // Das erste alte entfernen: erst beim Speichern wirksam.
    await page.getByRole("button", { name: "Gespeichertes Foto entfernen" }).first().click();
    await expect(page.getByText("4/5 Bilder")).toBeVisible();
    expect(await fotos()).toHaveLength(4);

    await page.getByRole("button", { name: "Speichern", exact: true }).first().click();
    await page.waitForURL((u) => u.pathname === `/machines/${machineId}`);
    expect((await fotos()).map((f) => f.url)).toEqual([
      "https://example.invalid/alt-2.png",
      "https://example.invalid/alt-3.png",
      "https://example.invalid/alt-4.png",
      hochgeladen.at(-1),
    ]);
  });

  test("Übersicht: offene Fehler mit Reparatur, Bearbeiten und Löschen", async ({ page }) => {
    await addFault({ machineId, beschreibung: "E2E Ball hängt am Scoop" });
    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}?bereich=uebersicht`);
    const zeile = page.getByRole("row").filter({ hasText: "E2E Ball hängt am Scoop" }).first();
    await expect(zeile.getByRole("link", { name: "Reparatur" })).toBeVisible();
    await zeile.getByRole("link", { name: "Fehler bearbeiten" }).click();
    await page.waitForURL((u) => u.pathname.endsWith("/edit"));
    await expect(page.getByLabel("Beschreibung / Symptom")).toHaveValue("E2E Ball hängt am Scoop");
  });

  test("behobener Fehler zeigt die Lösung aus der Reparatur", async ({ page }) => {
    const faultId = await addFault({ machineId, beschreibung: "E2E Fehler mit Lösung", status: "behoben" });
    const repairId = await addRepair(machineId); // Maßnahme „E2E Massnahme", erledigt
    await sql`INSERT INTO repair_faults (repair_id, fault_id) VALUES (${repairId}, ${faultId})`;

    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}?bereich=fehler`);
    const zeile = page.getByRole("listitem").filter({ hasText: "E2E Fehler mit Lösung" });
    const loesung = zeile.getByRole("link", { name: /Lösung: E2E Massnahme/ });
    await expect(loesung).toBeVisible();
    await expect(loesung).toHaveAttribute("href", `/machines/${machineId}/repairs/${repairId}/edit`);
  });

  test("Suche im Fehler-Reiter findet auch die Lösung aus der Reparatur (Feedback Dirk)", async ({
    page,
  }) => {
    const faultId = await addFault({ machineId, beschreibung: "E2E Flipper links lahm", status: "behoben" });
    await addFault({ machineId, beschreibung: "E2E Display flackert" });
    const repairId = await addRepair(machineId);
    await sql`UPDATE repairs SET diagnose = 'E2E Spulenhülse ausgeschlagen' WHERE id = ${repairId}`;
    await sql`INSERT INTO repair_faults (repair_id, fault_id) VALUES (${repairId}, ${faultId})`;

    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}?bereich=fehler`);
    const suche = page.getByLabel("Fehler und Lösungen durchsuchen");
    // Begriff steht NUR in der Diagnose der verknüpften Reparatur.
    await suche.fill("spulenhülse");
    await suche.press("Enter");
    await page.waitForURL((u) => u.searchParams.get("q") === "spulenhülse");
    await expect(page.getByRole("listitem").filter({ hasText: "E2E Flipper links lahm" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "E2E Display flackert" })).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get("bereich")).toBe("fehler");

    // Statusfilter hält die Suche; „Offen" schließt den behobenen Treffer aus.
    await page.getByRole("link", { name: "Offen", exact: true }).click();
    await page.waitForURL((u) => u.searchParams.get("faultStatus") === "offen");
    await expect(page.getByText("Kein Fehler passt zu „spulenhülse“.")).toBeVisible();
  });

  test("Übersicht: „Neuer Fehler“ direkt am Gerät (Feedback Averell)", async ({ page }) => {
    await loginAs(page, USERS.owner);
    await page.goto(`/machines/${machineId}`);
    await page.getByRole("link", { name: "Neuer Fehler" }).click();
    await page.waitForURL((u) => u.pathname === `/machines/${machineId}/faults/new`);
  });
});
