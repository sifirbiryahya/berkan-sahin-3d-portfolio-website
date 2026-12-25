# ADR-0007: Paylaşımlar içerik katmanı ve iletişim arka ucu

- **Durum:** Kabul edildi (Aşama 3, 2026-11-04)

## Bağlam

Aşama 3, repo içi MDX yazılar ve e-posta ile çalışan bir iletişim formu ekler. PLAN.md §4.3 "Server Action; ayrı API route yok" diyordu; bu aşamanın isteği Route Handler'ı seçti (aşağıda gerekçe), §4.3 buna göre güncellendi.

## Kararlar

### 1. MDX: `next-mdx-remote` (`/rsc`), dosyalar `fs` ile okunur

- Dosyalar `src/content/posts/<slug>.mdx`; slug = dosya adı. `compileMDX({ parseFrontmatter: true })` frontmatter'ı **render öncesi** verir; `postFrontmatterSchema` (Zod, `strictObject`) ile doğrulanır. Hata `Geçersiz frontmatter: src/content/posts/x.mdx` + alan ayrıntısıyla **build'i düşürür**; MDX sözdizimi hatası ve eksik kapak dosyası da aynı şekilde. Gerçek yazı dizinini doğrulayan bir birim test CI'da aynı hatayı erken yakalar.
- `blockJS` varsayılanı (açık) MDX içinde JS ifadelerini kapatır; içerik zaten yereldir (PLAN §4.5). Her HTML öğesi `components/posts/mdxComponents.tsx` ile eşlenir; `dangerouslySetInnerHTML` yok.
- **Neden bu?** Paket Hashicorp tarafından bakılıyor (6.0.0, Şubat 2026), RSC uyumlu, frontmatter'ı ayrıştırıp bize veriyor. `@next/mdx` (dinamik `import`) frontmatter'ı modül export'u yapar; liste sayfası ve doğrulama için yine ayrı okuma gerekirdi. **contentlayer** terk edilmiş olduğu için seçilmedi.
- **Yedek:** `@mdx-js/mdx` `evaluate` (aynı çekirdek). Yalnız `src/content/posts.ts` etkilenir.
- Turbopack, `process.cwd()` tabanlı dinamik yolları görünce projenin tamamını izlemeye çalışır; `path.join(/* turbopackIgnore: true */ process.cwd(), …)` ile engellendi (okuma yalnız build'de, sayfalar statik üretilir).

### 2. İletişim: Route Handler `POST /api/contact`

`Request → Response` saf test edilir (`createContactHandler`, bağımlılıkları enjekte edilir), e2e'de `page.route` ile taklit edilir. Sıra: **aynı Origin → `application/json` → bildirilen boyut → rate limit → gövde (akışta boyut sınırı) → honeypot → Zod → teslimat modu → gönder**.

- **CSRF:** `Origin` başlığı `request.url`'in origin'iyle aynı olmalı (tarayıcı çapraz-site POST'ta her zaman gönderir; eksik/yabancı → 403). Basit bir `<form>` JSON content-type gönderemediği için 415 ayrıca kapatır. Çerez/oturum yok, bu yüzden CSRF belirteci gerekmedi.
- **Doğrulama:** form ve API aynı `contactSchema`'yı kullanır. Ad ve e-posta denetim karakteri (CR/LF dahil) içeremez → başlık enjeksiyonu. Mesaj satır sonu içerebilir. Hata mesajları girdiyi yansıtmaz.
- **Honeypot:** `ref_code` alanı ekran dışında, `aria-hidden`, `tabIndex=-1`, `autocomplete=off`. Dolu gelirse sunucu **sessizce `200 { ok: true }`** döner, hiçbir şey göndermez (bot'a ipucu verme). Rate limit honeypot'tan önce çalışır. Alan adı `ref_code`: `website`/`url` gibi adlar tarayıcı ve parola yöneticisi otomatik doldurmasının hedefidir ve gerçek bir ziyaretçinin mesajını sessizce düşürürdü. **Süre tuzağı** (PLAN §4.5) bilinçli olarak eklenmedi: istenen kapsamda yoktu, istemci saatine dayanır (sahtelenebilir) ve gerçek kullanıcıyı (otomatik doldurma, hızlı yazan) yanlış engelleyebilir; honeypot + rate limit + global sınır yeterli görüldü. Gerekirse sonradan sunucuda imzalı zaman damgasıyla eklenebilir.
- **E-posta:** metin + HTML; HTML kısmında her alan `escapeHtml`'den geçer; konu satırı denetim karakterlerinden arındırılır ve kısaltılır; `reply_to` doğrulanmış ziyaretçi adresi.
- **Genel hata:** istemciye yalnız `{ ok:false, code }` (`validation` alan mesajlarıyla, `rate_limited`, `invalid_request`, `server`). Ayrıntı sunucu günlüğüne gider; günlükte ileti, ziyaretçi e-postası ve anahtar **yok** (yalnız durum kodu ve Resend hata adı). `Cache-Control: no-store`.
- Yanıtı istemci de Zod ile doğrular (`contactResponseSchema`).

### 3. Resend: SDK yok, REST `fetch`

Tek uç nokta (`POST https://api.resend.com/emails`) için SDK'nın bağımlılık ağırlığına gerek yok (CLAUDE.md #8); `fetch` testte kolay taklit edilir. `AbortSignal.timeout` (10 sn) ile sınırlı. Anahtar `RESEND_API_KEY`, yalnız `config/env.server.ts` (`import "server-only"`) üzerinden okunur; `NEXT_PUBLIC_` değil, istemci paketine giremez. Ortam **tembel** okunur: anahtarsız `next build` çalışır. Hata mesajları değişken adı söyler, değeri söylemez.

`onboarding@resend.dev` göndericisi yalnız Resend hesap sahibinin adresine teslim eder; başka alıcı için alan adı doğrulanıp `CONTACT_FROM_EMAIL` değiştirilmelidir.

### 4. Teslimat modları ve DEV modu (`lib/contact/delivery.ts`)

| Durum                            | Sonuç                                                                                                                                                                                                                                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CONTACT_DELIVERY_MODE=console`  | konsola log (`console.warn`, `[contact:dev]`); **`VERCEL_ENV=production` ve `preview`'da reddedilir** (503; preview adresleri çoğu kez herkese açıktır ve günlükleri ziyaretçi verisi taşırdı). Vercel dışı bir ana makinede açıkça istenirse çalışır: gerçek dağıtımda `CONTACT_DELIVERY_MODE` boş bırakılmalıdır |
| `CONTACT_DELIVERY_MODE=resend`   | anahtar+alıcı yoksa 503                                                                                                                                                                                                                                                                                            |
| ayarsız, anahtar+alıcı var       | Resend                                                                                                                                                                                                                                                                                                             |
| ayarsız, anahtar yok, `next dev` | otomatik konsol                                                                                                                                                                                                                                                                                                    |
| ayarsız, anahtar yok, production | **503, genel hata (fail-closed)**                                                                                                                                                                                                                                                                                  |

Mesajların production'da sessizce kaybolması engellenir; DEV modu her zaman açıkça istenir ya da yalnız `next dev`'de otomatiktir. E2E, `webServer.env`'de `CONTACT_DELIVERY_MODE=console` ile çalışır.

### 5. Rate limit: bellek içi kayan pencere, IP başına 5 istek / 10 dk

`lib/rateLimit.ts`, `RateLimiter` arayüzü arkasında; izlenen anahtar sayısı sınırlı (`maxKeys`, en az yakın zamanda görülen atılır), süresi dolanlar temizlenir; engellenen istemcinin denemeleri pencereyi uzatmaz. IP `x-forwarded-for` ilk değerinden alınır (Vercel bunu platform olarak yazar; başka bir ters vekilde sahte olabilir → kimlik doğrulama değil, kötüye kullanımı azaltma).

**IP kaynağı:** önce `x-vercel-forwarded-for` (Vercel'in yazdığı, sahtelenemez), sonra `x-real-ip`, sonra `x-forwarded-for`'un ilk değeri. Başlığı üzerine yazmayan bir vekilin arkasında istemci bunu sahteleyip kişi başına sınırı aşabilir; hiçbir başlık yoksa herkes tek `unknown` kovasını paylaşır (yerel `next start`, doğrudan barındırma). **Global üst sınır** bu açığı kapatır: tüm ziyaretçiler toplamında saatte en çok 60 e-posta gönderilir (`CONTACT_GLOBAL_RATE_LIMIT`, yalnızca gerçekten gönderilen istekler sayılır; doğrulamayı geçemeyenler ve bot'lar sayılmaz), aşılırsa 429 ve günlükte kayıt. Böylece spam, Resend kotasını tüketemez.

**Sınırlama (dürüst not):** durum örnek başınadır ve yeniden başlatmada silinir; serverless'ta eşzamanlı örnekler ayrı sayaç tutar. Bu nedenle "best effort" bir frenidir, kesin garanti değildir. **Yükseltme yolu:** (a) Vercel Firewall'da `/api/contact` için kodsuz rate-limit kuralı (önerilir, dağıtım aşamasında); (b) `RateLimiter` arayüzünü Upstash Redis ile uygulamak (yeni bağımlılık + gizli anahtar gerektirir). İkisi de handler'ı değiştirmez.

## Eklenen bağımlılıklar

| Paket                   | Neden                                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `next-mdx-remote@6.0.0` | MDX'i sunucu bileşeninde render eder, frontmatter'ı verir (yukarıda).                                                                                   |
| `server-only@0.0.1`     | `fs`/`env.server` modüllerinin istemci paketine girmesini build'de engeller (Next'in önerdiği küçük resmî paket). Vitest'te boş bir modüle alias'lanır. |

`npm audit --omit=dev` temiz. Dev bağımlılıklarındaki uyarılar bu aşamadan önce de vardı (ADR-0001).

## Sonuçlar

- Kötü içerik build'i düşürür; form kötüye kullanımına karşı çok katmanlı (origin, boyut, rate limit, honeypot, şema) savunma vardır.
- Production'da yapılandırma eksikse form açıkça hata verir, ileti kaybolmaz.
- Gerçek dağıtımda Vercel'de `RESEND_API_KEY`, `CONTACT_TO_EMAIL` (ve doğrulanmış alan adıyla `CONTACT_FROM_EMAIL`) tanımlanmalı; `CONTACT_DELIVERY_MODE` boş bırakılmalıdır.

## Ek (2026-11-15, Aşama 14): yayın ortamı için notlar

- **Bellek içi sınır Vercel'de örnek başınadır.** `lib/rateLimit.ts` her sunucu örneğinin kendi belleğinde sayar; Vercel birden fazla örnek çalıştırabildiği için IP başına sınır örnekler arasında gevşer (her örnek kendi sayacını tutar). Bilinçli olarak böyle bırakıldı ve yeni bağımlılık (Upstash vb.) eklenmedi, çünkü katmanlar birlikte yeterli görüldü: gizli tuzak alanı (honeypot), IP başına sınır, tüm ziyaretçiler için saatlik **global** sınır ve Resend ücretsiz planının **günde 100 e-posta** üst sınırı. En kötü durumda bile bir saldırgan günde 100 e-postadan fazlasını gönderemez; sonuç, sahibinin gelen kutusunda sınırlı bir gürültü ve **o günün geri kalanında formun çalışmamasıdır** (günlük kota dolunca Resend gönderimi reddeder, ziyaretçi genel hata görür). Bu yüzden ilk yayından sonra Vercel Firewall'da `POST /api/contact` için IP başına bir hız sınırı kuralı eklenmesi önerilir (`docs/DEPLOY.md`). Sorun yaşanırsa yükseltme yolu aynıdır (Vercel Firewall kuralı ya da `RateLimiter` arayüzünün paylaşılan bir depoyla uygulanması).
- **IP kaynağı:** `getClientIp` önce `x-vercel-forwarded-for` başlığına bakar; bunu Vercel kendisi yazar ve istemci sahteleyemez. Sonra `x-real-ip`, en sonda `x-forwarded-for`'un ilk değeri gelir.
- **Resend ve alıcı adresi:** alan adı doğrulanmadıkça Resend yalnızca **hesabı açan kişinin kendi e-posta adresine** teslim eder. Bu yüzden `CONTACT_TO_EMAIL` o adres olmalıdır. Gönderici `onboarding@resend.dev` kalır (`config/contact.ts` `DEFAULT_FROM_EMAIL`); kendi alan adı doğrulanırsa `CONTACT_FROM_EMAIL` ile değiştirilir ve başka alıcılara da gönderilebilir.
- Kodda değişiklik gerekmedi; yukarıdaki davranış incelendi ve gerçek bir hata bulunmadı.

## Ek (2026-12-25): genel sınır günlük oldu

Tüm ziyaretçiler için sınır saatte 60 yerine **24 saatte 20** e-postadır (`CONTACT_GLOBAL_RATE_LIMIT`). Eski değer tek örnekte bile Resend'in günlük 100 e-postalık kotasını iki saatte bitirebilirdi. Sayaç hâlâ örnek başınadır; bütün örnekler için geçerli sınır Vercel Firewall kuralıdır (`docs/DEPLOY.md`, bölüm 7).
