# Proje planı (Aşama 0 sonrası tek kaynak)

**Okuma talimatı.** Bir aşamaya başlarken sırayla oku: `CLAUDE.md` → bu dosyada ilgili aşama bölümü → `docs/adr/`. Her aşama yine **plan modunda sunulur ve onay beklenir** (BRIEF: "Her aşamadan önce plan modunda plan sunulur ve onay beklenir"). Plandan sapma olursa bu dosya güncellenir; aşama bitince aşağıdaki "Durum" sütunu güncellenir.

Bu dosya, Aşama 0 sırasında onaylanan planın Aşama 0C ve Aşama 1–11 bölümlerini ve bu bölümlerin atıf yaptığı mimari, varsayım ve risk eklerini içerir. Aşama 0'ın kendi ayrıntısı burada yoktur; kayıt `docs/adr/0001`, `0004`, `0006` ve git geçmişindedir.

## 1. Aşama haritası

| Aşama  | İçerik                                                       | Durum                                                                                                                                                                                  |
| ------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0**  | İskelet, araç zinciri, CLAUDE.md, `docs/PLAN.md`, ilk commit | Tamamlandı                                                                                                                                                                             |
| **0B** | 5 sub-agent, `.claude/settings.json`, `docs/AGENTS.md`       | Kullanıcı ayrı bir prompt ile verecek (bu planın kapsamı değil)                                                                                                                        |
| **0C** | R3F ↔ Next 16 teknik spike, ADR'ler, ölçüm raporu            | Tamamlandı (Aşama 4 içinde: ADR-0002/0003/0005, `docs/spikes/0001`)                                                                                                                    |
| **1**  | Tasarım sistemi                                              | Tamamlandı                                                                                                                                                                             |
| **2**  | 2D sayfalar                                                  | Tamamlandı (Hakkımda + CV; Paylaşımlar/İletişim "Yakında" iskeleti)                                                                                                                    |
| **3**  | İçerik / iletişim                                            | Tamamlandı (MDX yazılar + `/api/contact`; ADR-0007)                                                                                                                                    |
| **4**  | 3D sahne (blockout; ızgara+A\* Aşama 5'e kaydı)              | Tamamlandı (prosedürel meydan, CC0 dokular, kalıcı Canvas)                                                                                                                             |
| **5**  | Hareket (+ ızgara/A* test-first, `@vitest/coverage-v8`)      | Tamamlandı (ızgara + A* + yumuşatma, sağ tık yürüme; ADR-0008)                                                                                                                         |
| **6**  | Etkileşim (durum makinesi test-first)                        | Tamamlandı (ADR-0009; klavyeyle serbest yürüme ve Ayarlar ⚙ kapsam dışı)                                                                                                               |
| **7**  | Geçişler                                                     | Tamamlandı (ADR-0010; kapıyı karakter kapatır)                                                                                                                                         |
| **8**  | Görsel cila (+ iç mekân `.webp` üretimi)                     | Tamamlandı (8A sahne/ışık/karakter, 8B iç mekân `.webp` + yükleme ekranı + bütçe; ADR-0011)                                                                                            |
| **9**  | Mobil / erişilebilirlik                                      | Tamamlandı (ayarlar, basit mod, dokunma, çıkış kuyruğu, kadraj; ADR-0012, `docs/reports/stage-9-a11y.md`)                                                                              |
| **10** | Gezilebilir ev içi (CV odası; sonradan eklendi)              | Tamamlandı (aynı tuvalde oda, gerçek CV içeriği; ADR-0013. 10D: birinci şahıs, WASD, duvara yansıyan tam CV, panel yok; ADR-0014. Rapor: `docs/reports/stage-10-walkable-interior.md`) |
| **11** | Performans / SEO (eski Aşama 10)                             |                                                                                                                                                                                        |
| **12** | Test / yayın (eski Aşama 11)                                 |                                                                                                                                                                                        |

**Numaralandırma notu.** Aşama 10 (gezilebilir ev içi) plana Aşama 9'dan sonra eklendi; eski Aşama 10 ve 11 birer kaydı. Aşama 9 ve öncesinde yazılmış ADR ve raporlardaki "Aşama 10" (bütçeler, Lighthouse, nihai CSP) bugünkü **Aşama 11**'dir, "Aşama 11" (yayın) bugünkü **Aşama 12**'dir; o metinler tarihsel olduğu için değiştirilmedi.

## 2. Aşama 0 sonrası mevcut durum (sonraki aşamalara girdi)

- **Betikler:** `dev`, `build`, `start`, `lint` (`--max-warnings 0`), `typecheck` (`next typegen && tsc --noEmit`), `test` (Vitest), `test:e2e` (önce `build`, sonra Playwright; port 3100), `format`, `format:check`, `check` (`lint && typecheck && test && build`).
- **Testler:** Vitest `unit` (`src/**/*.test.ts`, `tests/**/*.test.ts`, ortam node) ve `dom` (`src/**/*.test.tsx`, jsdom). Playwright projeleri `desktop-chrome` ve `mobile-chrome` (Pixel 5), `e2e/smoke.spec.ts`: `/` ve `/cv` için dil, başlık, konsol, axe, güvenlik başlıkları, skip link.
- **Sınır kuralları:** `eslint/boundaries.mjs`, `regex` kalıplı `no-restricted-imports` + dinamik import için `no-restricted-syntax`; testi `tests/lint/boundaries.test.ts`. `components/scene/SceneLoader.tsx` tek köprü dosyasıdır (henüz yok; 0C'de oluşturulur ve bu yol birebir kullanılmalıdır).
- **Kurulu olmayanlar (bilinçli, ilk kullanımda eklenecek):** yok. (`@vitest/coverage-v8` Aşama 5'te, `zustand`, `three` 0.182.0, `@types/three`, `@react-three/fiber`, `@react-three/drei` Aşama 0C/4'te, `motion` 1–2'de eklendi.)
- **Bilinen notlar:** `next/font` seçenekleri satır içi literal olmalı (değişkenle verilemez). ESLint 9.39.5 registry'de `deprecated` ve araç zincirinde dev-only `minimatch` bulgusu var (ADR-0001); jsdom 29.1.1'e sabit (Node 24.11.1). `next build` Google Fonts için internet ister.

## 3. Aşama 0C — R3F ↔ Next 16 teknik spike

**Amaç:** "Canvas yalnız `/`'te yüklenir; iç sayfalarda three hiç inmez; kalıcı Canvas gezinmede korunur" kararını **kanıtla**; CSP/prefetch risklerini ölç. (**Tamamlandı, Aşama 4 içinde:** spike kodu silindi; aşağıdaki §3.2–3.4 tarihsel plandır, güncel karar ve ölçümler ADR-0002/0003/0005 ve `docs/spikes/0001-r3f-next.md`'dedir.) 0C sonunda (0B tamamlandıysa) `three-specialist`, `a11y-perf-auditor`, `security-reviewer` ajanlarıyla denetim yapılır.

### 3.1 Ek bağımlılıklar (gerekçeli)

`three@0.182.0` (tam; **0.187.0 değil**: r183+ `THREE.Clock` kullanımdan kaldırma uyarısı yazar ve R3F 9.8.2 hâlâ `Clock` kullanır, bkz. ADR-0002), `@types/three@0.182.0`, `@react-three/fiber@9.8.2`, `@react-three/drei@10.7.9` (spike `Html` ve `PerformanceMonitor` kullanır → peer uyumu erkenden kanıtlanır), `zustand@5.0.16` (sahne durum deposu). `transpilePackages: ['three']` yalnızca gerekirse. Kurulumdan önce sürümler `npm view` ile yeniden doğrulanır; `ERESOLVE` = dur ve raporla.

### 3.2 Spike mimarisi (ADR-0002)

- `src/components/scene/SceneHost.tsx` (client) **kök layout'ta**; `usePathname()` ile yalnız `/` ziyaret edilince `SceneLoader`'ı render eder. `SceneLoader` (`src/components/scene/SceneLoader.tsx`) = `next/dynamic(() => import('@/three/SceneRoot'), { ssr: false })` — **tek köprü dosyası**; `src/components` içinde three'ye bu dışında erişim yok.
- `src/store/scene.ts`: `status: 'unloaded' | 'loading' | 'ready' | 'failed'`, `hasEnteredSquare`.
- `SceneRoot` (spike'ta `SpikeScene`: dönen küp): `<Canvas>`, `PerformanceMonitor`; `frameloop`: pathname `/` ise `always`, değilse **`never`**; kapsayıcı iç sayfada gizli (**`visibility:hidden` + `inert` + `aria-hidden`; `display:none` değil**, bkz. ADR-0002); `webglcontextlost/restored` dinleyicileri. Tüm değerler (DPR sınırı, hız, kamera) `src/config/scene.ts`'te (kural 4).
- Yüklenirken `/` üzerinde basit yükleme durumu; `failed` → 2D yedek (gerçek tasarım Aşama 4/9).
- **Prefetch güvenliği:** iç sayfalardaki `/` bağlantıları (ör. "Meydana Dön") varsayılan olarak `prefetch={false}`; Next'in prefetch'i three chunk'ını çekiyorsa test yakalar. **Idle prefetch kararı (Aşama 7): yok, ölçüm ADR-0010'da.**
- **GPU belleği:** Canvas iç sayfalarda gizliyken de WebGL bağlamını tutar. Boşta dispose kararı Aşama 7/9'a ertelenir; ölçüm bu spike'tan gelir.

### 3.3 Chunk izolasyonunu kanıtlama (çapraz platform, Node)

`scripts/find-three-chunks.mjs`: `.next/static/chunks/*.js` içinde three imzası (ör. `WebGLRenderer`) taşıyan dosyaları bulur, listeyi `.next/three-chunks.json`'a yazar (Playwright `test-results/`'i her çalıştırmada siler). E2E bu listeyi okur.

### 3.4 Spike E2E testleri (production build'e karşı)

1. **Direkt `/cv` aç:** ağ istekleri ve HTML `<link rel=preload/prefetch>` içinde three-chunk listesinden **hiçbiri yok**; `canvas` yok; WebGL bağlamı yaratılmadı.
2. **`/cv` açıkken "Meydana Dön" bağlantısı görünür / üzerine gelinir / sayfa kaydırılır:** yine three chunk'ı istenmez (prefetch kanıtı).
3. **Direkt `/` aç:** three chunk'ı yüklenir, `canvas` var, `getContext('webgl2')` boş değil, kare sayacı artıyor.
4. **`/cv` → `/` (yumuşak gezinme):** chunk o anda yüklenir, yükleme durumu görünür, hydration uyarısı yok.
5. **`/` → `/cv` → `/`:** aynı `<canvas>` düğümü ve örnek kimliği korunur, **iç sayfada kare sayacı donar** (`frameloop="never"`), dönüşte devam eder; bağlam kaybı yok.
6. `webglcontextlost` simülasyonu → geri yükleme.
7. axe: `/` ve `/cv`; güvenlik başlıkları; aynı smoke `Pixel 5` projesinde.
8. Elle (rapora yazılır): StrictMode çift mount sızıntısı; dev (Turbopack) ve `next build && next start` ikisi.

### 3.5 Ölçümler (eşik koymadan kayda; bütçeler Aşama 10'da)

`/cv` ve `/` "First Load JS", three chunk'ı (gzip), `/`'te canvas'a kadar süre, build süresi. **`/cv` First Load JS = "iç sayfa tabanı" referansı.**

### 3.6 Çıktılar

`docs/adr/0002` (Canvas yaşam döngüsü), `0003` (3D↔2D durum makinesi; Mimari › Durum makinesi tablosu donar, kod Aşama 6'da; **Aşama 9'da kasıtlı olarak değişti:** çıkış sırasındaki yürüme istekleri `queued` + `QUEUE_REQUEST` ile sıraya alınır, bkz. ADR-0003 ve ADR-0010 "Ek (Aşama 9)"), `0005` (CSP/başlık kararı; Report-Only sonuçlarına göre), `docs/spikes/0001-r3f-next.md` (ölçümler + bulgular). CI'a chunk betiği eklenir.

### 3.7 Aşama 0C kabul kriterleri

**C1** Tüm spike E2E'leri yeşil · **C2** Direkt `/cv` ve her iç sayfada three/R3F/drei içeren hiçbir chunk istenmiyor ve HTML'de preload/prefetch edilmiyor (ağ + build-çıktısı testiyle kanıtlı); Canvas yalnızca `/`'te yüklenir; iç sayfalarda `frameloop="never"` · **C3** Kalıcı Canvas: gezinmede düğüm/bağlam yeniden oluşmuyor · **C4** `next start` altında WebGL2 render · **C5** CSP/başlık kararı ADR-0005'te · **C6** ADR-0002/0003/0005 + spike raporu yazılı · **C7** `npm run check` + `test:e2e` temiz, commit atıldı.

### 3.8 Başarısızlık senaryoları

| Senaryo                                  | Yol                                                                                                                                                                   |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prefetch three chunk'ını çekiyor         | İç sayfalardaki `/` bağlantılarında `prefetch={false}` (varsayılan); gerekirse köprüyü koşullu import ile geciktir                                                    |
| Kalıcı Canvas gezinmede yeniden oluşuyor | `SceneHost`'u tek client provider + sabit `key`; olmazsa `(square)` grubunda tutup dönüşte yeniden başlatma (durum store'da) — ADR-0002 revize, Aşama 4–7 güncellenir |
| R3F/three production hatası              | `transpilePackages`, `three` sürüm sabitleme, dynamic import biçimi                                                                                                   |
| Headless WebGL yok                       | `launchOptions.args` ANGLE/SwiftShader; olmazsa WebGL testleri GPU'lu ortama                                                                                          |
| TS 6.0.3 / ESLint 9 sorunu               | TS 5.9.3; ESLint 9 sabit                                                                                                                                              |

## 4. Mimari

### 4.1 İlkeler

1. **Rota = gerçek kaynak.** İç sayfalar SSR/statik HTML; three yalnız `/`'te (Aşama 10'dan beri ayrıca: ziyaretçi bir iç sayfada "Odayı gez" derse; iç sayfa kendi başına three istemez, ADR-0013).
2. **Canvas yaşam döngüsü (ADR-0002):** kök layout'taki `SceneHost`, `/` ilk ziyaret edilince Canvas'ı lazy yükler; sonra kalıcı; iç sayfalarda gizli + `frameloop="never"`. Direkt iç sayfa girişi hiç 3D yüklemez. Meydana dönüşte (`/`) yüklü değilse yükleme durumu gösterilir.
3. **İç mekân arka planları statik `.webp`** (`public/images/interiors/{about,cv,posts,contact}.webp`; Aşama 2'de gradyan `.jpg` yer tutucular, Aşama 8'de `npm run images:interiors` ile kodla üretilmiş odalar; `next/image` + blur placeholder; aynı adla dosya konarak değiştirilebilir); `<InteriorBackdrop>` tek arayüz. İç sayfalarda 3D yok; odası olan ev (Aşama 10: CV) aynı sayfayı gezilebilir oda olarak da gösterebilir, sayfa görünümü her zaman yedektir (ADR-0013).
4. **Saf mantık / render ayrımı:** durum makinesi (`src/store/navigation`), ızgara+A\*, hareket (`src/three/navigation`) saf TS ve Vitest ile test edilir.
5. **Erişilebilirlik 3D'ye bağımlı değil:** alt çubuk gerçek `<a>`; klavye ile yürüme; ev etiketleri odaklanılabilir (drei `Html` **değil**: dev'de StrictMode hatası verir ve `next/link` bağlamı yoktur, bkz. ADR-0002; kendi DOM katmanımız veya düz `<a>` + store eylemi).
6. **Progressive enhancement:** WebGL2 yok / reduced-motion / `failed` → 2D meydan menüsü.
7. İçerik Zod şemalı (CV, hakkımda); yazılar repo içi MDX.

### 4.2 Klasör yapısı ve modül sınırları (ADR-0004)

```
src/
  app/             # rotalar; kompozisyon katmanı (her şeyi import edebilir)
    layout.tsx  (square)/  (interior)/{hakkimda,cv,paylasimlar[/slug],iletisim}/  (dev)/design-system/
    not-found.tsx error.tsx sitemap.ts robots.ts manifest.ts opengraph-image.tsx proxy.ts
  components/      # UI (React/DOM). three'yi import EDEMEZ (tek istisna: components/scene/SceneLoader.tsx)
  three/           # 3D (three/R3F/drei). components'i import EDEMEZ
    world/ houses/ props/ character/ camera/ input/ navigation/ lighting/ quality/ …
  config/          # sabitler: site, routes, scene (kamera/hız/süre/DPR), world (ev konumları), quality, env
  store/           # Zustand + saf durum makineleri (navigation/, scene.ts, settings.ts)
  content/         # cv.ts, about.ts, posts/*.mdx, schema.ts (Zod)
  lib/             # saf yardımcılar (React/three'ye bağımlı değil)
  styles/
scripts/           # Node (.mjs): find-three-chunks (0C), render-interiors (Aşama 8)
e2e/  docs/  public/{images/interiors,models,textures}
```

**ESLint sınırları:** `components → three` yasak (override: yalnız `SceneLoader.tsx` → `@/three/<entry>` dinamik import) · `three → components` yasak · `three`, `three/*`, `@react-three/*` import'u `src/three/**` dışında yasak · `config|store|content|lib → components|three|app` yasak; `three` ve `components` ikisi de `config|store|content|lib` kullanabilir. Lint ilk savunma; **asıl garanti build çıktısı testidir** (0C).

### 4.3 Rotalar

`/`, `/hakkimda`, `/cv`, `/paylasimlar`, `/paylasimlar/[slug]`, `/iletisim` (Türkçe ASCII slug; statik üretim). Form: Route Handler `POST /api/contact` (Aşama 3'te Server Action yerine seçildi, bkz. ADR-0007).

### 4.4 3D ↔ 2D durum makinesi (ADR-0003 taslağı; Aşama 6'da kodlanır)

```
                       WEBGL_UNSUPPORTED / REDUCED_MOTION / SCENE_LOAD_FAILED
              ┌─────────────────────────────────────────────────────────────┐
              ▼                                                             │
          fallback2D                                                         │
 route="/"  ──▶ booting(scene: unloaded→loading) ──SCENE_READY──▶ square.idle ◀─────── ARRIVED_BACK ──┐
                                      ▲   CLICK_GROUND / KEY_MOVE │   ▲ PATH_CANCELLED             │
 direkt iç sayfa girişi:              │                           ▼   │                      transition.exit
 interior(houseId) (scene: unloaded)  │                     square.walking(path,target)            ▲
        │  NAV_TO_SQUARE ─────────────┘                           │ ARRIVED(houseId)               │ BACK/popstate
        │                                                         ▼                                │
        │                                                   square.arriving ──DOOR_OPENED──▶ transition.enter(houseId)
        └◀───────────────────────── ROUTE_CHANGED(/cv…) ◀──────────────────────────────────────────┘
```

- Olaylar: `CLICK_GROUND`, `KEY_MOVE`, `NAV_CLICKED(houseId)`, `ARRIVED`, `DOOR_OPENED`, `ROUTE_CHANGED`, `BACK`, `SCENE_READY`, `SCENE_LOAD_FAILED`, `WEBGL_CONTEXT_LOST`, `REDUCED_MOTION_CHANGED`.
- İç sayfada makine `interior(houseId)`; sahne duraklatılmış (`frameloop="never"`). Geçiş orkestrasyonu makinede (çıkış animasyonu → sonra `router.push`); App Router route-exit animasyonlarına dayanılmaz.
- Kalıcı veri: son girilen ev (kapıda doğma), kalite katmanı, ayarlar. Karakter konumu 60 Hz değişir → store'da değil, ref'te.

### 4.5 Güvenlik · erişilebilirlik · performans

- **Güvenlik:** Zod doğrulama, honeypot + süre tuzağı + rate limit, e-posta başlık enjeksiyonu önlemi, gizli anahtarlar yalnız sunucu env'inde (Aşama 3'te `server-only`), HSTS/CSP vb. başlıklar, MDX yalnız yerel, `dangerouslySetInnerHTML` yok, `npm audit` CI'da. Nonce'lu CSP dinamik render gerektirir (resmi doküman) → kararı ADR-0005.
- **Erişilebilirlik (WCAG 2.2 AA):** mavi `#1E3ABA` koyu zeminde ≈2.1:1 → **metin rengi olamaz** (dolgu/kenarlık/odak halkası); amber ≈8.7:1, yeşil ≈7.4:1 ✔; cam panellere scrim; `%` çubukları `<meter>` + metin; `lang="tr"`, CSS `uppercase` yok (İ/ı), fontlar `latin-ext`.
- **Performans:** iç sayfalar three'siz → hafif; LCP < 2.5 s hedefi; 3D chunk lazy; masaüstü 60 fps, mobil ≥ 30 fps; instancing/geometri birleştirme; harici model yok varsayılan; bütçeler Aşama 10'da 0C ölçümleriyle sabitlenir.

## 5. Aşama 1–12 (her biri öncesinde ayrıntılı plan + onay)

| Aşama                         | İçerik                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Çıkış kriteri                                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **1 Tasarım sistemi**         | `@theme` token'ları (palet, Playfair/Inter), UI primitifleri (Button 3 tip, IconButton, GlassPanel, ParchmentPanel, SectionHeading, Field/Input/Select/Textarea, SkillMeter, …), kontrast denetimi, dev-only `/design-system` sayfası (`(dev)`, prod'da 404; `styleguide` adı `design-system` oldu). **ParchmentPanel ve SectionHeading Aşama 2'ye ertelendi** (Aşama 1 isteğinde yoktu; parşömen üstü açık Input için `tone` varyantı da o zaman); `motion` ilk kullanımda eklenir                                                                                                                                                                                                      | Primitifler tüm durumlarıyla, axe temiz, kontrast raporu                                          |
| **2 2D sayfalar**             | `InteriorShell`, yan menü / üst menü / mobil alt sekme, 4 sayfa (yer tutucu içerik), **mobile-first**, `InteriorBackdrop` gradyan placeholder                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 4 sayfa 3 kırılımda doğru, klavye ile gezilebilir, **her iç sayfada three yok (bundle testi)**    |
| **3 İçerik / iletişim**       | Zod'lu içerik, MDX yazılar + detay, CV indirme, form (Route Handler `/api/contact`, rate limit, honeypot, e-posta, `server-only` env), hata/başarı durumları, KVKK notu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Form e2e, gerçek içerik yerinde                                                                   |
| **4 3D sahne**                | **Yapıldı (blockout, 0C dahil):** kalıcı Canvas + köprü + izolasyon kanıtı, prosedürel meydan (`src/three/builders`, `config/world.ts` kapı noktaları), CC0 dokular, sıcak ışık/sis/gökyüzü/deniz, kamera rig'i, fallback2D, spike silindi. **Aşama 5'e kaydı:** ızgara + A\* (`src/three/navigation`) test-first, `@vitest/coverage-v8` + eşik ≥ %90 (engel verisi `config/world.ts` `OBSTACLES`'ta hazır)                                                                                                                                                                                                                                                                              | Greybox 60 fps, yol bulma testleri yeşil                                                          |
| **5 Hareket**                 | Karakter (greybox → prosedürel low-poly + idle/walk), yol izleme (**saf hareket mantığı test-first**), takip kamerası, çarpışma; tüm hız/süre/kamera değerleri `config`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Karakter hedefe pürüzsüz varıyor, birim testler yeşil                                             |
| **6 Etkileşim**               | **Yapıldı (ADR-0009; klavyeyle serbest yürüme ve Ayarlar ⚙ kapsam dışı kaldı):** **Aşama 5'ten devir:** klavye/dokunma yolu ve "Sağ tık" ipucu gerçek DOM metni, uzun basış kararı (ADR-0008). Sağ tık (birincil) + sol tık + klavye + dokunma, `contextmenu` yalnız canvas'ta, **durum makinesi test-first (`src/store/navigation`)**, HouseLabel (drei `Html` değil: kendi DOM katmanı/gerçek `<a>`, ADR-0002), alt çubuk → yürü, "Sağ tık" ipucu, Ayarlar (⚙)                                                                                                                                                                                                                         | Greybox'ta tam oynanabilir, makine tüm geçişleri kapsıyor                                         |
| **7 Geçişler**                | **Yapıldı (ADR-0010).** Kapı → kamera → geçiş → `router.push` (makinede), geri dönüş (kapıda doğma), popstate, reduced-motion, yükleme overlay'i. **Karar: idle prefetch, Canvas dispose/bellek**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Her yön e2e, geri/ileri tutarlı                                                                   |
| **8 Görsel cila**             | Greybox → sanat (sanat yönü onayı sonrası): HouseKit malzemeleri/prop'lar, su/gökyüzü/dağ/kale/gemi, karakter görünümü, ambient (dalga, bayrak, duman, kuş, fener), post-processing (yüksek katman). **İç mekân `.webp` üretimi:** Node betiği (`scripts/render-interiors.mjs`; `tools/interiors` altında bağımsız Vite harness'inde prosedürel oda → Playwright ekran görüntüsü → sharp ile webp) → `public/images/interiors/{about,cv,posts,contact}.webp`; placeholder gradyanın yerine geçer. Üçüncü taraf varlık varsa `LICENSES.md`                                                                                                                                                | Konsepte atmosfer yakınlığı (onayınla), bütçe içinde                                              |
| **9 Mobil / erişilebilirlik** | Gerçek cihaz, ekran okuyucu, klavye ile meydan, reduced-motion, kontrast, düşük güç, context-lost                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | WCAG 2.2 AA denetimi, mobilde ≥ 30 fps                                                            |
| **10 Gezilebilir ev içi**     | **Yapıldı (ADR-0013).** 10A: gerçek CV içeriği (şema: profil, gruplanmış yetenekler, ilgi alanları, iletişim). 10B: aynı tuvalde gezilebilir oda (CV evi): meydan gizlenir ama sökülmez, oda makinesi (`store/room`), dikdörtgen yürüme alanı + oda ızgarası, oda kamerası, tıkla/dokun-yürü, araç çubuğu (klavye yolu) ve duyurular. 10C: perde (özet dokusu) + panel (aynı sayfa içeriği, modal), CV eşyaları, doğrudan ziyarette "Odayı gez". Diğer üç ev 2D kalır; oda eklemek `INTERIOR_ROOMS`'a veri eklemektir. 10D (ADR-0014): birinci şahıs görünüm, WASD ve sürükleyerek bakma, kapalı oda (tavan, kapılı ön duvar), duvara yansıyan tam CV (iletişim dahil), panel kaldırıldı | Kapıdan odaya ve geri her yön e2e; klavyeyle tam kullanılabilir; doğrudan iç sayfa three indirmez |
| **11 Performans / SEO**       | Bundle bütçeleri, Lighthouse CI, sitemap/robots/OG/JSON-LD, nihai CSP, analitik kararı                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Hedefler sağlanıyor                                                                               |
| **12 Test / yayın**           | E2E tamamlama, minimum görsel regresyon, güvenlik gözden geçirme, deploy (Vercel), izleme, geri alma                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Canlı, kontrol listesi tamam                                                                      |

