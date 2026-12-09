// Le azioni sui progetti (pagina Il tuo studio): Rinomina, Duplica, Elimina con conferma.
import { expect, test } from "@playwright/test";
import { apri, errori } from "./aiuto";

test("rinomina, duplica ed elimina mandano al database le richieste giuste", async ({ page }) => {
  const err = errori(page);
  const req: { method: string; url: string; body: unknown }[] = [];
  await apri(page, "progetti");
  await page.route("**/rest/v1/projects*", (r) => {
    const q = r.request();
    req.push({ method: q.method(), url: q.url(), body: q.postDataJSON() });
    if (q.method() === "GET")
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ title: "Groove di prova", bpm: 124, data: { version: 2, bpm: 124 } }) });
    return r.fulfill({ status: 204, body: "" });
  });

  await page.getByRole("button", { name: "Rinomina" }).click();
  await page.getByLabel("Nuovo nome").fill("Groove nuovo");
  await page.getByRole("button", { name: "Salva" }).click();
  await expect(page.getByRole("button", { name: "Rinomina" })).toBeVisible();
  expect(req.find((x) => x.method === "PATCH")).toMatchObject({ body: { title: "Groove nuovo" } });
  expect(req.find((x) => x.method === "PATCH")?.url).toContain("id=eq.00000000-0000-0000-0000-000000000002");

  await page.getByRole("button", { name: "Duplica" }).click();
  await expect.poll(() => req.find((x) => x.method === "POST")?.body).toMatchObject({ title: "Groove di prova (copia)", bpm: 124, data: { version: 2 } });

  // Elimina: con "Annulla" nella conferma non parte niente, con "OK" sì
  page.once("dialog", (d) => d.dismiss());
  await page.getByRole("button", { name: "Elimina" }).click();
  expect(req.some((x) => x.method === "DELETE")).toBe(false);
  page.once("dialog", (d) => {
    expect(d.message()).toContain('Eliminare "Groove di prova"?');
    void d.accept();
  });
  await page.getByRole("button", { name: "Elimina" }).click();
  await expect.poll(() => req.some((x) => x.method === "DELETE")).toBe(true);
  expect(err).toEqual([]);
});

test("elimina: prima toglie le copie dei file di link, esercizio e consegne, poi il progetto", async ({ page }) => {
  const err = errori(page);
  const ordine: string[] = [];
  const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await apri(page, "progetti", async () => {
    await page.route("**/rest/v1/ascolti*", (r) => r.fulfill(json([{ codice: "linkdiprova1234567890ab" }])));
    await page.route("**/rest/v1/esercizi*", (r) => r.fulfill(json([{ id: "e1", codice: "esercizio1234567890abcd" }])));
    await page.route("**/rest/v1/rpc/consegne_esercizio*", (r) => r.fulfill(json([{ codice: "consegnaluca1234567890" }])));
    await page.route("**/rest/v1/consegne*", (r) => r.fulfill(json([])));
    // l'elenco di una cartella e la cancellazione dei suoi file
    await page.route("**/storage/v1/object/list/samples-pubblici", (r) => {
      const cartella = (r.request().postDataJSON() as { prefix: string }).prefix;
      return r.fulfill(json([{ name: "clip-1.mp3", id: cartella }]));
    });
    await page.route("**/storage/v1/object/samples-pubblici", (r) => {
      const nomi = (r.request().postDataJSON() as { prefixes: string[] }).prefixes;
      ordine.push(`via ${nomi.find((n) => n.endsWith("/clip-1.mp3"))!.split("/")[0]}`);
      return r.fulfill(json([]));
    });
    await page.route("**/rest/v1/projects*", (r) => {
      if (r.request().method() === "DELETE") ordine.push("progetto");
      return r.fulfill({ status: 204, body: "" });
    });
  });
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Elimina" }).click();
  await expect.poll(() => ordine.length).toBe(4);
  expect(ordine).toEqual(["via consegnaluca1234567890", "via esercizio1234567890abcd", "via linkdiprova1234567890ab", "progetto"]);
  expect(err).toEqual([]);
});
