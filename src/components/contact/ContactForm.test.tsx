import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CONTACT_API_PATH, CONTACT_ERRORS } from "@/config/contact";
import { contactPage } from "@/content/contact";

import { ContactForm } from "./ContactForm";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const nameField = () => screen.getByLabelText(/Ad Soyad/);
const emailField = () => screen.getByLabelText(/E-posta/);
const subjectField = () => screen.getByLabelText(/Konu/);
const messageField = () => screen.getByLabelText(/Mesajınız/);
const submitButton = () => screen.getByRole("button", { name: /Gönder/ });

type User = ReturnType<typeof userEvent.setup>;

/** Pasted, not typed: one event per field instead of one per letter, which is slow on a busy machine. */
async function fillField(user: User, field: HTMLElement, value: string) {
  await user.click(field);
  await user.paste(value);
}

async function fillValidForm(user: User) {
  await fillField(user, nameField(), "Ayşe Yılmaz");
  await fillField(user, emailField(), "ayse@example.com");
  await user.selectOptions(subjectField(), "proje-teklifi");
  await fillField(user, messageField(), "Merhaba, bir proje için görüşelim.");
}

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve(Response.json(body, { status }));
}

describe("ContactForm", () => {
  it("renders labelled, required fields and the privacy note", () => {
    render(<ContactForm />);

    for (const field of [nameField(), emailField(), subjectField(), messageField()]) {
      expect(field).toBeRequired();
    }
    expect(emailField()).toHaveAttribute("type", "email");
    expect(nameField()).toHaveAttribute("autocomplete", "name");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Konu seçin",
      "Genel",
      "İş Birliği",
      "Proje Teklifi",
      "Diğer",
    ]);
    expect(screen.getByText(contactPage.privacyNote)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: contactPage.privacyLinkLabel })).toHaveAttribute(
      "href",
      "/gizlilik",
    );
  });

  describe("validation", () => {
    it("blocks an empty submit: shows every error, sends nothing and focuses the first field", async () => {
      const user = userEvent.setup();
      render(<ContactForm />);

      await user.click(submitButton());

      expect(fetchMock).not.toHaveBeenCalled();
      expect(screen.getByText(CONTACT_ERRORS.nameRequired)).toBeInTheDocument();
      expect(screen.getByText(CONTACT_ERRORS.emailRequired)).toBeInTheDocument();
      expect(screen.getByText(CONTACT_ERRORS.subjectRequired)).toBeInTheDocument();
      expect(screen.getByText(CONTACT_ERRORS.messageRequired)).toBeInTheDocument();
      expect(screen.getByText(contactPage.invalidSummary)).toBeInTheDocument();
      expect(nameField()).toHaveFocus();
    });

    it("summarises the problems at the top with a link to every invalid field", async () => {
      const user = userEvent.setup();
      render(<ContactForm />);
      await user.type(nameField(), "Ayşe Yılmaz");

      await user.click(submitButton());

      const summary = screen
        .getAllByRole("alert")
        .find((element) => element.textContent?.includes(contactPage.invalidSummary));
      if (!summary) throw new Error("summary not found");
      const links = within(summary).getAllByRole("link");
      expect(links.map((link) => link.textContent)).toEqual(["E-posta", "Konu", "Mesajınız"]);
      expect(links.map((link) => link.getAttribute("href"))).toEqual([
        "#contact-email",
        "#contact-subject",
        "#contact-message",
      ]);
      for (const link of links) {
        const id = link.getAttribute("href")?.slice(1) ?? "";
        expect(document.getElementById(id)).toBeInTheDocument();
      }
    });

    it("links each error to its field (aria-invalid + aria-describedby)", async () => {
      const user = userEvent.setup();
      render(<ContactForm />);

      await user.click(submitButton());

      expect(emailField()).toHaveAttribute("aria-invalid", "true");
      expect(emailField()).toHaveAccessibleDescription(CONTACT_ERRORS.emailRequired);
      expect(messageField()).toHaveAccessibleDescription(CONTACT_ERRORS.messageRequired);
    });

    it("validates a field when it is left, not while the visitor first types", async () => {
      const user = userEvent.setup();
      render(<ContactForm />);

      await user.type(emailField(), "ayse@");
      expect(screen.queryByText(CONTACT_ERRORS.emailInvalid)).not.toBeInTheDocument();

      await user.tab();
      expect(screen.getByText(CONTACT_ERRORS.emailInvalid)).toBeInTheDocument();
    });

    it("clears the error as soon as the value becomes valid", async () => {
      const user = userEvent.setup();
      render(<ContactForm />);
      await user.type(emailField(), "ayse@");
      await user.tab();
      expect(screen.getByText(CONTACT_ERRORS.emailInvalid)).toBeInTheDocument();

      await user.type(emailField(), "example.com");

      expect(screen.queryByText(CONTACT_ERRORS.emailInvalid)).not.toBeInTheDocument();
      expect(emailField()).not.toHaveAttribute("aria-invalid");
    });

    it("rejects a too short message", async () => {
      const user = userEvent.setup();
      render(<ContactForm />);

      await user.type(messageField(), "kısa");
      await user.tab();

      expect(screen.getByText(CONTACT_ERRORS.messageShort)).toBeInTheDocument();
    });
  });

  describe("sending", () => {
    it("posts JSON to the API and shows the success message", async () => {
      const user = userEvent.setup();
      fetchMock.mockImplementation(() => jsonResponse({ ok: true }));
      render(<ContactForm />);
      await fillValidForm(user);

      await user.click(submitButton());

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0] ?? [];
      expect(url).toBe(CONTACT_API_PATH);
      expect(init?.method).toBe("POST");
      expect(init?.headers).toMatchObject({ "Content-Type": "application/json" });
      expect(JSON.parse(String(init?.body))).toEqual({
        name: "Ayşe Yılmaz",
        email: "ayse@example.com",
        subject: "proje-teklifi",
        message: "Merhaba, bir proje için görüşelim.",
        ref_code: "",
      });

      const heading = await screen.findByRole("heading", { name: contactPage.success.title });
      expect(heading).toHaveFocus();
      expect(screen.queryByLabelText(/Ad Soyad/)).not.toBeInTheDocument();
    });

    it("can start over after a success", async () => {
      const user = userEvent.setup();
      fetchMock.mockImplementation(() => jsonResponse({ ok: true }));
      render(<ContactForm />);
      await fillValidForm(user);
      await user.click(submitButton());

      await user.click(await screen.findByRole("button", { name: contactPage.success.again }));

      expect(nameField()).toHaveValue("");
      expect(messageField()).toHaveValue("");
      // The button that was focused is gone: focus must not fall back to the top of the page.
      expect(nameField()).toHaveFocus();
    });

    it("shows a loading state and ignores a second submit while the first is in flight", async () => {
      const user = userEvent.setup();
      let finish: (response: Response) => void = () => undefined;
      fetchMock.mockImplementation(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          }),
      );
      render(<ContactForm />);
      await fillValidForm(user);

      await user.click(submitButton());
      await user.click(submitButton());
      await user.keyboard("{Enter}");

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(submitButton()).toHaveAttribute("aria-busy", "true");
      expect(submitButton()).toHaveAttribute("aria-disabled", "true");
      expect(screen.getByText(contactPage.submitting)).toBeInTheDocument();

      finish(Response.json({ ok: true }));
      await screen.findByRole("heading", { name: contactPage.success.title });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("submits twice in the same tick as one request", async () => {
      const user = userEvent.setup();
      fetchMock.mockImplementation(() => jsonResponse({ ok: true }));
      render(<ContactForm />);
      await fillValidForm(user);
      const form = submitButton().closest("form");
      if (!form) throw new Error("form not found");

      form.requestSubmit();
      form.requestSubmit();

      await screen.findByRole("heading", { name: contactPage.success.title });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("server answers", () => {
    it("shows the server's field errors and keeps what was typed", async () => {
      const user = userEvent.setup();
      fetchMock.mockImplementation(() =>
        jsonResponse(
          { ok: false, code: "validation", fieldErrors: { email: "Sunucu: e-posta geçersiz." } },
          422,
        ),
      );
      render(<ContactForm />);
      await fillValidForm(user);

      await user.click(submitButton());

      expect(await screen.findByText("Sunucu: e-posta geçersiz.")).toBeInTheDocument();
      expect(emailField()).toHaveFocus();
      expect(nameField()).toHaveValue("Ayşe Yılmaz");
      expect(messageField()).toHaveValue("Merhaba, bir proje için görüşelim.");
    });

    it("shows a generic error for a server failure, with no internal detail", async () => {
      const user = userEvent.setup();
      fetchMock.mockImplementation(() => jsonResponse({ ok: false, code: "server" }, 502));
      render(<ContactForm />);
      await fillValidForm(user);

      await user.click(submitButton());

      expect(await screen.findByRole("alert")).toHaveTextContent(contactPage.errors.generic);
      expect(nameField()).toHaveValue("Ayşe Yılmaz");
      expect(submitButton()).not.toHaveAttribute("aria-busy");
    });

    it("explains a rate limit", async () => {
      const user = userEvent.setup();
      fetchMock.mockImplementation(() => jsonResponse({ ok: false, code: "rate_limited" }, 429));
      render(<ContactForm />);
      await fillValidForm(user);

      await user.click(submitButton());

      expect(await screen.findByRole("alert")).toHaveTextContent(contactPage.errors.rateLimited);
    });

    it.each([
      ["a network error", () => Promise.reject(new TypeError("Failed to fetch"))],
      [
        "a reply that is not JSON",
        () => Promise.resolve(new Response("<html>oops</html>", { status: 500 })),
      ],
      ["a JSON reply of the wrong shape", () => jsonResponse({ hello: "world" })],
    ])("treats %s as a generic error and lets the visitor retry", async (_name, answer) => {
      const user = userEvent.setup();
      fetchMock.mockImplementationOnce(answer);
      fetchMock.mockImplementationOnce(() => jsonResponse({ ok: true }));
      render(<ContactForm />);
      await fillValidForm(user);

      await user.click(submitButton());
      expect(await screen.findByRole("alert")).toHaveTextContent(contactPage.errors.generic);

      await user.click(submitButton());
      await waitFor(() =>
        expect(
          screen.getByRole("heading", { name: contactPage.success.title }),
        ).toBeInTheDocument(),
      );
    });
  });

  describe("bot trap", () => {
    it("is hidden from assistive technology and the tab order", () => {
      render(<ContactForm />);

      const trap = document.querySelector<HTMLInputElement>('input[name="ref_code"]');
      expect(trap).not.toBeNull();
      expect(trap).toHaveAttribute("tabindex", "-1");
      expect(trap).toHaveAttribute("autocomplete", "off");
      expect(trap?.closest("[aria-hidden='true']")).not.toBeNull();
      expect(
        screen.queryByRole("textbox", { name: contactPage.honeypotLabel }),
      ).not.toBeInTheDocument();
    });

    it("is sent along so the server can recognise a bot that filled it", async () => {
      const user = userEvent.setup();
      fetchMock.mockImplementation(() => jsonResponse({ ok: true }));
      render(<ContactForm />);
      await fillValidForm(user);
      const trap = document.querySelector<HTMLInputElement>('input[name="ref_code"]');
      if (!trap) throw new Error("trap not found");
      await user.type(trap, "spam");

      await user.click(submitButton());

      await screen.findByRole("heading", { name: contactPage.success.title });
      expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
        ref_code: "spam",
      });
    });
  });
});
