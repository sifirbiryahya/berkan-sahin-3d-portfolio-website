# src/content

Site içeriği (CV, hakkımda, iletişim metinleri, yazılar). Her içerik türü Zod şemasıyla doğrulanır; dosyalar (`about.ts`, `cv.ts`, `contact.ts`) `schema.parse(...)` sonucunu dışa aktarır, yani geçersiz içerik derlemeyi/testi kırar.

- Bölümlerde `placeholder: true` olan içerik sayfada görünür "Yer tutucu" rozetiyle işaretlenir. Gerçek içeriği yazınca `false` yapın.
- `cv.ts` gerçek CV verisidir (yer tutucu değil). CV'de olmayan bilgi yazılmaz: tarihi bilinmeyen eğitimde `period` boş bırakılır, yeteneklerde yüzde yoktur. CV odasında projektör CV'nin tamamını duvara yansıtır (`src/lib/cvProjection.ts`, ADR-0014). E-posta ve telefon bilinçli olarak yayımlanır: CV sayfasında ve CV odasının projeksiyonunda gösterilir, meta verisinde yoktur.
- CV PDF'i `public/cv/` altındadır; dosyayı aynı adla kopyalayarak değiştirin (`CV_DOWNLOAD`, `src/config/site.ts`).

## Yazılar (`posts/*.mdx`)

Her yazı `src/content/posts/<slug>.mdx` dosyasıdır; **slug = dosya adı** (küçük harf, rakam, tire). Frontmatter (`postSchema.ts`, bilinmeyen alan hata verir):

```yaml
---
title: "Yeni Bir Başlangıç"
date: "2025-04-12" # YYYY-MM-DD
excerpt: "Kartta ve arama sonuçlarında görünen kısa özet."
cover:
  src: "/images/posts/yeni-bir-baslangic.jpg" # public/ altında var olmalı, 16:9 (1200x675)
  alt: "Kapak görselinin açıklaması"
tags: ["günlük"] # en çok 6, küçük harf
draft: false # true: yalnız `npm run dev`'de görünür
placeholder: true # örnek metin: kartta "Yer tutucu" rozeti; gerçek metni yazınca false
---
```

Hatalı frontmatter, bozuk MDX veya eksik kapak dosyası `npm run build` ve `npm test` sırasında **dosya adıyla** hata verir. Kapakları değiştirmek için `public/images/posts/` altındaki dosyanın üzerine aynı adla kopyalayın (yer tutucuları `npm run images:placeholders` üretir). Okuma süresi gövdeden hesaplanır.

`src/components`, `src/three` ve `src/app` import **edilemez** (ADR-0004); MDX öğe eşlemesi bu yüzden `src/components/posts/mdxComponents.tsx`'tedir.
