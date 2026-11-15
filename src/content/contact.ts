import { contactPageSchema } from "./schema";

/** Texts of /iletisim (Turkish). Validated when the module loads, like the other content. */
export const contactPage = contactPageSchema.parse({
  heading: "İletişim",
  intro: "Benimle iletişime geçmek için aşağıdaki formu doldurabilirsin.",
  fields: {
    name: { label: "Ad Soyad", placeholder: "Adınız ve soyadınız" },
    email: { label: "E-posta", placeholder: "ornek@mail.com" },
    subject: { label: "Konu", placeholder: "Konu seçin" },
    message: { label: "Mesajınız", placeholder: "Mesajınızı yazın..." },
  },
  honeypotLabel: "Bu alanı boş bırakın",
  submit: "Gönder",
  submitting: "Gönderiliyor…",
  privacyNote: "Bilgileriniz yalnızca size yanıt vermek için kullanılır.",
  privacyLinkLabel: "Gizlilik bilgilendirmesi",
  invalidSummary: "Lütfen işaretli alanları düzeltin.",
  success: {
    title: "Mesajınız gönderildi",
    body: "Teşekkürler! Mesajınız bana ulaştı, en kısa sürede size yanıt vereceğim.",
    again: "Yeni mesaj yaz",
  },
  errors: {
    generic: "Mesajınız gönderilemedi. Lütfen biraz sonra tekrar deneyin.",
    rateLimited: "Çok fazla deneme yaptınız. Lütfen biraz sonra tekrar deneyin.",
  },
  quote: {
    text: "Güzel bir sohbet, her zaman yeni bir kapıyı aralar.",
    author: "Berkan Şahin",
  },
});
