# Spike 0001: R3F ↔ Next 16 (Aşama 0C)

Tarih: 2026-11-05 · Ortam: Windows 10, Node 24.11.1, Chromium (Playwright 1.64.1, yazılım GL: SwiftShader), `next build` + `next start` (üretim), Next 16.4.4 (Turbopack), React 19.3.1, three 0.182.0, @react-three/fiber 9.8.2, drei 10.7.9, zustand 5.0.16.

Betikler: `npm run check:three-chunks` (`scripts/find-three-chunks.mjs`), `node scripts/measure-three-isolation.mjs` (aşağıdaki tabloları üretir), testler `e2e/three-isolation.spec.ts`. Kararlar: ADR-0002, 0003, 0005.

## Sonuç (C1–C7, PLAN §3.7)

| #   | Kriter                                                                                                                      | Sonuç                                                                                                                                          |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | Tüm spike e2e testleri yeşil                                                                                                | ✔ `three-isolation` (Desktop Chrome + Pixel 5) ve smoke: spike aşamasında 92 test; Aşama 4 sonunda tüm e2e paketi **174 test** geçti           |
| C2  | Her iç sayfada sahne chunk'ı istenmiyor, HTML'de preload/prefetch yok; Canvas yalnız `/`'te; iç sayfada `frameloop="never"` | ✔ doğrudan açılış, menü üzerine gelme, kaydırma, 5 sn bekleme: **sıfır** sahne isteği; 14 derlenmiş sayfanın hiçbiri chunk'a referans vermiyor |
| C3  | Kalıcı Canvas: gezinmede düğüm/bağlam yeniden oluşmuyor                                                                     | ✔ `/cv → / → geri → ileri`: aynı `<canvas>` (etiketle doğrulandı), 8 gidiş-dönüşte canvas 1 → 1, bağlam kaybı 0                                |
| C4  | `next start` altında WebGL2 render                                                                                          | ✔ `getContext("webgl2")` dolu, `__scene.frames` artıyor                                                                                        |
| C5  | CSP/başlık kararı                                                                                                           | ✔ ADR-0005 (değişiklik gerekmedi)                                                                                                              |
| C6  | ADR-0002/0003/0005 + rapor                                                                                                  | ✔                                                                                                                                              |
| C7  | `check` + `test:e2e` temiz, commit                                                                                          | ✔ `npm run check` ve `test:e2e` temiz, commit'ler atıldı                                                                                       |

## Ek 2: iç sayfa menü bağlantıları three chunk'ını indiriyor mu? — **Hayır**

"Sahne kümesi" = "WebGL varken `/`" ile "WebGL yokken `/`" JS farkı. Bu fark **tek chunk** (three + R3F + drei + sahne kodu); testin anlamlı olduğu, kümenin `find-three-chunks` listesindeki chunk'ı içerdiği doğrulanıyor.

| Sayfa                                | Script sayısı | Aktarılan JS | Sahne chunk isteği |
| ------------------------------------ | ------------- | ------------ | ------------------ |
| `/` (WebGL yok, sahne hiç yüklenmez) | 7             | 140.0 KB     | 0                  |
| `/` (sahne ile)                      | 8             | 375.4 KB     | 1                  |

İç sayfaların **kendi** JavaScript'i (router prefetch'i engellenerek = "iç sayfa tabanı"):

| Sayfa                             | Script | Aktarılan JS |
| --------------------------------- | ------ | ------------ |
| `/cv`                             | 10     | 176.9 KB     |
| `/hakkimda`                       | 10     | 177.8 KB     |
| `/paylasimlar`                    | 10     | 176.9 KB     |
| `/paylasimlar/yeni-bir-baslangic` | 10     | 176.9 KB     |
| `/iletisim`                       | 11     | 212.9 KB     |

