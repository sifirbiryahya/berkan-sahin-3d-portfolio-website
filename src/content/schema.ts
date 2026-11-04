import { z } from "zod";

import { PERCENT_MAX } from "@/config/ui";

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
  period: text,
});

export const experienceItemSchema = z.object({
  id: text,
  role: text,
  company: text,
  period: text,
});

export const skillItemSchema = z.object({
  id: text,
  name: text,
  /** Proficiency as a whole percentage. */
  level: z.number().int().min(0).max(PERCENT_MAX),
});

export const cvSchema = z.object({
  heading: text,
  subtitle: text,
  education: section(educationItemSchema),
  experience: section(experienceItemSchema),
  skills: section(skillItemSchema),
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
  invalidSummary: text,
  success: z.object({ title: text, body: text, again: text }),
  errors: z.object({ generic: text, rateLimited: text }),
  quote: z.object({ text, author: text }),
});

export type About = z.infer<typeof aboutSchema>;
export type ContactPage = z.infer<typeof contactPageSchema>;
export type AboutFact = About["facts"][number];
export type Cv = z.infer<typeof cvSchema>;
export type EducationItem = z.infer<typeof educationItemSchema>;
export type ExperienceItem = z.infer<typeof experienceItemSchema>;
export type SkillItem = z.infer<typeof skillItemSchema>;
