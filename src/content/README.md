# src/content

Site içeriği (CV, hakkımda, yazılar). Her içerik türü Zod şemasıyla doğrulanır (`schema.ts`); dosyalar (`about.ts`, `cv.ts`) `schema.parse(...)` sonucunu dışa aktarır, yani geçersiz içerik derlemeyi/testi kırar.

- Bölümlerde `placeholder: true` olan içerik sayfada görünür "Yer tutucu" rozetiyle işaretlenir. Gerçek içeriği yazınca `false` yapın.
- CV PDF'i `public/cv/` altındadır; dosyayı aynı adla kopyalayarak değiştirin (`CV_DOWNLOAD`, `src/config/site.ts`).

`src/components`, `src/three` ve `src/app` import **edilemez** (ADR-0004). Yazılar (MDX) Aşama 3'te eklenir.
