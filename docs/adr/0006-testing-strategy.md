# ADR-0006: Test stratejisi

- **Durum:** Kabul edildi (Aşama 0, 2026-11-02)

## Karar

| Katman          | Araç                                                     | Nerede                                   | Ne test edilir                                                                               |
| --------------- | -------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| Birim (`unit`)  | Vitest, ortam `node`                                     | `src/**/*.test.ts`, `tests/**/*.test.ts` | Saf mantık: env, içerik şemaları, durum makinesi, yol bulma, hareket; ESLint sınır kuralları |
| Bileşen (`dom`) | Vitest + jsdom + Testing Library                         | `src/**/*.test.tsx`                      | Erişilebilir rol/ad ile sorgulanan bileşen davranışı (klavye dahil)                          |
| Uçtan uca       | Playwright (`desktop-chrome`, `mobile-chrome` = Pixel 5) | `e2e/**/*.spec.ts`                       | Gerçek tarayıcıda sayfa, başlıklar, axe taraması, gezinme, (0C'den sonra) WebGL              |

- **E2E, production build'e karşı çalışır** (`npm run test:e2e` önce `next build`, sonra `next start`, port 3100): canlıya giden şey budur. Geliştirme sunucusunda geçip build'de bozulan sorunlar böyle yakalanır.
- **Test-first alanlar:** ızgara + A*, hareket mantığı (Aşama 4–5), durum makinesi (Aşama 6): saf TS, görselsiz geliştirilir. Kapsama eşikleri `@vitest/coverage-v8` ile Aşama 5'te eklendi (`npm run test:coverage`, CI'da; her metrikte ≥ %90, yalnızca bu saf modüller için; liste `vitest.config.mts` `coverage.include`).
- **Sahte test yok:** her test gerçek kod üzerindedir. Görsel doğruluk (3D estetik) otomatik testle değil, aşama sonu insan onayıyla doğrulanır; görsel regresyon Aşama 11'de asgari düzeyde.
- **Erişilebilirlik:** her yeni sayfa için `@axe-core/playwright` ihlal sayısı 0 olmalıdır; klavye akışları e2e'de test edilir.
- **Kural testi:** `tests/lint/boundaries.test.ts`, ADR-0004'teki sınırların bozulmadığını doğrular.
- Vitest `unit` projesinde `testTimeout` 30 sn: ilk ESLint çalıştırması projenin tüm yapılandırmasını yükler.
- CI sırası: `lint → typecheck → format:check → test → build → audit`, ardından ayrı iş olarak `test:e2e`.

## Sonuçlar

- Üç ayrı hız katmanı: saniyeler (unit), saniyeler (dom), onlarca saniye (e2e).
- 0C spike'ı bu altyapıya WebGL, chunk izolasyonu ve prefetch testlerini ekler.
