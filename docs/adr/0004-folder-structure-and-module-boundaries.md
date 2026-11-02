# ADR-0004: Klasör yapısı ve modül sınırları

- **Durum:** Kabul edildi (Aşama 0, 2026-11-02)

## Bağlam

CLAUDE.md madde 3 katmanları sabitler: 3D kod `src/three/`, UI `src/components/`, içerik `src/content/`, sabitler `src/config/`, durum `src/store/`. En kritik sınır, iç sayfaların three.js'i **hiç** yüklememesidir (PLAN.md › Mimari). Bunun ilk savunması kural düzeyinde olmalı; asıl garanti 0C'deki build çıktısı testidir.

## Karar

```
src/
  app/         rotalar; kompozisyon katmanı (her şeyi import edebilir)
  components/  UI (React/DOM)
  three/       3D (three, R3F, drei)
  config/      sabitler (site, routes, env; ileride scene, world, quality)
  store/       Zustand + saf durum makineleri
  content/     içerik + Zod şemaları
  lib/         React/three'den bağımsız saf yardımcılar
  styles/
```

`src/lib/` listede yoktu; saf yardımcılar için eklendi (varsayım, PLAN.md'de raporlandı).

### Sınırlar (`eslint/boundaries.mjs`)

| Katman                                  | Yasak                                                                                                                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/components`                        | `src/three` ve `three`, `@react-three/*` paketleri. **Tek istisna:** `components/scene/SceneLoader.tsx` yalnızca `@/three/...` dinamik import eder; paketleri yine yasak |
| `src/three`                             | `src/components`, `src/app`                                                                                                                                              |
| `src/config`, `store`, `content`, `lib` | `src/components`, `src/three`, `src/app`, `three` paketleri                                                                                                              |
| `src/app`                               | `three`, `@react-three/*` paketleri (ama `@/three/...` ve `@/components/...` serbest)                                                                                    |

`three`, `three/*`, `@react-three/*` yalnızca `src/three` içinde import edilebilir.

### Uygulama

- Kurallar `no-restricted-imports` (`regex` kalıpları) ve `no-restricted-syntax` (`ImportExpression` seçicisi, dinamik import için) ile yazıldı. Kalıplar **import metni** üzerinde çalışır; çözümleyiciye (resolver) ve dosyanın var olmasına bağlı değildir, `@/` takma adı ve göreli yollar aynı şekilde yakalanır.
- Önce gitignore tarzı `group` kalıpları denendi; `three/**` kalıbının `@/three/...` ile de eşleşip yinelenen hata ürettiği testle görüldü, bu yüzden `regex` kalıplarına geçildi. Her import metni blok başına en çok bir kalıpla eşleşir (tek hata, doğru mesaj).
- `tests/lint/boundaries.test.ts` gerçek proje yapılandırmasını ESLint Node API ile çalıştırır; kod sanal dosya yolu altında metin olarak lint'lenir (fixture dosyası gerekmez): 17 durum (yasaklar, istisna, serbest kullanımlar, dinamik import).
- CLAUDE.md madde 4 için `@typescript-eslint/no-magic-numbers` `src/three` ve `src/components` altında `warn` seviyesindedir; `npm run lint` `--max-warnings 0` ile çalıştığından uyarı da başarısızlıktır. Test dosyaları ve `src/config` hariçtir. Gürültü yaratırsa kapsam bir aşama planında daraltılır.

## Sonuçlar

- Bir ihlal lint'te anında görülür; test, kuralların kendisinin bozulmasını yakalar.
- Lint yeterli değildir: gerçek garanti, iç sayfa isteklerinde three chunk'ının bulunmadığını kanıtlayan 0C testidir.
- Yeni üst düzey klasör eklemek bu ADR'nin güncellenmesini ve `boundaries.mjs`'e blok eklenmesini gerektirir.
