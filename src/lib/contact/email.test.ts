import { describe, expect, it } from "vitest";

import { buildContactEmail, escapeHtml, toHeaderValue } from "./email";
import type { ContactInput } from "./schema";

const data: ContactInput = {
  name: "Ayşe Yılmaz",
  email: "ayse@example.com",
  subject: "proje-teklifi",
  message: "Merhaba,\nbir proje için görüşelim.",
};

describe("escapeHtml", () => {
  it("escapes every HTML-significant character", () => {
    expect(escapeHtml(`<script>alert("x") & 'y'</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;",
    );
  });
});

describe("toHeaderValue", () => {
  it("turns line breaks and control characters into single spaces", () => {
    expect(toHeaderValue("Ayşe\r\nBcc: x@example.com")).toBe("Ayşe Bcc: x@example.com");
    expect(toHeaderValue("a\u0000\u0007b")).toBe("a b");
  });
});

describe("buildContactEmail", () => {
  it("builds subject, reply-to and a readable text body", () => {
    const email = buildContactEmail(data);

    expect(email.subject).toBe("[İletişim] Proje Teklifi — Ayşe Yılmaz");
    expect(email.replyTo).toBe("ayse@example.com");
    expect(email.text).toContain("Ad Soyad: Ayşe Yılmaz");
    expect(email.text).toContain("E-posta: ayse@example.com");
    expect(email.text).toContain("Konu: Proje Teklifi");
    expect(email.text).toContain("Merhaba,\nbir proje için görüşelim.");
  });

  it("escapes visitor input in the HTML part and keeps line breaks", () => {
    const email = buildContactEmail({
      ...data,
      name: "<img src=x onerror=alert(1)>",
      message: '<script>alert("hi")</script>\nikinci satır',
    });

    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain(
      "&lt;script&gt;alert(&quot;hi&quot;)&lt;/script&gt;<br>ikinci satır",
    );
  });

  it("cannot inject headers through the subject line", () => {
    const email = buildContactEmail({ ...data, name: "Ayşe\r\nBcc: kurban@example.com" });

    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it("caps the subject line length", () => {
    const email = buildContactEmail({ ...data, name: "A".repeat(500) });

    expect(email.subject.length).toBeLessThanOrEqual(150);
  });
});
