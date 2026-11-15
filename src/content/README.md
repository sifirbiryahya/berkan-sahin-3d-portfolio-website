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
pinned: true # isteğe bağlı (varsayılan false): sabitlenen yazı her listede en üstte durur
gallery: # isteğe bağlı: yazı sayfasında kapağın altında gösterilen ek fotoğraflar
  - src: "/images/posts/yeni-bir-baslangic-2.jpg" # kapakla aynı kurallar, en çok 8 fotoğraf
    alt: "Fotoğrafın açıklaması"
---
```

### Sıralama ve sabitleme

Yazılar her yerde (Paylaşımlar sayfası, odadaki duvar akışı, önceki/sonraki bağlantıları) şu sırayla dizilir: önce `pinned: true` olanlar, sonra tarih (yeniden eskiye), en son slug. Kartta ayrı bir "sabit" rozeti yoktur; sabitlenen yazı yalnızca en üstte durur.

### Fotoğraf galerisi

`gallery` yalnızca yazı sayfasında, kapağın (ya da videonun) altında ve metnin üstünde gösterilir; kart ve duvar akışı yalnızca kapağı kullanır. Her fotoğraf `public/images/posts/` altında var olmalı ve 16:9 olmalıdır; `alt` boş bırakılamaz. Eksik dosya `npm run build` ve `npm test` sırasında dosya adı ve alan (`gallery[1].src`) ile hata verir.

### Video paylaşım

Videoyu `public/videos/posts/` altına koyun (`.mp4` ya da `.webm`; tarayıcıda oynaması için H.264/AAC `.mp4` en güvenlisi) ve frontmatter'a ekleyin:

```yaml
video:
  src: "/videos/posts/arkadaslarla-bir-gun.mp4"
  label: "Arkadaşlarla sahilde bir gün" # ekran okuyucunun okuduğu ad
  captions: "/videos/posts/arkadaslarla-bir-gun.vtt" # isteğe bağlı ama önerilir: Türkçe WebVTT altyazı
cover: # isteğe bağlı: seçilen kapak
  src: "/images/posts/arkadaslarla-bir-gun.jpg"
  alt: "Sahilde gün batımı"
```

`cover` ya da `video` alanlarından en az biri olmalıdır. Kapak verilirse kartta, duvardaki akışta ve videonun başında o görünür. Kapak yoksa videonun ilk karesi gösterilir. Video kartlarında ▶ işareti ve "Video" etiketi bulunur. Yazı sayfasında video kendiliğinden başlamaz; tarayıcının oynatıcısıyla açılır.

Hatalı frontmatter, bozuk MDX veya eksik kapak ya da video dosyası `npm run build` ve `npm test` sırasında **dosya adıyla** hata verir. Kapakları değiştirmek için `public/images/posts/` altındaki dosyanın üzerine aynı adla kopyalayın. Okuma süresi gövdeden hesaplanır.

`src/components`, `src/three` ve `src/app` import **edilemez** (ADR-0004); MDX öğe eşlemesi bu yüzden `src/components/posts/mdxComponents.tsx`'tedir.
