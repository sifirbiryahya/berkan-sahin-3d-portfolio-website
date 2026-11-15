import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const DESKTOP = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;
const API = "/api/contact";
/** The API is limited per client address; every test uses its own so none can block another. */
function uniqueClient(): string {
  return `e2e-${randomUUID()}`;
}

const valid = {
  name: "Ayşe Yılmaz",
  email: "ayse@example.com",
  subject: "genel",
  message: "Merhaba, bir proje hakkında konuşmak isterim.",
};

async function useOwnClientAddress(page: Page) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": uniqueClient() });
}

async function fillForm(page: Page) {
  await page.getByLabel("Ad Soyad").fill(valid.name);
  await page.getByLabel("E-posta").fill(valid.email);
  await page.getByLabel("Konu").selectOption(valid.subject);
  await page.getByLabel("Mesajınız").fill(valid.message);
}

async function hasHorizontalScroll(page: Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
}

test.describe("/iletisim form", () => {
  test.beforeEach(async ({ page }) => {
    await useOwnClientAddress(page);
    await page.goto("/iletisim");
  });

  test("shows the parchment form, the quote card and the privacy note", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1, name: "İletişim" })).toBeVisible();
    for (const label of ["Ad Soyad", "E-posta", "Konu", "Mesajınız"]) {
      await expect(page.getByLabel(label)).toBeVisible();
      await expect(page.getByLabel(label)).toHaveAttribute("required", "");
    }
    await expect(page.getByRole("button", { name: "Gönder" })).toBeVisible();
    await expect(
      page.getByText("Güzel bir sohbet, her zaman yeni bir kapıyı aralar."),
    ).toBeVisible();
    await expect(page.getByText(/yalnızca size yanıt vermek için kullanılır/)).toBeVisible();
    await expect(page.getByLabel("Konu").locator("option")).toHaveText([
      "Konu seçin",
      "Genel",
      "İş Birliği",
      "Proje Teklifi",
      "Diğer",
    ]);
  });

  test("the privacy note links to the privacy page, which links back to the contact page", async ({
    page,
  }) => {
    await page.getByRole("link", { name: "Gizlilik bilgilendirmesi" }).click();

    await expect(page).toHaveURL(new RegExp("/gizlilik$"));
    await expect(page.getByRole("heading", { level: 1, name: "Gizlilik" })).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "İletişim" }).click();
    await expect(page).toHaveURL(new RegExp("/iletisim$"));
  });

  test("does not scroll horizontally on desktop or phone", async ({ page }) => {
    for (const viewport of [DESKTOP, PHONE]) {
      await page.setViewportSize(viewport);
      await page.goto("/iletisim");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await hasHorizontalScroll(page)).toBe(false);
    }
  });

  test("the fixed bottom tab bar never covers a focused control (WCAG 2.4.11)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await page.goto("/iletisim");
    const barTop = (await page.getByRole("navigation", { name: "Sayfalar" }).boundingBox())?.y ?? 0;

    for (const control of [
      page.getByLabel("Mesajınız"),
      page.getByRole("button", { name: "Gönder" }),
    ]) {
      await control.focus();
      const box = await control.boundingBox();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(barTop);
    }
  });

  test("an empty submit is blocked: errors, focus on the first field and no request", async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith(API)) requests.push(request.method());
    });

    await page.getByRole("button", { name: "Gönder" }).click();

    await expect(page.getByText("Ad soyad gerekli.")).toBeVisible();
    await expect(page.getByText("E-posta adresi gerekli.")).toBeVisible();
    await expect(page.getByText("Lütfen bir konu seçin.")).toBeVisible();
    await expect(page.getByText("Mesaj gerekli.")).toBeVisible();
    await expect(page.getByLabel("Ad Soyad")).toBeFocused();
    await expect(page.getByLabel("Ad Soyad")).toHaveAttribute("aria-invalid", "true");
    expect(requests).toEqual([]);
  });

  test("a wrong e-mail is reported when the field is left and cleared when fixed", async ({
    page,
  }) => {
    await page.getByLabel("E-posta").fill("ayse@");
    await page.getByLabel("Mesajınız").focus();
    await expect(page.getByText("Geçerli bir e-posta adresi girin.")).toBeVisible();

    await page.getByLabel("E-posta").fill("ayse@example.com");
    await expect(page.getByText("Geçerli bir e-posta adresi girin.")).toHaveCount(0);
  });

  test("a valid message is sent and the success message takes focus", async ({ page }) => {
    await fillForm(page);

    const [request] = await Promise.all([
      page.waitForRequest((candidate) => candidate.url().endsWith(API)),
      page.getByRole("button", { name: "Gönder" }).click(),
    ]);

    expect(request.method()).toBe("POST");
    expect(request.postDataJSON()).toMatchObject(valid);
    const heading = page.getByRole("heading", { name: "Mesajınız gönderildi" });
    await expect(heading).toBeVisible();
    await expect(heading).toBeFocused();

    await page.getByRole("button", { name: "Yeni mesaj yaz" }).click();
    await expect(page.getByLabel("Ad Soyad")).toHaveValue("");
  });

  test("a server error shows a generic message and keeps the input", async ({ page }) => {
    await page.route(`**${API}`, (route) =>
      route.fulfill({ status: 502, json: { ok: false, code: "server" } }),
    );
    await fillForm(page);

    await page.getByRole("button", { name: "Gönder" }).click();

    // Next adds its own route-announcer alert outside <main>.
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Mesajınız gönderilemedi",
    );
    await expect(page.getByLabel("Ad Soyad")).toHaveValue(valid.name);
    await expect(page.getByRole("button", { name: "Gönder" })).toBeEnabled();
  });

  test("a double click sends one request", async ({ page }) => {
    let requests = 0;
    await page.route(`**${API}`, async (route) => {
      requests += 1;
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.fulfill({ status: 200, json: { ok: true } });
    });
    await fillForm(page);

    const button = page.getByRole("button", { name: "Gönder" });
    await button.dblclick();

    await expect(page.getByRole("heading", { name: "Mesajınız gönderildi" })).toBeVisible();
    expect(requests).toBe(1);
  });

  test("works by keyboard alone, skipping the hidden bot-trap field", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.getByLabel("Ad Soyad").focus();

    await page.keyboard.type(valid.name);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("E-posta")).toBeFocused();
    await page.keyboard.type(valid.email);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Konu")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Mesajınız")).toBeFocused();
    await page.keyboard.type(valid.message);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Gönder" })).toBeFocused();

    await page.keyboard.press("Enter");

    await expect(page.getByRole("heading", { name: "Mesajınız gönderildi" })).toBeVisible();
  });

  test("has no axe violations with the error messages shown", async ({ page }) => {
    await page.getByRole("button", { name: "Gönder" }).click();
    await expect(page.getByText("Ad soyad gerekli.")).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();

    expect(results.violations).toEqual([]);
  });
});

