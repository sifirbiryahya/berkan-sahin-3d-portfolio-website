# Mimari haritası

Tek kaynak: karar kayıtları `docs/adr/`, aşama planı `docs/PLAN.md`. Bu dosya, repodaki **mevcut** yapının kısa haritasıdır.

## Klasörler

```
src/
  app/                       rotalar (kompozisyon katmanı)
    layout.tsx               <html lang="tr">, next/font (Inter + Playfair Display, latin + latin-ext), SkipLink, SceneHost
    (square)/page.tsx        "/"   → Canvas'ın üstündeki erişilebilir içerik (h1)
    (interior)/              /hakkimda, /cv, /paylasimlar[/slug], /iletisim (+ api/contact)
  components/
    a11y/ ui/ interior/ about/ cv/ posts/ contact/ brand/   DOM katmanı
    scene/                   SceneHost, SceneLoader (tek köprü), LoadingOverlay, SceneFallback, SceneErrorBoundary
  config/                    site, routes (rota + ev tablosu), env, scene, quality, contact, posts, ui …
  store/                     scene.ts (sahne durumu), navigation.ts (gezinme fazları iskeleti)
  three/                     SceneRoot (giriş), core/ (yaşam döngüsü), sahne ve üreticiler
  content/ lib/              içerik (Zod) ve saf yardımcılar
  styles/globals.css         Tailwind v4 + marka paleti/font değişkenleri (tam token seti Aşama 1)
eslint/boundaries.mjs        modül sınırı kuralları (ADR-0004)
tests/lint/                  sınır kuralı testi
e2e/                         Playwright testleri
tools/interiors/             iç mekân görsellerini çizen bağımsız Vite harness'i (yalnız geliştirici; `npm run images:interiors`)
public/{models,textures}/LICENSES.md   üçüncü taraf varlık lisansları (model yok; yalnız CC0 dokular)
public/images/interiors/     statik .webp iç mekân arka planları (Aşama 8: kodla üretilir, `npm run images:interiors`)
docs/                        BRIEF.md, PLAN.md, ARCHITECTURE.md, adr/, design/
```

## Katman kuralları (özet; ayrıntı ADR-0004)

- `three`, `three/*`, `@react-three/*` yalnızca `src/three` içinde.
- `src/components` ↔ `src/three` birbirini import etmez; tek köprü: `components/scene/SceneLoader.tsx` (`next/dynamic`, `ssr:false` → `@/three/SceneRoot`).
- `config`, `store`, `content`, `lib` paylaşılan katmanlardır; `components`, `three`, `app` import etmez.
- Bir iç sayfa kendi başına three yüklemez; 3D yalnızca `/` ilk ziyaret edilince ya da ziyaretçi bir iç sayfada "Odayı gez" deyince lazy yüklenir, sonra kalıcıdır (ADR-0002, ADR-0013). Kanıt: `scripts/find-three-chunks.mjs` (CI) ve `e2e/three-isolation.spec.ts`; ölçümler `docs/spikes/0001-r3f-next.md`.

## 3D sahne (Aşama 0C/4)

`components/scene/SceneHost.tsx` kök layout'ta kalıcı Canvas'ı sahiplenir (görünürlük: `visibility:hidden` + `inert`; `/` dışında `frameloop="never"`). three ↔ DOM iletişimi `store/scene.ts` ile; gezinme durumu iskeleti `store/navigation.ts` (ADR-0003). `/` sayfası (`(square)/page.tsx`) Canvas'ın üstünde erişilebilir içeriği tutar.

## Gezilebilir ev içi (Aşama 10)

Odası olan bir evin iç sayfası (şimdilik `/cv`) aynı adreste iki biçimde gösterilir: sayfa ve oda (ADR-0013). Kararı `components/scene/sceneView.ts` verir; `store/room.ts` odanın durum makinesidir (gezinme makinesi değişmedi). Oda aynı kalıcı tuvalde çizilir: meydan gizlenir ama sökülmez (`three/Experience.tsx`), oda `three/rooms/RoomScene.tsx`'tir. DOM tarafı `components/interior/InteriorStage.tsx`: araç çubuğu (`RoomHud`, klavye ve ekran okuyucu yolu), panel (aynı sayfa içeriği, modal diyalog) ve duyurular. Oda verisi `config/interiorRooms.ts`; yeni oda eklemek veri eklemektir.

## Rotalar

`/`, `/hakkimda`, `/cv`, `/paylasimlar`, `/paylasimlar/[slug]`, `/iletisim`; `POST /api/contact`.

## Güvenlik başlıkları

`next.config.ts` her yanıta `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, zorunlu kısmi `Content-Security-Policy` (script'ten bağımsız direktifler), tam `Content-Security-Policy-Report-Only` ve production'da `Strict-Transport-Security` ekler. CSP kararı: ADR-0005 (değişiklik gerekmedi; nonce kullanılmaz).
