import { cvSchema } from "./schema";

/**
 * Text of /cv. Every section is sample content (`placeholder: true`): the page labels it as
 * such until real data replaces it. Skill levels are sample values from the design concept.
 */
export const cv = cvSchema.parse({
  heading: "CV",
  subtitle: "Eğitim, deneyim ve yeteneklerim",
  education: {
    placeholder: true,
    items: [
      {
        id: "bachelor",
        degree: "Lisans",
        institution: "Üniversite Adı, Bölüm",
        period: "2020 – 2024",
      },
      { id: "high-school", degree: "Lise", institution: "Lise Adı", period: "2016 – 2020" },
    ],
  },
  experience: {
    placeholder: true,
    items: [
      { id: "company-a", role: "Pozisyon", company: "Şirket Adı", period: "2024 – Devam Ediyor" },
      { id: "company-b", role: "Pozisyon", company: "Şirket Adı", period: "2023 – 2024" },
    ],
  },
  skills: {
    placeholder: true,
    items: [
      { id: "javascript", name: "JavaScript", level: 90 },
      { id: "typescript", name: "TypeScript", level: 85 },
      { id: "react", name: "React", level: 80 },
      { id: "nextjs", name: "Next.js", level: 75 },
      { id: "ui-ux", name: "UI/UX", level: 70 },
      { id: "problem-solving", name: "Problem Çözme", level: 85 },
      { id: "teamwork", name: "Takım Çalışması", level: 90 },
    ],
  },
});
