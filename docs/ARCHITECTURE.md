# Mimari haritası

Tek kaynak: karar kayıtları `docs/adr/`, aşama planı `docs/PLAN.md`. Bu dosya, repodaki **mevcut** yapının kısa haritasıdır.

## Klasörler

```
src/
  app/                       rotalar (kompozisyon katmanı)
    layout.tsx               <html lang="tr">, next/font (Inter + Playfair Display, latin + latin-ext), SkipLink
    (square)/page.tsx        "/"   → 3D meydan için yer tutucu
    (interior)/layout.tsx    iç sayfa grubu (yer tutucu kabuk)
    (interior)/cv/page.tsx   "/cv" → yer tutucu
  components/
    a11y/SkipLink.tsx        "İçeriğe geç" bağlantısı
  config/                    site.ts, routes.ts (rota + ev tablosu), env.ts (Zod)
  store/ content/ lib/ three/   henüz boş (README'lerde kurallar yazılı)
  styles/globals.css         Tailwind v4 + marka paleti/font değişkenleri (tam token seti Aşama 1)
eslint/boundaries.mjs        modül sınırı kuralları (ADR-0004)
tests/lint/                  sınır kuralı testi
e2e/                         Playwright testleri
public/{models,textures}/LICENSES.md   üçüncü taraf varlık lisansları (şu an boş)
public/images/interiors/     statik .jpg iç mekân arka planları (Aşama 2: gradyan yer tutucu; Aşama 8: gerçek görseller)
docs/                        BRIEF.md, PLAN.md, ARCHITECTURE.md, adr/, design/
```

## Katman kuralları (özet; ayrıntı ADR-0004)

- `three`, `three/*`, `@react-three/*` yalnızca `src/three` içinde.
- `src/components` ↔ `src/three` birbirini import etmez; tek köprü: `components/scene/SceneLoader.tsx` (Aşama 0C'de eklenecek).
- `config`, `store`, `content`, `lib` paylaşılan katmanlardır; `components`, `three`, `app` import etmez.
- İç sayfalar three yüklemez; 3D yalnızca `/` rotasında lazy yüklenir (PLAN.md › Mimari).

## Rotalar

Şu an: `/`, `/cv` (yer tutucu). Hedef: `/`, `/hakkimda`, `/cv`, `/paylasimlar`, `/paylasimlar/[slug]`, `/iletisim`.

## Güvenlik başlıkları

`next.config.ts` her yanıta `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, zorunlu kısmi `Content-Security-Policy` (script'ten bağımsız direktifler), tam `Content-Security-Policy-Report-Only` ve production'da `Strict-Transport-Security` ekler. CSP stratejisi Aşama 0C'de karara bağlanır (ADR-0005).
