import { aboutSchema } from "./schema";

/** Text of /hakkimda. The longer text under "Daha Fazla" is a placeholder until real copy exists. */
export const about = aboutSchema.parse({
  heading: "Hakkımda",
  greeting: "Merhaba! Ben Berkan Şahin.",
  intro:
    "Hayalleri olan, öğrenmeyi ve keşfetmeyi seven, teknolojiye ilgili, kendini geliştirmeye her zaman açık biriyim. Bu site, benim hayatımı, hedeflerimi ve yolculuğumu paylaşmak için hazırlandı.",
  facts: [
    { id: "location", icon: "location", label: "İstanbul / Türkiye" },
    { id: "interests", icon: "interests", label: "Teknoloji & Oyun" },
    { id: "outdoors", icon: "outdoors", label: "Spor & Doğa" },
    { id: "growth", icon: "growth", label: "Sürekli Gelişim" },
  ],
  photo: {
    alt: "Gün batımında bir kıyı manzarası (yer tutucu fotoğraf)",
  },
  more: {
    placeholder: true,
    buttonLabel: "Daha Fazla",
    paragraphs: [
      "Bu bölümün metni henüz yazılmadı. Gerçek içerik geldiğinde burada yolculuğumdan, ilgi alanlarımdan ve hedeflerimden daha ayrıntılı söz edeceğim.",
    ],
  },
});
