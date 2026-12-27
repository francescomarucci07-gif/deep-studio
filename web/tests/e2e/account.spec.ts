// "Cancella il mio account" (CancellaAccount.tsx, lib/account.ts): il pulsante si sblocca solo scrivendo CANCELLA; prima
// se ne vanno i file (copie dei link, sample, mix caricati, anche nelle sottocartelle), per ultimo l'account con
// cancella_account(); poi la home lo dice. Se il database rifiuta, resta tutto lì con il messaggio d'errore.
import { expect, test, type Page } from "@playwright/test";
import { apri, errori } from "./aiuto";

const UID = "00000000-0000-0000-0000-0000000000aa";
const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

async function finti(page: Page, ordine: string[], rpcOk = true) {
  await page.route("**/rest/v1/projects*", (r) => r.fulfill(json([{ id: "p1" }])));
  await page.route("**/rest/v1/ascolti*", (r) => r.fulfill(json([{ codice: "linkdiprova1234567890ab" }])));
  await page.route("**/rest/v1/esercizi*", (r) => r.fulfill(json([])));
  await page.route("**/rest/v1/consegne*", (r) => r.fulfill(json([])));
  await page.route("**/storage/v1/object/list/*", (r) => {
    const bucket = r.request().url().split("/").pop()!;
    const prefix = (r.request().postDataJSON() as { prefix: string }).prefix;
    if (bucket === "samples-pubblici") return r.fulfill(json([{ name: "smp1.mp3", id: "x" }]));
    if (bucket === "samples") return r.fulfill(json([{ name: "a.mp3", id: "1" }, { name: "b.mp3", id: "2" }]));
    // audio: <utente>/<traccia>/<file>
    if (prefix === UID) return r.fulfill(json([{ name: "traccia1", id: null }]));
    return r.fulfill(json([{ name: "mix.wav", id: "3" }]));
  });
  await page.route(/\/storage\/v1\/object\/(samples-pubblici|samples|audio)$/, (r) => {
    const bucket = r.request().url().split("/").pop()!;
    ordine.push(`${bucket}: ${(r.request().postDataJSON() as { prefixes: string[] }).prefixes.join(", ")}`);
    return r.fulfill(json([]));
  });
  await page.route("**/rest/v1/rpc/cancella_account*", (r) => {
    ordine.push("account");
    return rpcOk ? r.fulfill({ status: 204, body: "" }) : r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "rifiutato" }) });
  });
}

test("cancella l'account: prima i file, poi l'account, poi la home lo dice", async ({ page }) => {
  const err = errori(page);
  const ordine: string[] = [];
  await apri(page, "account", () => finti(page, ordine));
  await page.getByRole("button", { name: "Cancella il mio account…" }).click();
  const via = page.getByRole("button", { name: "Cancella tutto" });
  await expect(via).toBeDisabled();
  await page.getByLabel("Per confermare scrivi CANCELLA").fill("cancell");
  await expect(via).toBeDisabled();
  await page.getByLabel("Per confermare scrivi CANCELLA").fill("cancella");
  await via.click();
  await expect(page).toHaveURL(/\/\?account=cancellato$/);
  await expect(page.getByRole("status")).toContainText("sono stati cancellati");
  // nella prova non c'è una sessione vera: signOut pulisce solo il browser, senza chiamare il server
  expect(ordine[0]).toMatch(/^samples-pubblici: .*linkdiprova1234567890ab\/smp1\.mp3/);
  expect(ordine.slice(1)).toEqual([`samples: ${UID}/a.mp3, ${UID}/b.mp3`, `audio: ${UID}/traccia1/mix.wav`, "account"]);
  expect(err).toEqual([]);
});

test("se il database rifiuta, l'account resta e si legge l'errore; Annulla chiude", async ({ page }) => {
  const ordine: string[] = [];
  await apri(page, "account", () => finti(page, ordine, false));
  await page.getByRole("button", { name: "Cancella il mio account…" }).click();
  await page.getByLabel("Per confermare scrivi CANCELLA").fill("CANCELLA");
  await page.getByRole("button", { name: "Cancella tutto" }).click();
  await expect(page.locator(".ds-message[data-tone=error]")).toContainText("Non riesco a cancellare l'account");
  expect(page.url()).toContain("p=account");
  await page.getByRole("button", { name: "Annulla" }).click();
  await expect(page.getByRole("button", { name: "Cancella il mio account…" })).toBeVisible();
});
