// Modalità lezione: l'insegnante crea l'esercizio dallo studio, lo studente vede la consegna e la ritrova nel progetto.
import { expect, test } from "@playwright/test";
import { apri, errori } from "./aiuto";

test("insegnante: crea l'esercizio con titolo e consegna, il link e il contatore delle copie", async ({ page }) => {
  const err = errori(page);
  const chiamate: { method: string; body: Record<string, unknown> | null }[] = [];
  await apri(page);
  await page.route("**/rest/v1/esercizi*", (r) => {
    const req = r.request();
    chiamate.push({ method: req.method(), body: req.postDataJSON() });
    const row = { codice: "EsC123_xyz-ABCDEFGHIJ12", title: "Bassline", consegna: "Scrivi il basso", copie: 4, updated_at: "2026-11-26T10:00:00Z" };
    if (req.method() === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    if (req.method() === "DELETE") return r.fulfill({ status: 204, body: "" });
    return r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify(row) });
  });
  await page.locator(".hw-export > .hw-btn").click();
  await page.locator(".hw-export-menu button", { hasText: "Esercizio" }).click();
  const dialog = page.getByRole("dialog", { name: "Esercizio per gli studenti" });
  await expect(dialog.getByLabel("Titolo")).toHaveValue("Prova");
  await dialog.getByLabel("Titolo").fill("Bassline");
  await dialog.getByLabel("Consegna").fill("Scrivi il basso");
  await dialog.getByRole("button", { name: "Crea l'esercizio" }).click();
  await expect(page.locator("#ds-ex-url")).toHaveValue(/\/esercizio\/EsC123_xyz-ABCDEFGHIJ12$/);
  await expect(dialog).toContainText("Copiato 4 volte");
  // la fotografia porta la consegna dentro il progetto
  const crea = chiamate.find((c) => c.method === "POST");
  expect(crea?.body).toMatchObject({
    project_id: "prova",
    title: "Bassline",
    consegna: "Scrivi il basso",
    data: { version: 2, esercizio: { titolo: "Bassline", consegna: "Scrivi il basso" } },
  });
  page.once("dialog", (d) => {
    expect(d.message()).toContain("le consegne che hai ricevuto");
    void d.accept();
  });
  await dialog.getByRole("button", { name: "Togli il link" }).click();
  await expect(dialog.getByRole("button", { name: "Crea l'esercizio" })).toBeVisible();
  expect(err).toEqual([]);
});