test.describe("POST /api/contact", () => {
  function post(
    request: APIRequestContext,
    baseURL: string | undefined,
    data: unknown,
    headers: Record<string, string> = {},
  ) {
    return request.post(API, {
      data,
      headers: { origin: baseURL ?? "", "x-forwarded-for": uniqueClient(), ...headers },
    });
  }

  test("delivers (DEV console mode) and never caches", async ({ request, baseURL }) => {
    const response = await post(request, baseURL, valid);

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers()["cache-control"]).toBe("no-store");
  });

  test("answers 422 with field errors for invalid input", async ({ request, baseURL }) => {
    const response = await post(request, baseURL, { ...valid, email: "yanlis", message: "kısa" });

    expect(response.status()).toBe(422);
    const body = await response.json();
    expect(body.code).toBe("validation");
    expect(Object.keys(body.fieldErrors).sort()).toEqual(["email", "message"]);
  });

  test("pretends success to bots that fill the hidden field", async ({ request, baseURL }) => {
    const response = await post(request, baseURL, { ...valid, ref_code: "https://spam.example" });

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  test("refuses a foreign origin and a non-JSON body", async ({ request, baseURL }) => {
    const foreign = await post(request, baseURL, valid, { origin: "https://evil.example" });
    expect(foreign.status()).toBe(403);

    const form = await request.post(API, {
      form: valid,
      headers: { origin: baseURL ?? "", "x-forwarded-for": uniqueClient() },
    });
    expect(form.status()).toBe(415);
  });

  test("allows only POST", async ({ request }) => {
    const response = await request.get(API);

    expect(response.status()).toBe(405);
  });

  test("limits one client address to five requests, then answers 429 with Retry-After", async ({
    request,
    baseURL,
  }) => {
    const client = { "x-forwarded-for": uniqueClient() };

    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await post(request, baseURL, valid, client)).status()).toBe(200);
    }
    const blocked = await post(request, baseURL, valid, client);

    expect(blocked.status()).toBe(429);
    expect(Number(blocked.headers()["retry-after"])).toBeGreaterThan(0);
    expect(await blocked.json()).toEqual({ ok: false, code: "rate_limited" });
  });
});