Erişilebilirlik ve performans bütçesi **her aşamanın bitiş kriteridir** (CLAUDE.md madde 5); 9 ve 10 sertleştirme turlarıdır.

## 6. Varsayılan kararlar (kabul edildi)

| Konu                                                                                         | Varsayılan                                                                                                                     |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Navigasyon tutarsızlığı (02'de üst menü, 03–05'te yan menü; meydan çubuğunda "Hakkımda" yok) | Masaüstü sol kenar menü, mobil alt sekme çubuğu; meydan çubuğu = Ana Sayfa + 4 sayfa                                           |
| Mavi `#1E3ABA` rolü                                                                          | Dolgu / odak halkası / vurgu zemini; metin değil                                                                               |
| Ayarlar (⚙)                                                                                  | Ses (v1'de ses yok), grafik kalitesi, hareketi azalt, kontrol ipuçları                                                         |
| Kamera                                                                                       | Sabit açılı takip, sınırlı zoom, döndürme yok                                                                                  |
| Alt çubuk tıklaması                                                                          | Karakter eve yürür (atlanabilir); reduced-motion'da anında                                                                     |
| Hosting / analitik                                                                           | Vercel; analitik yok (KVKK)                                                                                                    |
| Paylaşımlar                                                                                  | `/paylasimlar/[slug]`, repo içi MDX                                                                                            |
| İçerik                                                                                       | Yer tutucu içerikle ilerlenir; gerçek metin/foto/CV PDF/kapaklar Aşama 3'ten önce gerekir; `%` çubukları korunur ama `<meter>` |
| İletişim                                                                                     | Resend + honeypot + rate limit; Konu: Genel, İş teklifi, İşbirliği, Diğer                                                      |
| "Daha Fazla", bayrak metni                                                                   | Bayrak dekor, "Daha Fazla" genişleyen içerik                                                                                   |
| Marka                                                                                        | Pusula ve imza SVG'yi ben çizerim                                                                                              |
| Karakter                                                                                     | Prosedürel insansı, harici model yok                                                                                           |
| Mobil                                                                                        | Dokun-yürü + alt çubuk, joystick yok                                                                                           |
| Tarayıcı                                                                                     | Son 2 evergreen sürüm, WebGL2; yoksa 2D yedek                                                                                  |
| Docs dili / `src/lib`                                                                        | Docs Türkçe; `src/lib` saf yardımcılar için                                                                                    |

## 7. Riskler

| Risk                                                           | Etki              | Önlem                                                                               |
| -------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------- |
| Next'in `<Link>` prefetch'i three chunk'ını iç sayfada indirir | Yüksek            | `prefetch={false}` varsayılan; 0C'de ağ testiyle kanıt; karar Aşama 7               |
| Kalıcı Canvas'ın gezinmede yeniden oluşması                    | Yüksek            | 0C spike (en erken test), yedek strateji (0C › Başarısızlık senaryoları)            |
| Canvas iç sayfada gizliyken GPU belleği tutar                  | Orta              | 0C ölçümü; dispose kararı Aşama 7/9                                                 |
| R3F 9 + Next 16 + React 19.3 production uyumu                  | Yüksek            | 0C smoke + peer kilidi (`npm ci`, ERESOLVE'da dur)                                  |
| Prosedürel low-poly ↔ AI konsept görsel farkı                  | Yüksek (beklenti) | Aşama 8 başında sanat yönü onayı; greybox → sanat                                   |
| Kod üretimli iç mekân `.webp`'lerinin kalitesi / LCP           | Orta              | Aşama 8'de `next/image` + `priority`, boyut/kalite denemeleri, gradyan yedek        |
| Mobil GPU/bellek (iOS Safari)                                  | Yüksek            | Kalite katmanları, DPR sınırı, context-lost kurtarma                                |
| 3D erişilebilirliği                                            | Yüksek            | Gerçek `<a>` nav, klavye yürüme, 2D yedek                                           |
| Kamera/hareket "hissi"                                         | Orta              | Aşama 4–6'da greybox'ta erken oynanabilir prototip, saf TS testler                  |
| Sağ tık: bağlam menüsü, Mac ctrl-click, trackpad               | Orta              | `contextmenu` yalnız canvas'ta; sol tık da yürütür                                  |
| CSP ↔ statik üretim                                            | Orta              | ADR-0005 (0C)                                                                       |
| TS 7 / ESLint 10 ekosistemi                                    | Orta              | TS 6.0.3 (yedek 5.9.3); ESLint 9.39.5 kilitli ama registry'de deprecated (ADR-0001) |
| Form kötüye kullanımı + KVKK                                   | Orta              | Rate limit, honeypot, veri saklamama, gizlilik notu                                 |