Menüdeki her bağlantı üzerine gelinip sayfa kaydırıldıktan ve 5 sn beklendikten sonra (Next, görünür `<Link>`'leri prefetch eder):

| Sayfa                             | Script | Aktarılan JS | Sahne chunk isteği | Router (RSC) isteği          |
| --------------------------------- | ------ | ------------ | ------------------ | ---------------------------- |
| `/cv`                             | 13     | 224.8 KB     | **0**              | 8                            |
| `/hakkimda`                       | 13     | 224.8 KB     | **0**              | 8                            |
| `/paylasimlar`                    | 13     | 224.8 KB     | **0**              | 20 (6 kart bağlantısı dahil) |
| `/paylasimlar/yeni-bir-baslangic` | 13     | 224.8 KB     | **0**              | 8                            |
| `/iletisim`                       | 13     | 224.8 KB     | **0**              | 8                            |

Yorum: prefetch, komşu iç sayfaların kendi paketlerini (ör. iletişim formu ≈ 36 KB) çeker, **three'yi çekmez**. Nedenleri: (1) sahne `next/dynamic({ssr:false})` ile yüklenir ve yalnız `SceneHost` mount edince (yani `/` ziyaretinden sonra) istenir, yönlendirici manifestine yazılmaz; (2) `/`'e giden tek bağlantı (`Meydana Dön`) `prefetch={false}`'tur, `/` için hiç RSC isteği yapılmaz (testle doğrulandı).

## Sahne chunk'ı

- Tek chunk: **880 KB ham / 235 KB gzip** (three 0.182 + R3F + drei kullanılan kısmı + sahne). Hedeflenen ≈ 250–300 KB gzip aralığının altında. drei'nin `stats-gl` bağımlılığı iç içe three 0.170 getirir ama import edilmediği için pakete girmez (CI tek-chunk kuralı bunu denetler).
- Aşama 8'de gerçek sahne gelince bu sayı yeniden ölçülür; bütçe Aşama 10'da sabitlenir.

## Güncelleme: gerçek sahne ile (Aşama 4 sonu)

Spike küpü gerçek meydanla (ev, çeşme, liman, deniz, gökyüzü, dokular) değiştirildikten sonra tekrar ölçüldü:

- Sahne chunk'ı hâlâ **tek chunk**: **922 KB ham / 250 KB gzip** (spike: 235 KB gzip). İç sayfalarda sahne chunk'ı isteği **0** (174 e2e testi geçti, `npm run check:three-chunks` temiz).
- Dokular ≈ 540 KB (WebP), VRAM tahmini ≈ 17 MB. Sahne: **56 draw call, ≈ 17k üçgen** (bütçe 120 / 100k); mobil (low katman) ≈ 37 draw call.
- fps (production, Chromium, GTX 1650 SUPER, 1920×897, DPR 1): **≈ 144 fps** (ekran yenileme hızı; sınırı bu). Bu bir **ayrık GPU**'dur; "orta seviye dizüstü" (entegre GPU) için temsil niteliği yoktur, ayrıca ölçülmelidir.

## Diğer ölçümler

| Ölçüm                                                                 | Değer                                                                                |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `/`'te "ready"ye kadar (navigasyon başlangıcından; yazılım GL, soğuk) | ≈ 1.1 sn                                                                             |
| `next build` süresi (tüm proje, bu makine)                            | ≈ 15 sn                                                                              |
| 8 `/` ↔ iç sayfa gidiş-dönüşü                                         | canvas 1 → 1; JS yığını 7.1 MB → 8.2 MB (+1.1 MB, gezinme önbelleği); bağlam kaybı 0 |

## Bulgular

1. **three sürümü:** three r183+ `THREE.Clock` için konsola kullanımdan kaldırma uyarısı yazar; R3F 9.8.2 hâlâ `Clock` kullanır → PLAN'daki 0.187.0 yerine **0.182.0** sabitlendi, Dependabot `>=0.183` için yok sayar (ADR-0002).
2. **`display:none` tuzağı:** gizleme `visibility:hidden` + `inert` ile yapılır, `display:none` ile değil (ADR-0002).
3. **drei `Html` + StrictMode (yalnız dev):** "Attempted to synchronously unmount a root while React was already rendering" hatası; `Html` çıkarılınca kayboluyor. Üretimde yok. Aşama 6'da ev etiketleri `Html`'siz yapılacak (ADR-0002).
4. **Yazılım GL gürültüsü:** headless Chromium "GL Driver Message … ReadPixels" uyarıları yazar; e2e bunları yok sayar.
5. **Playwright `test-results/` her çalıştırmada silinir:** chunk raporu `.next/three-chunks.json`'a yazılır.
6. **CSP:** sahne yüklenirken konsolda hiçbir CSP iletisi yok; `/iletisim`'deki 7 `unsafe-eval` bilgi iletisi Zod'dan (Aşama 3), sahneden değil (ADR-0005).
7. **R3F `setFrameloop` saati sıfırlar:** animasyon kendi biriken sayaçla sürülür (`Sea`, `Boats`, `CameraRig`; spike'ta `SpikeScene`; `MAX_FRAME_DT_S`).

## Elle doğrulama

- **StrictMode çift mount (dev, Turbopack):** tek `<canvas>`, kareler artıyor; tek hata `Html` kaynaklı (yukarıda).
- **Üretim (`next start`):** konsol temiz, tek canvas, kareler artıyor.