test("pagina dell'esercizio: consegna, ascolto e Copia nel mio studio (con e senza login)", async ({ page }) => {
  const err = errori(page);
  await apri(page, "esercizio");
  await expect(page.getByRole("heading", { name: "Bassline in levare" })).toBeVisible();
  await expect(page.getByRole("region", { name: "La consegna" })).toContainText("Poi mettila nella canzone");
  await expect(page.getByRole("button", { name: "▶ Ascolta" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copia nel mio studio" })).toBeVisible();
  await expect(page.getByText("Serve un account")).toBeVisible();
  // il pulsante manda il form alla copia
  await expect(page.locator('form[action="/esercizio/codicediprova12345678/copia"]')).toHaveAttribute("method", "post");
  await apri(page, "esercizio-loggato");
  await expect(page.getByText("Nasce un progetto tuo")).toBeVisible();
  // chi ce l'ha già: niente seconda copia, il pulsante riapre la sua
  await apri(page, "esercizio-copiato");
  await expect(page.getByRole("link", { name: "Apri la tua copia" })).toHaveAttribute("href", "/studio/crea/00000000-0000-0000-0000-000000000003");
  await expect(page.getByRole("button", { name: "Copia nel mio studio" })).toHaveCount(0);
  expect(err).toEqual([]);
});

test("studente: la consegna sta nello studio, si riduce e chiede al coach", async ({ page }) => {
  const err = errori(page);
  await apri(page, "studente");
  const card = page.getByRole("region", { name: "Esercizio: Bassline in levare" });
  await expect(card).toContainText("Scrivi una bassline in levare");
  await card.getByRole("button", { name: "Riduci la consegna" }).click();
  await expect(card).not.toContainText("Scrivi una bassline");
  await card.getByRole("button", { name: /Esercizio · Bassline/ }).click();
  await card.getByRole("button", { name: "Chiedi al coach" }).click();
  await expect(page.locator(".ds-chat-msg").filter({ hasText: "Aiutami con l'esercizio" })).toBeVisible();
  expect(err).toEqual([]);
});

test("studente: manda la sua copia all'insegnante con nome e messaggio, poi la aggiorna e la ritira", async ({ page }) => {
  const err = errori(page);
  const chiamate: { method: string; body: Record<string, unknown> | null }[] = [];
  await apri(page, "studente");
  await page.route("**/rest/v1/consegne*", (r) => {
    const req = r.request();
    chiamate.push({ method: req.method(), body: req.postDataJSON() });
    if (req.method() === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    if (req.method() === "DELETE") return r.fulfill({ status: 204, body: "" });
    const row = { codice: "consegnaluca1234567890", nome: "Luca", messaggio: "Fatto!", updated_at: "2026-12-09T10:00:00Z" };
    return r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify(row) });
  });
  const card = page.getByRole("region", { name: "Esercizio: Bassline in levare" });
  await card.getByRole("button", { name: "Manda all'insegnante" }).click();
  const dialog = page.getByRole("dialog", { name: "Manda all'insegnante" });
  await expect(dialog).toContainText("Non vede la tua email");
  const manda = dialog.getByRole("button", { name: "Manda", exact: true });
  await expect(manda).toBeDisabled(); // prima il nome
  await dialog.getByLabel("Il tuo nome").fill("Luca");
  await dialog.getByLabel(/Messaggio/).fill("Fatto!");
  await manda.click();
  await expect(dialog).toContainText("Mandata!");
  const insert = chiamate.find((c) => c.method === "POST")!.body!;
  expect(insert).toMatchObject({ esercizio_id: "00000000-0000-0000-0000-0000000000e1", project_id: "prova", nome: "Luca", messaggio: "Fatto!" });
  expect((insert.data as { esercizio?: { titolo: string } }).esercizio?.titolo).toBe("Bassline in levare"); // la fotografia del progetto
  await expect(card.getByRole("button", { name: "✓ Mandata" })).toBeVisible();
  // aggiorna: una PATCH sulla stessa consegna
  await dialog.getByRole("button", { name: "Aggiorna" }).click();
  await expect(dialog).toContainText("Aggiornata.");
  expect(chiamate.some((c) => c.method === "PATCH" && c.body?.nome === "Luca")).toBe(true);
  // ritira: la consegna se ne va e il pulsante torna com'era
  await dialog.getByRole("button", { name: "Ritira" }).click();
  await expect(dialog).toContainText("Ritirata");
  expect(chiamate.some((c) => c.method === "DELETE")).toBe(true);
  await page.keyboard.press("Escape");
  await expect(card.getByRole("button", { name: "Manda all'insegnante" })).toBeVisible();
  expect(err).toEqual([]);
});

test("insegnante: la pagina delle consegne fa ascoltare quella scelta, con il messaggio e l'elenco", async ({ page }) => {
  const err = errori(page);
  await apri(page, "consegne");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Luca");
  await expect(page.getByText("Consegna · Bassline in levare")).toBeVisible();
  await expect(page.getByText("La bassline è nel pattern A.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "2 consegne" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ascolta" })).toHaveAttribute("href", "/studio/esercizi/codicediprova12345678?c=consegnasara1234567890");
  await page.locator(".ds-listen-play").click();
  await expect(page.locator(".ds-listen-time")).not.toHaveText(/^0:00/, { timeout: 5000 });
  expect(err).toEqual([]);
});

test("studente: la risposta dell'insegnante compare nella scheda e il coach la riceve", async ({ page }) => {
  const err = errori(page);
  await apri(page, "studente", () => page.route("**/rest/v1/consegne*", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        codice: "consegnaluca1234567890",
        nome: "Luca",
        messaggio: "",
        updated_at: "2026-12-09T10:00:00Z",
        risposta: "Bel groove. La bassline copre il kick: spostala in levare.",
        risposta_at: "2026-12-09T12:00:00Z",
      }),
    }),
  ));
  const card = page.getByRole("region", { name: "Esercizio: Bassline in levare" });
  const risposta = card.getByRole("note", { name: "La risposta dell'insegnante" });
  await expect(risposta).toContainText("spostala in levare");
  await expect(risposta).not.toContainText("versione di prima");
  await expect(card.getByRole("button", { name: "✓ Mandata" })).toBeVisible();
  await card.getByRole("button", { name: "Chiedi al coach" }).click();
  await expect(page.locator(".ds-chat-msg").filter({ hasText: "L'insegnante mi ha risposto" })).toBeVisible();
  expect(err).toEqual([]);
});

test("insegnante: scrive la risposta alla consegna e la manda", async ({ page }) => {
  const err = errori(page);
  let chiamata: Record<string, unknown> | null = null;
  await apri(page, "consegne");
  await page.route("**/rest/v1/rpc/consegna_rispondi", (r) => {
    chiamata = r.request().postDataJSON();
    return r.fulfill({ status: 200, contentType: "application/json", body: "true" });
  });
  const manda = page.getByRole("button", { name: "Manda la risposta" });
  await expect(manda).toBeDisabled(); // vuota
  await page.getByRole("textbox", { name: "La tua risposta" }).fill("Bel groove, alza il basso.");
  await manda.click();
  await expect(page.getByText("Mandata: Luca la legge nel suo studio.")).toBeVisible();
  expect(chiamata).toEqual({ p_codice: "consegnaluca1234567890", p_risposta: "Bel groove, alza il basso." });
  await expect(page.locator(".ds-list li", { hasText: "Luca" })).toContainText("hai risposto");
  expect(err).toEqual([]);
});
