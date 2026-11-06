# ADR-0002: Kalıcı Canvas yaşam döngüsü ve three izolasyonu

- **Durum:** Kabul edildi (Aşama 0C, Aşama 4 içinde yapıldı, 2026-11-05). Ölçümler: `docs/spikes/0001-r3f-next.md`.

## Bağlam

Meydan (`/`) 3D, dört iç sayfa düz HTML/MDX. Hedef: iç sayfalar **hiçbir koşulda** three.js indirmesin; meydana dönüldüğünde Canvas yeniden kurulmasın; WebGL yoksa site yine kullanılabilsin.

## Karar

- **`components/scene/SceneHost.tsx`** kök layout'ta (`<SkipLink/>`'ten sonra, `{children}`'dan önce). Sunucu çıktısı ve ilk istemci render'ı boştur (hidrasyon güvenli). `usePathname() === "/"` ilk kez doğru olunca ve `lib/webgl.ts` WebGL2 yoklaması geçince `SceneLoader` mount edilir; sonra Canvas kalıcıdır. `app/layout.tsx` three'den hiçbir şey import etmez.
- **`components/scene/SceneLoader.tsx`** tek köprüdür: `next/dynamic(() => import("@/three/SceneRoot"), { ssr: false })`. three, `@react-three/fiber` ve `@react-three/drei` bu import'un kapsamındadır; üretim build'inde **tek ayrı chunk** olur (`scripts/find-three-chunks.mjs`).
- **Görünürlük:** `/` dışında kapsayıcı `visibility:hidden` + `pointer-events:none` + `inert` + `aria-hidden` olur; **`display:none` kullanılmaz** (canvas 0×0'a küçülür, kamera `aspect` NaN olur, dönüşte yeniden boyutlanma ve tampon yeniden tahsisi olur). PLAN §3.2'deki "`hidden`" ifadesi bu yüzden değişti.
- **Render kapısı:** `frameloop = "always"` yalnız `/` açıkken, sekme görünürken ve WebGL bağlamı kayıp değilken; aksi halde `"never"`. `delta` 0.1 sn ile kırpılır. Animasyon zamanı kendi biriken sayacımızdır: R3F `setFrameloop`, `clock.elapsedTime`'ı sıfırlar (deniz/tekne "zıplar").
- **three ↔ DOM iletişimi:** `store/scene.ts` (Zustand): `status` (`unloaded|loading|ready|failed|unsupported`), `progress`, `hasEnteredSquare`, `contextLost`, `quality`. `src/three` yazar (`ProgressBridge`, `ReadySignal`, `ContextLossGuard`), `components` okur (`LoadingOverlay`, `SceneFallback`). drei yalnız `src/three`'de kalır. `ReadySignal`, hazır olmayı Suspense sonrası 2 kare ile bildirir (`useProgress` hiçbir şey yüklenmezse 0'da kalır, tek başına yetmez).
- **Hata/yedek:** `SceneErrorBoundary` (chunk indirilemedi, renderer başlamadı, çizim hatası) ve bağlam kaybında zaman aşımı → `failed`; WebGL2 yoksa `unsupported` ve three hiç istenmez. İkisinde de `/` sayfasında 2D menü (`SceneFallback`) görünür. `failIfMajorPerformanceCaveat` kapalıdır (yazılım render'ı "desteklenmiyor" sayılmaz; `PerformanceMonitor` kaliteyi düşürür).
- **Üretimde salt-okunur `window.__scene`** `{frames, frameloop, contextLosses, player, zoom}`: e2e testlerinin kare sayacı, bağlam kaybı, karakter konumu/hedefi ve kamera uzaklığını görmesi için; hassas veri yoktur (`player` Aşama 5'te eklendi).
- **Prefetch:** iç sayfalardaki `/` bağlantıları (`Meydana Dön`, yedek menü) `prefetch={false}`. Gerekçe: Next'in prefetch'i three'yi çekmese bile (ölçüldü: çekmiyor) meydan sayfasının kendi paketini boşuna indirir. **İdle prefetch kararı (Aşama 7, ölçümle): yok;** `preloadScene()` yalnız "Meydana Dön" tıklamasında çağrılır (ADR-0010).
- **GPU belleği:** Canvas iç sayfalarda gizliyken de WebGL bağlamını ve kaynaklarını tutar. Boşta dispose kararı Aşama 7/9'a bırakıldı (8 gidiş-dönüşte JS yığını +1 MB, canvas sayısı 1, bağlam kaybı 0).

## Kanıt

`e2e/three-isolation.spec.ts` (üretim build'i, iki proje) ve `scripts/find-three-chunks.mjs` (CI):

- Sahne kümesi, "WebGL varken `/`" ile "WebGL yokken `/`" JS farkıdır; üç chunk'ı içerir (testin anlamlı olması için doğrulanır).
- Her iç sayfa doğrudan açıldığında, menü bağlantıları üzerine gelinip sayfa kaydırıldığında ve 5 sn beklendiğinde sahne kümesinden **sıfır** istek yapılır; teslim edilen HTML'de chunk adı ve `<canvas>` yoktur.
- Derlenen 14 sayfanın hiçbiri three chunk'ına referans vermez.
- `/cv → / → geri → ileri`: aynı `<canvas>` düğümü, iç sayfada kare sayacı donar, dönüşte sürer. Sekme gizlenince render durur. Bağlam kaybı → duraklar, restore → sürer, geri gelmezse 2D menü.

## Bağımlılıklar (CLAUDE.md #8)

| Paket                | Sürüm                                 | Neden                                                                                                                                                                                                                                                                                                                                                             |
| -------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `three`              | **0.182.0** (PLAN'daki 0.187.0 değil) | three r183'ten beri `THREE.Clock`'u kullanımdan kaldırıp konsola uyarı yazıyor; `@react-three/fiber` 9.8.2 hâlâ `Clock` kullanıyor, bu da her açılışta konsol uyarısı ve smoke testinde hata demek. 0.182.0 uyarısızdır. R3F 9'un `three >=0.156` peer'ı sağlanır. Dependabot'ta `three`/`@types/three` için `>=0.183` yok sayılır; R3F güncelleyince kaldırılır. |
| `@types/three`       | 0.182.0                               | three ile aynı sürüm.                                                                                                                                                                                                                                                                                                                                             |
| `@react-three/fiber` | 9.8.2                                 | React 19 için R3F (`react >=19 <19.4` ✔ 19.3.1).                                                                                                                                                                                                                                                                                                                  |
| `@react-three/drei`  | 10.7.9                                | `useProgress`, `PerformanceMonitor`, `useTexture`. CDN'e giden `Environment` preset'leri, `Text` fontu ve Draco/KTX2 varsayılan yolları kullanılmaz (CSP `connect-src 'self'`).                                                                                                                                                                                   |
| `zustand`            | 5.0.16                                | `store/scene.ts`, `store/navigation.ts`.                                                                                                                                                                                                                                                                                                                          |

`npm audit --omit=dev` temiz. drei'nin `stats-gl` bağımlılığı kendi (iç içe) three 0.170 kopyasını getirir; **import edilmediği için pakete girmez** (CI `find-three-chunks` tek three chunk'ı ister).

## Bilinen sınırlar

- **drei `Html` + StrictMode:** geliştirmede (yalnız dev) `Html` konsola "Attempted to synchronously unmount a root while React was already rendering" hatası yazar (Html kendi `createRoot`'unu StrictMode'da cleanup sırasında kapatır). Spike'ta doğrulandı: `Html` kaldırılınca hata yok. Üretimde görülmez. Aşama 6'da ev etiketleri `Html` yerine kendi DOM katmanımızla (3B → ekran izdüşümü) ya da düz `<a>` ile yapılacak; ayrıca `Html` içinde `next/link` bağlamı da olmaz.
- Headless CI'daki yazılım GL sürücüsü konsola "GL Driver Message … ReadPixels" uyarıları yazar; e2e bu satırları yok sayar (bizim kodumuzdan gelmez).
