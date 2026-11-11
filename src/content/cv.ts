import { cvSchema } from "./schema";

/**
 * Text of /cv, taken from the owner's CV. Nothing here is a guess: where the CV gives no date (the
 * degree) the period is left out, and skills carry no percentages because the CV has none.
 *
 * The phone number and the e-mail address are published on purpose. They are drawn on the CV page
 * only: not on the 3D screen of the CV room (its summary, `screenSummary`, never reads them), not in
 * metadata. (The whole object is data in the scene's lazy chunk, which builds that summary; it is
 * public on /cv anyway.)
 *
 * The first skill of each group is the one named on the screen of the CV room (`screenSummary`),
 * so put the most telling one first.
 */
export const cv = cvSchema.parse({
  heading: "CV",
  subtitle: "Eğitim, deneyim ve yeteneklerim",
  profile: {
    name: "Berkan Şahin",
    title: "Bilgisayar Mühendisi",
    location: "Çarşamba, Samsun",
    goal: "Yüksek motivasyona sahip ve öğrenmeye istekli bir bilgisayar mühendisliği mezunuyum. Yazılım geliştirme alanında kendimi geliştirmeyi ve yenilikçi projelerde yer almayı hedefliyorum.",
    contact: {
      email: "berkan.sahin.iletisim1@gmail.com",
      phone: "+90 541 821 3640",
    },
  },
  education: {
    placeholder: false,
    items: [
      {
        id: "bachelor",
        degree: "Bilgisayar Mühendisliği",
        institution: "Yalova Üniversitesi, Mühendislik Fakültesi",
      },
      {
        id: "english-prep",
        degree: "İngilizce Programı",
        institution: "Yalova Üniversitesi, Yabancı Diller Yüksekokulu",
        period: "2021",
      },
    ],
  },
  experience: {
    placeholder: false,
    items: [
      {
        id: "tersan",
        role: "Stajyer",
        company: "Tersan Shipyard",
        period: "2024",
        highlights: [
          "Kullanıcı ihtiyaçlarını analiz etmek ve değerlendirmek",
          "Kod yazmak ve test etmek; gerektiğinde iyileştirmek ve yeniden düzenlemek",
          "Projedeki diğer geliştiricilerle etkili iletişim kurmak",
          "Yeni yazılımları araştırmak, tasarlamak ve geliştirmek",
        ],
      },
    ],
  },
  skills: {
    placeholder: false,
    items: [
      {
        id: "languages",
        name: "Programlama dilleri",
        items: [
          { id: "java", name: "Java", detail: "OOP, Exception Handling, Collections Framework" },
          { id: "csharp", name: "C#" },
        ],
      },
      {
        id: "frameworks",
        name: "Framework ve kütüphaneler",
        items: [
          { id: "spring", name: "Spring Framework" },
          { id: "hibernate", name: "Hibernate" },
          { id: "swing", name: "Java Swing" },
        ],
      },
      {
        id: "databases",
        name: "Veritabanları",
        items: [
          { id: "postgresql", name: "PostgreSQL" },
          { id: "mssql", name: "MS SQL Server" },
          { id: "mysql", name: "MySQL" },
        ],
      },
      {
        id: "web",
        name: "Web",
        items: [
          { id: "nextjs", name: "Next.js" },
          { id: "javascript", name: "JavaScript" },
          { id: "html", name: "HTML" },
          { id: "css", name: "CSS" },
        ],
      },
      {
        id: "cloud",
        name: "Bulut ve DevOps",
        items: [
          { id: "docker", name: "Docker" },
          { id: "kubernetes", name: "Kubernetes" },
          { id: "azure", name: "Microsoft Azure" },
        ],
      },
      {
        id: "spoken",
        name: "Yabancı dil",
        items: [{ id: "english", name: "İngilizce", detail: "B2" }],
      },
    ],
  },
  hobbies: {
    placeholder: false,
    items: [
      { id: "news", label: "Dünya ve Türkiye gündemini takip etmek" },
      {
        id: "social",
        label: "Sosyal medyada içerik trendlerini ve algoritmaları yakından izlemek",
      },
      { id: "cinema-games", label: "Sinema ve oyun endüstrileri" },
      { id: "history", label: "Tarihî olayları ve kişileri araştırmak" },
    ],
  },
});
