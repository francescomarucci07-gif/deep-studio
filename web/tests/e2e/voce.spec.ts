// La voce del coach nel tour: le frasi fisse arrivano dalla cache (/api/voce?f=…) e la tappa dopo si prepara prima.
// (Che suoni una frase alla volta lo controllano le prove veloci, tests/unit/voice.test.ts.)
import { expect, test } from "@playwright/test";
import { apri, errori } from "./aiuto";

// un attimo di silenzio in WAV: la "voce" finta delle prove
const SILENZIO = Buffer.from(
  "UklGRmQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "base64",
);

test("tour con la voce: frasi dalla cache, tappa dopo preparata, niente richieste di voce nuova", async ({ page }) => {
  const err = errori(page);
  await apri(page, "tour");
  const fisse: string[] = [];
  let nuove = 0;
  await page.route("**/api/voce**", (r) => {
    if (r.request().method() === "POST") {
      nuove++;
      return r.fulfill({ status: 503, body: "" });
    }
    fisse.push(new URL(r.request().url()).searchParams.get("f")!);
    return r.fulfill({ status: 200, contentType: "audio/wav", body: SILENZIO });
  });
  const card = page.locator(".ds-tour-card");
  await card.locator(".ds-tour-next").click(); // Iniziamo → tappa 2: la sua voce, e si prepara la 3
  await expect.poll(() => new Set(fisse).size).toBeGreaterThanOrEqual(2);
  // avanti veloce: ogni tappa chiede la sua frase, nessuna voce "nuova" al server
  await card.locator(".ds-tour-next").click();
  await card.locator(".ds-tour-next").click();
  await expect.poll(() => new Set(fisse).size).toBeGreaterThanOrEqual(4);
  expect(nuove).toBe(0);
  expect(err).toEqual([]);
});
