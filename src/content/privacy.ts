import { privacySchema } from "./schema";

/**
 * Text of /gizlilik (Turkish, plain language). Validated when the module loads, like the other
 * content. It only says what the site really does; change it together with the behaviour it
 * describes (the contact form, the stored settings, the hosting) and bump `updatedAt`.
 */
export const privacy = privacySchema.parse({
  placeholder: false,
  heading: "Gizlilik",
  intro: "Bu sayfa, bu sitede kişisel bilgilerinize ne olduğunu sade bir dille anlatır.",
  sections: [
    {
      id: "sorumlu",
      heading: "Siteden kim sorumlu?",
      paragraphs: [
        "Bu kişisel web sitesini Berkan Şahin işletir. Kişisel bilgilerinizin korunmasından da o sorumludur.",
      ],
    },
    {
      id: "iletisim-formu",
      heading: "İletişim formu",
      paragraphs: [
        "Formu doldurduğunuzda ad, e-posta, konu ve mesajınız istenir. Bu bilgiler yalnızca size yanıt vermek için kullanılır. Formu kendi isteğinizle gönderdiğiniz için bilgileriniz, sizinle iletişim kurmak amacıyla işlenir.",
        "Mesajınız, Resend adlı e-posta hizmeti aracılığıyla bana e-posta olarak gönderilir. Sitede bir veritabanı yoktur; bilgileriniz bu sitede saklanmaz. E-postayı ileten hizmet, gönderimle ilgili teknik kayıtları kendi sistemlerinde tutabilir.",
        "Formun kötüye kullanılmasını önlemek için IP adresiniz, formu gönderdiğinizde yalnızca sunucu belleğinde kısa bir süre tutulur ve hiçbir yere kaydedilmez.",
        "Mesajınız, yazışmamız sürdüğü sürece e-posta kutumda kalır. Silinmesini istediğinizde silerim.",
      ],
    },
    {
      id: "yurt-disi",
      heading: "Yurt dışına aktarım",
      paragraphs: [
        "Resend ve Vercel, sunucuları Türkiye dışında (ağırlıklı olarak ABD'de) bulunan hizmetlerdir. Formdan gönderdiğiniz bilgiler ve sitenin teknik kayıtları bu sunucularda işlenir. Formu göndererek bu aktarımı kabul etmiş olursunuz.",
      ],
    },
    {
      id: "cerezler",
      heading: "Çerezler ve takip",
      paragraphs: ["Bu sitede analitik aracı ve takip çerezi kullanılmaz."],
    },
    {
      id: "ayarlar",
      heading: "Ayarlarınız",
      paragraphs: [
        "Ses ve müzik, grafik kalitesi, hareket, basit mod, ipuçları, klavye tuşları ve günün saati gibi ayarlarınız yalnızca kendi tarayıcınızda (localStorage) saklanır ve sunucuya gönderilmez.",
        "Ayarlar panelinden değiştirebilir, tarayıcınızın site verilerini temizleyerek de silebilirsiniz.",
      ],
    },
    {
      id: "barindirma",
      heading: "Barındırma",
      paragraphs: [
        "Site Vercel üzerinde barındırılır. Vercel'in sunucuları, sitenin güvenli ve düzgün çalışması için IP adresiniz ve tarayıcı bilginiz gibi teknik kayıtlar tutar.",
      ],
    },
    {
      id: "fotograflar",
      heading: "Fotoğraflar",
      paragraphs: [
        "Paylaşımlarda görünen kişilerin fotoğrafları, o kişilerin onayıyla yayımlanır. Bir fotoğrafın kaldırılmasını isteyen herkes İletişim sayfasından bana ulaşabilir.",
      ],
    },
    {
      id: "haklariniz",
      heading: "Haklarınız (KVKK)",
      paragraphs: [
        "6698 sayılı Kişisel Verilerin Korunması Kanunu'nun (KVKK) 11. maddesindeki haklara sahipsiniz. Örneğin verilerinizin işlenip işlenmediğini ve hangi amaçla işlendiğini öğrenebilir, yurt dışında kimlere aktarıldığını sorabilir, düzeltilmesini ya da silinmesini isteyebilir ve bir zarara uğradıysanız giderilmesini talep edebilirsiniz.",
      ],
    },
  ],
  requests: {
    text: "Bu konulardaki bütün isteklerinizi şu sayfadan iletebilirsiniz:",
    linkLabel: "İletişim",
  },
  updatedLabel: "Son güncelleme",
  updatedAt: "2026-11-15",
});
