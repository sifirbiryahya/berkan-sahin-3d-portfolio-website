import { z } from "@/lib/zod";

const text = z.string().trim().min(1);

/**
 * A content section that may still hold sample text. `placeholder: true` makes the page show a
 * visible "Yer tutucu" badge until real content replaces it.
 */
function section<Item extends z.ZodType>(item: Item) {
  return z.object({
    placeholder: z.boolean(),
    items: z.array(item).min(1),
  });
}

export const aboutSchema = z.object({
  heading: text,
  greeting: text,
  intro: text,
  facts: z
    .array(
      z.object({
        id: text,
        icon: z.enum(["location", "interests", "outdoors", "growth"]),
        label: text,
      }),
    )
    .min(1),
  photo: z.object({ alt: text, caption: text.optional() }),
  more: z.object({
    placeholder: z.boolean(),
    buttonLabel: text,
    paragraphs: z.array(text).min(1),
  }),
});

export const educationItemSchema = z.object({
  id: text,
  degree: text,
  institution: text,
  /** Left out when the dates are not known: nothing is shown instead of a guess. */
  period: text.optional(),
});

export const experienceItemSchema = z.object({
  id: text,
  role: text,
  company: text,
  period: text,
  /** What the work consisted of, one short line each. */
  highlights: z.array(text).optional(),
});

export const skillItemSchema = z.object({
  id: text,
  name: text,
  /** A short qualifier shown after the name ("B2", "OOP, Collections Framework"). */
  detail: text.optional(),
});

/** Skills are grouped by kind; the first skill of a group stands for it on the room's screen. */
export const skillGroupSchema = z.object({
  id: text,
  name: text,
  items: z.array(skillItemSchema).min(1),
});

export const hobbyItemSchema = z.object({ id: text, label: text });

/** A picture of the site's own under /images/ (drawn on a canvas, so it must be same-origin). */
const LOCAL_IMAGE_PATTERN = /^\/images\/[a-z0-9/_-]+\.(?:jpe?g|png|webp)$/;

/** International form with the digits in groups: "+90 541 821 3640". */
const PHONE_PATTERN = /^\+\d{1,3}(?: \d{2,4}){2,4}$/;

export const profileSchema = z.object({
  name: text,
  title: text,
  location: text,
  /** The career goal: one short paragraph. */
  goal: text,
  /** Published on purpose (the owner's own data): on the CV page and the CV room's projection. */
  contact: z.object({
    email: z.email(),
    phone: z.string().regex(PHONE_PATTERN),
  }),
  /**
   * The owner's photo: on the CV room's projection, beside the name (a picture on a canvas the
   * screen reader skips; the CV's text is on the page view).
   */
  photo: z.object({ src: z.string().regex(LOCAL_IMAGE_PATTERN) }).optional(),
});

export const cvSchema = z.object({
  heading: text,
  subtitle: text,
  profile: profileSchema,
  education: section(educationItemSchema),
  experience: section(experienceItemSchema),
  skills: section(skillGroupSchema),
  hobbies: section(hobbyItemSchema),
});

const fieldTexts = z.object({ label: text, placeholder: text });

/** Everything the visitor reads on /iletisim except validation messages (config/contact.ts). */
export const contactPageSchema = z.object({
  heading: text,
  intro: text,
  fields: z.object({
    name: fieldTexts,
    email: fieldTexts,
    subject: fieldTexts,
    message: fieldTexts,
  }),
  honeypotLabel: text,
  submit: text,
  submitting: text,
  /** Short privacy note under the form (KVKK): what the data is used for. */
  privacyNote: text,
  /** Text of the link after the note that opens the privacy page (/gizlilik). */
  privacyLinkLabel: text,
  invalidSummary: text,
  success: z.object({ title: text, body: text, again: text }),
  errors: z.object({ generic: text, rateLimited: text }),
  quote: z.object({ text, author: text }),
});

/** The privacy page (/gizlilik): short sections of plain text, no markup. */
export const privacySchema = z.object({
  /** True while the text is sample text (shows the "Yer tutucu" badge); the real text is not. */
  placeholder: z.boolean(),
  heading: text,
  intro: text,
  /** Section ids are DOM ids and React keys, so they must be unique. */
  sections: z
    .array(z.object({ id: text, heading: text, paragraphs: z.array(text).min(1) }))
    .min(1)
    .refine(
      (sections) => new Set(sections.map((section) => section.id)).size === sections.length,
      "Bölüm kimlikleri benzersiz olmalı.",
    ),
  /** The closing line that points requests to the contact page, with the link's own text. */
  requests: z.object({ text, linkLabel: text }),
  updatedLabel: text,
  /** The day the text was last changed, `YYYY-MM-DD`. */
  updatedAt: z.iso.date(),
});

export type About = z.infer<typeof aboutSchema>;
export type ContactPage = z.infer<typeof contactPageSchema>;
export type Privacy = z.infer<typeof privacySchema>;
export type AboutFact = About["facts"][number];
export type Cv = z.infer<typeof cvSchema>;
export type EducationItem = z.infer<typeof educationItemSchema>;
export type ExperienceItem = z.infer<typeof experienceItemSchema>;
export type SkillItem = z.infer<typeof skillItemSchema>;
export type SkillGroup = z.infer<typeof skillGroupSchema>;
export type HobbyItem = z.infer<typeof hobbyItemSchema>;
export type Profile = z.infer<typeof profileSchema>;
