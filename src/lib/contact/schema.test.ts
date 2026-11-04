import { describe, expect, it } from "vitest";

import {
  CONTACT_ERRORS,
  CONTACT_LIMITS,
  CONTACT_SUBJECT_IDS,
  CONTACT_SUBJECTS,
} from "@/config/contact";

import { contactSchema, toFieldErrors, validateField } from "./schema";

const valid = {
  name: "Ayşe Yılmaz",
  email: "ayse@example.com",
  subject: "genel",
  message: "Merhaba, projeniz hakkında konuşmak isterim.",
};

function errorsOf(input: unknown) {
  const result = contactSchema.safeParse(input);
  if (result.success) throw new Error("expected the input to be rejected");
  return toFieldErrors(result.error);
}

describe("contactSchema", () => {
  it("accepts valid input", () => {
    expect(contactSchema.parse(valid)).toEqual(valid);
  });

  it("trims name, e-mail and message", () => {
    const result = contactSchema.parse({
      ...valid,
      name: "  Ayşe  ",
      email: "  ayse@example.com ",
      message: "   Merhaba, nasılsınız?   ",
    });

    expect(result.name).toBe("Ayşe");
    expect(result.email).toBe("ayse@example.com");
    expect(result.message).toBe("Merhaba, nasılsınız?");
  });

  it("accepts every subject of the select", () => {
    for (const subject of ["genel", "is-birligi", "proje-teklifi", "diger"]) {
      expect(contactSchema.safeParse({ ...valid, subject }).success).toBe(true);
    }
  });

  it("allows line breaks in the message", () => {
    expect(
      contactSchema.safeParse({ ...valid, message: "Birinci satır\r\nİkinci satır" }).success,
    ).toBe(true);
  });

  it("reports an empty form field by field", () => {
    expect(errorsOf({ name: "", email: "", subject: "", message: "" })).toEqual({
      name: CONTACT_ERRORS.nameRequired,
      email: CONTACT_ERRORS.emailRequired,
      subject: CONTACT_ERRORS.subjectRequired,
      message: CONTACT_ERRORS.messageRequired,
    });
  });

  it("reports missing keys and wrong types", () => {
    expect(errorsOf({})).toMatchObject({ name: expect.any(String), email: expect.any(String) });
    expect(errorsOf({ ...valid, name: 42 }).name).toBe(CONTACT_ERRORS.nameRequired);
  });

  it("rejects too short and too long values", () => {
    expect(errorsOf({ ...valid, name: "A" }).name).toBe(CONTACT_ERRORS.nameShort);
    expect(errorsOf({ ...valid, name: "A".repeat(CONTACT_LIMITS.nameMax + 1) }).name).toBe(
      CONTACT_ERRORS.nameLong,
    );
    expect(errorsOf({ ...valid, message: "kısa" }).message).toBe(CONTACT_ERRORS.messageShort);
    expect(errorsOf({ ...valid, message: "a".repeat(CONTACT_LIMITS.messageMax + 1) }).message).toBe(
      CONTACT_ERRORS.messageLong,
    );
  });

  it("accepts the length limits exactly", () => {
    expect(
      contactSchema.safeParse({
        ...valid,
        name: "A".repeat(CONTACT_LIMITS.nameMax),
        message: "a".repeat(CONTACT_LIMITS.messageMax),
      }).success,
    ).toBe(true);
  });

  it.each(["ayse", "ayse@", "@example.com", "ayse@example", "ayse example@mail.com", "a@b..com"])(
    "rejects the e-mail %j",
    (email) => {
      expect(errorsOf({ ...valid, email }).email).toBe(CONTACT_ERRORS.emailInvalid);
    },
  );

  it("rejects an unknown subject", () => {
    expect(errorsOf({ ...valid, subject: "reklam" }).subject).toBe(CONTACT_ERRORS.subjectRequired);
  });

  describe("header injection", () => {
    it.each(["Ayşe\r\nBcc: kurban@example.com", "Ayşe\nSubject: x", "Ayşe\tYılmaz", "Ayşe\u0000"])(
      "rejects control characters in the name: %j",
      (name) => {
        expect(errorsOf({ ...valid, name }).name).toBe(CONTACT_ERRORS.nameChars);
      },
    );

    it("rejects a line break in the e-mail", () => {
      expect(errorsOf({ ...valid, email: "ayse@example.com\r\nBcc: x@example.com" }).email).toBe(
        CONTACT_ERRORS.emailChars,
      );
    });

    it("rejects other control characters in the message", () => {
      expect(errorsOf({ ...valid, message: "Merhaba\u0000dünya, nasılsınız?" }).message).toBe(
        CONTACT_ERRORS.messageChars,
      );
    });
  });

  it("does not echo the visitor's input in error messages", () => {
    const secret = "gizli-deger@";
    const messages = Object.values(errorsOf({ ...valid, email: secret }));

    expect(messages.join(" ")).not.toContain(secret);
  });
});

describe("subjects", () => {
  it("keeps the select list and the schema's allowed ids in sync", () => {
    expect(CONTACT_SUBJECTS.map((subject) => subject.id)).toEqual([...CONTACT_SUBJECT_IDS]);
  });
});

describe("validateField", () => {
  const values = { name: "", email: "x", subject: "", message: "" };

  it("validates one field on its own", () => {
    expect(validateField("name", values)).toBe(CONTACT_ERRORS.nameRequired);
    expect(validateField("email", values)).toBe(CONTACT_ERRORS.emailInvalid);
    expect(validateField("email", { ...values, email: "a@b.co" })).toBeUndefined();
    expect(validateField("subject", { ...values, subject: "diger" })).toBeUndefined();
  });
});
