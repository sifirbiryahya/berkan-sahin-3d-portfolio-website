/** Site-wide constants. UI strings are Turkish by design (html lang="tr"). */
export const SITE = {
  name: "Berkan Şahin",
  tagline: "Kişisel Web Sitesi",
  description:
    "Berkan Şahin'in kişisel web sitesi: 3D bir meydanda gezin, evlerin içinde hakkımda, CV, paylaşımlar ve iletişim sayfalarını keşfedin.",
  lang: "tr",
  locale: "tr_TR",
} as const;

/** The downloadable CV. Replace the PDF in public/cv/ by copying a file over it. */
export const CV_DOWNLOAD = {
  href: "/cv/berkan-sahin-cv.pdf",
  fileName: "Berkan-Sahin-CV.pdf",
} as const;

/** Id of the main landmark; the skip link targets it. */
export const MAIN_CONTENT_ID = "icerik";
