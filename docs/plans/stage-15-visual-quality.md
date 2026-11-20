# Aşama 15: Görsel kalite (hazır CC0 paketleriyle güzelleştirme)

## Bağlam

Sahibin isteği 2026-11-14'te ertelenmişti, 2026-11-20'de başlatıldı. Sitedeki her şey kodla çizilmiş kutu ve silindir: evler, lunapark, gym, park, bahçe, iskele, odalar, karakter. Bu yüzden site "çok basit" görünüyor.

Amaç: ücretsiz, **hesapsız ve CC0** hazır model paketlerini indirip kurmak, nesneleri bunlarla değiştirmek ya da zenginleştirmek. Bilinen eksikler de düzeltilir.

- **Sahibin talimatı:** "Her şeye evet, bana sorma."
  - Bu plan bir kez onaylanınca bütün bölümler arka arkaya yapılır. Bölüm aralarında soru sorulmaz.
  - Belirsizlik olursa makul bir varsayım yapılır ve bölümün sonuç notuna yazılır (CLAUDE.md #15).
  - Bu talimat hafızaya `feedback` olarak kaydedilir (Adım 0).
- **Düzeltme:** 12F lunaparkında hazır paket kullanılamamıştı. Uygun CC0 model yoktu, hepsi kodla çizildi. Hazır modeller ilk kez bu aşamada girer.
- **Bugünkü durum:**
  - Üçüncü taraf model yok, glTF hattı yok (`public/models/LICENSES.md` boş, ADR-0011 Karar 1).
  - En dar sınır çizim çağrısı ("çiz" komutu): lunapark görünümü 113/120.
- **Dal:** `stage-12`'den yeni `stage-15` dalı açılır. Yayındaki dal bozulmaz.
- **Dokunulmayacaklar:** `.claude/settings.json`, `docs/design/music/`.
- **Numara:**
  - Aşama 13 (performans/SEO) ve 14 (yayın) haritada kalır. Bu aşama `docs/PLAN.md` haritasına **15** olarak eklenir.
  - 12G'nin bölüm A'sı (sorunlar ve bütçe) buraya alınır, çünkü yeni modellere yer açar.
  - 12G'nin B–D bölümleri sonraya kalır: hızlı tren, çarpışan oto, balon. Kenney Coaster Kit indirileceği için tren sonra kolaylaşır.

## Paket seçimi (araştırma sonucu, 2026-11-20)

**Ana aile: Kenney.** Hepsi CC0 ve hesapsız indirilir. "Continue without donating" düğmesi `kenney.nl/download-link/<hex>` adresini çağırır; bu adres süreli, imzalı bir zip bağlantısı döndürür.

- Yeni kitler tek bir palet dokusu (`colormap.png`) kullanır. Nature ve Furniture kitlerinde renk malzemenin kendisindedir.
- İkisi de köşe rengine çevrilebilir. Böylece sahnenin düz, low-poly görünümüne uyar.

**Yardımcı aile:** KayKit (CC0, resmi GitHub zip'i) ve Tiny Treats (CC0, itch'te $0 "No thanks").

- İkisi de tek bir renk geçişi dokusu (gradient atlas) kullanır. Bu da köşe rengine çevrilebilir.

**Kullanılmayanlar:**

- **Quaternius:** sitenin yeni QAL lisansı, pakete özel "CC0" yazısıyla çelişiyor. Risk olduğu için yok.
- **CC-BY olanlar:** Poly Pizza'daki dönme dolap ve atlı karınca.
- **Poly Haven modelleri:** fotogerçekçi, sahnenin tarzına uymaz.

| Yer                              | Paket                                                                                         | Ne için                                                                                                                                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Meydan dekoru                    | Kenney **Fantasy Town Kit**                                                                   | çeşme (yaklaşık 1 000 üçgen), pazar tezgâhları, tabure, el arabası, fener, çit, çit çalısı                                                                                                                 |
| Ağaç, çalı, kaya, çiçek          | Kenney **Nature Kit**                                                                         | meşe (196 üçgen; bugünkü yuvarlak ağaç 5 000 üçgene kadar), çalı (32 üçgen), palmiye, kaya, çiçek, köprü                                                                                                   |
| Fıçı, sandık, sandıklar, gemiler | Kenney **Pirate Kit** + **Survival Kit**                                                      | fıçı, sandık, hazine sandığı, top, iskele parçaları; koydaki yelkenliler (yelken ve bayrak ayrı düğüm)                                                                                                     |
| Ada kalesi                       | Kenney **Castle Kit**                                                                         | kule, sur, kapı, bayrak                                                                                                                                                                                    |
| Motorlu tekne                    | Kenney **Watercraft Kit**                                                                     | `boat-speed-*` (156 üçgen)                                                                                                                                                                                 |
| Evler                            | Fantasy Town Kit'in duvar, çatı, pencere ve baca parçaları                                    | 4 ev parçalardan birleştirilir. Menteşeli kapı ve çapalar bugünkü gibi kalır.                                                                                                                              |
| Bahçe                            | Nature Kit + Fantasy Town çit çalıları + Tiny Treats **Pretty Park**                          | çiçek, çalı, köprü, çeşme ve döşeme süsleri                                                                                                                                                                |
| Park                             | Tiny Treats **Fun Playground** + OpenGameArt **Playground** (leonkin, CC0, GLB)               | kaydırak ve tırmanma kulesi. Salıncak ve tahterevalli ancak parçalı çıkarsa kullanılır; yoksa kodla kalır.                                                                                                 |
| Gym                              | Nature Kit palmiyeleri + CC0 dambıl (Poly Pizza CreativeTrio; lisans model başına doğrulanır) | barfiks, bench ve mekik için CC0 model yok: kodla kalır, ayrıntı eklenir                                                                                                                                   |
| Lunapark                         | Kenney **Coaster Kit**                                                                        | `stall-information` gişe olur; ayrıca `stall-food`, `stall-drinks`, `park-entrance` (giriş), bank, çöp kutusu, kuyruk bariyeri. Dolap, atlı karınca ve gemi için CC0 yok: kodla kalır ama güzelleştirilir. |
| Odalar                           | Kenney **Furniture Kit** (+ gerekirse KayKit **Furniture Bits**)                              | masa, sandalye, kitaplık, kitaplar, kanepe, lamba, saksı bitkileri, ekran, laptop, halı                                                                                                                    |
| Kedi ve köpek                    | Kenney **Cube Pets**                                                                          | yalnızca 15H'de denenir; tarzı uymazsa bugünkü hayvanlar kalır                                                                                                                                             |
| Karakter                         | KayKit **Adventurers** (Rogue / Rogue_Hooded) ya da Kenney **Mini Characters**                | yalnızca 15H'de, uygunluk denetimiyle                                                                                                                                                                      |
| Dokular                          | ambientCG / Poly Haven (CC0)                                                                  | yalnızca gerekirse (15F)                                                                                                                                                                                   |

Lisans kanıtı:

- Her paketin `License.txt` dosyası ve indirme tarihi `assets/models/<paket>/` altına kopyalanır.
- `public/models/LICENSES.md` tablosu, modeller kullanılmadan **önce** doldurulur (CLAUDE.md #14).

## Mimari: çevrimdışı "pişirilmiş GLB" + three'nin kendi GLTFLoader'ı (ADR-0021)

### 1. Pişirme (çevrimdışı, `scripts/bake-models.mjs`)

- Node ile yazılır; Windows ve macOS'ta çalışır.
- Zip'ler scratchpad'de boş, ayrı bir klasöre açılır, çünkü indirilen dosyalar güvenilmeyen veridir. Betik o klasörün dışında durur.
- Seçilen kaynak GLB/glTF'ler, palet dokusu ve `License.txt`, `assets/models/<paket>/` altına kopyalanır. Bu klasör sunulmaz, yalnızca kaynaktır; boyutu raporlanır.
- Betik GLB'yi elle ayrıştırır: JSON parça ve ikili parça. Sonra:
  - palet ya da atlas PNG'sini `sharp` ile açar (zaten devDependency'dir);
  - her köşenin UV'sinden rengi okur ve `baseColorFactor` ile çarpar;
  - sonucu `COLOR_0` olarak yazar;
  - UV, doku ve malzemeyi atar.
- **Düğüm adları korunur.** Hareketli parçalar (yelken, değirmen kanadı, salıncak oturağı, çekmece) pivot olarak kullanılabilir.
- Çıktı: `public/models/<paket>/<ad>.glb`. İçinde yalnız konum, normal, renk ve indeks bulunur.
- Betik her model için üçgen sayısını ve KB boyutunu tabloya basar. Manifestteki sınırı aşan model hata verir.
- **Manifest:** `src/config/models.ts` içinde `MODEL_MANIFEST`, Zod şemasıyla.
  - Alanlar: id, dosya, ölçek, eksen ve dönüş düzeltmesi, renk kazancı, üçgen sınırı, hangi malzeme ağına katılacağı (`flat` / `foliage` / `leaf` …) ve lisans id'si.
  - Betik aynı manifesti okur; sihirli sayı yoktur.
- **Yeni bağımlılık yok.** Draco, meshopt ve KTX2 kullanılmaz. Bu yüzden WASM gerekmez ve CSP değişmez (ADR-0005).

### 2. Çalışma anı (`src/three/models/`)

- `three/examples/jsm/loaders/GLTFLoader.js` kullanılır. three'nin parçasıdır, yeni paket değildir. Dosyalar aynı kökenden gelir, `connect-src 'self'` yeter.
- `loadModels(ids) → ModelSet`.
  - `geometryOf(id, part?)`: mevcut `geometry/attributes.ts` `prepare` kuralına uyan, indekssiz bir geometri döndürür. Alanları position, normal, sıfır uv ve color'dır.
  - Böylece model `mergeOrThrow` / `MeshBatch` ile **mevcut malzeme ağına katılır.** Model başına yeni çizim çağrısı olmaz.
  - `instantiate` ile örnekli çizim de mümkündür (ağaçlar, fıçılar).
- **Meydan modelleri** dokularla birlikte `world/useWorldResources.ts` + `worldBuildCache.ts` içinde yüklenir. URL başına sayaçlı önbellek kullanılır. Yükleme yüzdesine pay ayrılır (`LOAD_PROGRESS_SHARES`).
- **Bölge modelleri** bölgenin tembel kurulumundan önce yüklenir (`buildDistricts` / `districtContent`; yükleme bitince adımlar başlar).
- Builder sözleşmesi (`builders/contract.ts`) korunur: `(options, MaterialSet, ModelSet) => Group` saf bir fonksiyondur.
  - Testlerde `ModelSet`, diskteki GLB'den Node içinde okunur (`tests/helpers/modelSet.ts`). Böylece mevcut bütçe testleri gerçek modelle çalışır.
- `next.config.ts`'e `/models/:path*` için `Cache-Control` eklenir (`/textures` ile aynı kural).
- Hata yolu: bir model yüklenemezse o nesnenin bugünkü prosedürel hali çizilir. Sahne açılmaya devam eder ve konsola tek bir uyarı yazılır. Prosedürel builder'lar bu yüzden silinmez.
- **Kalite katmanı:** `low` katmanda ağır modellerin hafif hali ya da bugünkü prosedürel nesne kullanılır (`foliageScale` kuralı).

### 3. Bütçe kuralları (değişmez)

- Görünüm başına en çok 120 çağrı ve 160 bin üçgen.
- Ev başına en çok 4 000 üçgen ve 6 ağ.
- Bölge başına en çok 25 çağrı ve 30–45 bin üçgen.
- Oda başına en çok 40 çağrı.
- `builders.test.ts` içindeki `BUILDER_TRIANGLE_CAP` her model için güncellenir.
- İlk 3D yükü 10 MB'ın altında kalır. Hedef: modellerin toplamı en çok 1,5 MB.

## Bölümler

Her bölüm şu sırayla yapılır:

1. Bir Sonnet alt ajanı kodu yazar. Lint, typecheck ve birim testlerini kendisi çalıştırır. Commit atmaz, e2e çalıştırmaz, korunan dosyalara dokunmaz.
2. Opus diff'i gözden geçirir ve bütçeyi ölçer: `measure-scene-budget.mjs --gpu --viewpoints`, gündüz ve gece, `low`/`medium`/`high`.
3. İlgili e2e testleri çalışır: `E2E_GPU=1`, 2 worker, 3100 portu önce boşaltılır.
4. Denetçi ajanlar çalışır. Kritik bulgular düzeltilir.
5. Commit'ler atılır, plan dosyasına "X sonucu" yazılır.
6. **Sormadan** bir sonraki bölüme geçilir.

Görsel bölümlerde 1440 / 768 / 390 px, gündüz ve gece ekran görüntüleri alınır: önce ve sonra.

### Adım 0

- `stage-15` dalı açılır.
- Plan, `docs/plans/stage-15-visual-quality.md` olarak kopyalanır. `docs/PLAN.md` haritasına 15. satır eklenir.
- Hafıza:
  - yeni `feedback` notu: "sorma, kendin yap";
  - `visual-quality-later` notu güncellenir.
- Commit: `docs: plan for stage 15 (visual quality)`.

### 15A. Yer açma ve eski sorunlar

12G planındaki aynı adımlar uygulanır (`docs/plans/stage-12g-lunapark-2.md`):

- **A1 bütçe:**
  - meydanın büyük eşyası uzaktan gizlenir (`SQUARE_DETAIL.far`);
  - kedi, köpek ve güvercinler 60 m'nin ötesinde gizlenir;
  - bölge kabuğunun `planks` ağı `timber`'a katılır;
  - lunaparkın `timber` ağı `flat`'e katılır.
- **A2:** karakterin içinde durduğu bölgenin etiketi gizlenir.
- **A5:** atlı karınca kamerası binicinin görünmesi için alçalır.
- **A6:** lunapark varışı z 100'e alınır.
- **A7:** binerken değişen "Hareketi azalt" duyurulur.
- **A9:** uzak arazi z 175'e uzatılır.

Hedef: lunapark görünümü ≤ 100 çağrı, gym ≤ 105, diğerleri kötüleşmez.

Commit'ler 12G planındaki gibidir. Gişe ve gemi işleri 15E'ye geçer.

### 15B. Model hattı ve pilot

1. İndirilen Kenney zip'leri: Fantasy Town, Nature, Pirate, Survival, Castle, Watercraft, Coaster, Furniture, Cube Pets.
2. Yazılacaklar:
   - `scripts/bake-models.mjs` ve `npm run models:bake` betiği;
   - `config/models.ts` manifesti;
   - `src/three/models/` (`loadModels`, `ModelSet`, önbellek, dispose);
   - yükleme yüzdesi payı;
   - `Cache-Control` başlığı;
   - `LICENSES.md` satırları.
3. **Pilot:** meydandaki 4 bank, fıçılar ve sandık yığınları `createClutter` içinde modelle değişir. Prosedürel yol, yedek olarak kalır.
4. Testler:
   - pişirme betiği (renk örnekleme, üçgen sınırı);
   - `ModelSet` (`prepare` kuralı, birleştirme);
   - yedeğe düşme;
   - bütçe;
   - `e2e/smoke` ve `quality` testlerinde GL hatası ve CSP ihlali olmaması.
5. ADR-0021 yazılır. ADR-0011 Karar 1'e "yerini aldı" notu düşülür.
6. Commit'ler:
   - `build: bake CC0 models to vertex colours`
   - `feat: load baked models with the world`
   - `feat: model benches, barrels and crates on the square`

### 15C. Meydan

- **Ağaçlar** Nature Kit'ten gelir: meşe, çam ve servi karşılığı türler, ayrıca palmiye. Uzak orman da bunlarla çizilir.
  - Bugünkü yuvarlak ağaç 5 000 üçgen; model ağaç yaklaşık 200 üçgen. Bu üçgen kazancı ağaç sayısını artırmaya harcanır.
- **Diğer bitki ve taşlar:** çalı, çiçekli çalı ve kayalar.
- **Pazar ve dekor:** fener, saksı, çit, kuyu, çiçek tarhı ve pazar tezgâhları. Tezgâhlara Food Kit'ten mal dizilir.
- **Çeşme** Fantasy Town'ın yuvarlak çeşmesi olur. Su ağı ve fıskiyeler bugünkü shader'la kalır.
- **Koy:** yelkenliler (Pirate/Watercraft), deniz feneri ve ada kalesi (Castle Kit) değişir.
- Gizleme bayrakları (`SQUARE_DETAIL_FLAG`) ve gezinme engelleri (`NAV_SOURCE`) aynı yerlerde kalır. Bu yüzden ızgara ve kapı koridorları değişmez.
- Commit'ler `feat(square): …`, konuya göre 2–3 tane.

### 15D. Evler

- Dört ev Fantasy Town parçalarından birleştirilir: duvar, ahşap çatkı, çatı, pencere, baca, saksı.
- `HOUSE_VARIANTS` her eve ayrı bir görünüm verir.
- **Kapı:** menteşeli pivot, `anchor:door`, `doorFront`, `label`, `flag` ve `chimney` aynen kalır. Kapı koreografisi ve e2e testleri değişmez.
- Ev başına sınır 4 000 üçgen / 6 ağ.
- İç mekân `.webp` görselleri bu bölümde değişmez; odalar 15G'de ele alınır.
- Commit: `feat(houses): build the four houses from the town kit`.

### 15E. Bölgeler ve bilinen eksikler

- **Bahçe:**
  - çiçek, çalı ve çit çalılarının bir kısmı modelle değişir, köprü de değişir;
  - Pretty Park süsleri eklenir;
  - bölge sınırı en çok 45 bin üçgen.
- **Park:**
  - kaydırak, tırmanma kulesi, banklar, çöp kutuları ve lambalar modelle değişir;
  - salıncak ve tahterevalli yalnızca parçalı modelse ve pivot adları korunursa değişir;
  - düzeltmeler: kılıç tahterevallide yere, kaydırakta parmaklığa değiyor (pozda kılıç açısı); barfiks basamağı ele 5 cm uzak (`config/park/fit.ts`); kaydıraktan sonra kamera ağaç tepesinin arkasında kalıyor.
- **Gym:**
  - palmiyeler, dambıl rafı ve banklar modelle değişir;
  - kemer tabelasına yazı ve cankurtaran kulesine pencere eklenir;
  - düzeltmeler: şapka siperi bench minderine ve barfiks barına giriyor; bench press'te kollar plaka ve direğin arkasında kalıyor.
  - Miami renkleri bilerek korunur.
- **İskele:** fıçılar, sandıklar, babalar ve can simidi modelle değişir. Motorlu tekne Watercraft `boat-speed` olur; sürüş simülasyonu ve çarpışma ölçüleri değişmez.
- **Lunapark:**
  - Coaster Kit'ten giriş kapısı ve gişe gelir; gişe varıştan görünecek yere, doğuya taşınır;
  - yemek ve içecek tezgâhları, bank, çöp kutusu ve kuyruk bariyerleri eklenir; boş güney yarısı bunlarla dolar;
  - gemiye direk, iki bayrak, baş figürü ve küpeşte ampulleri eklenir (12G A3–A4);
  - tabela ve dolap ampulleri büyür ve sıklaşır.
- Commit'ler bölge başına `feat(<bölge>): …` ve `fix: …`.

### 15F. Gece ışığı

- **Işık havuzları:** iskele lambalarının ve lunapark ampul zincirlerinin altında yere düşen sahte ışık çizilir. `NightLights.tsx` desenindeki shader ile, bölge başına tek bir örnekli ağ kullanılır: +1 çağrı. Yalnız gece ve akşam çizilir.
- **Gemi ampulleri:** cam malzemesine geçer, gerçekten parlar ve `high` katmanında bloom alır.
- **Kıyı:** gece düz griden kurtulur. Kum ve iskele tahtası gece renk kazancı alır (`config/lighting.ts`).
- **Doku:** yalnızca ekran görüntüsünde zayıf kalan bir zemin olursa ambientCG'den yenisi alınır (`scripts/build-textures.mjs` ile WebP'ye çevrilir, `textures/LICENSES.md`'ye yazılır).
- Commit: `feat: night light pools on the pier and fun fair`.

### 15G. Odalar

- Yürünen dört odanın mobilyası Kenney Furniture Kit'ten gelir: masa, sandalye, kitaplık ve kitaplar, kanepe, lambalar, saksı bitkileri, bilgisayar ekranı, laptop, halı.
- Gerekirse KayKit Furniture Bits'ten koltuk ve çerçeve alınır.
- Korsan tarzı süsler kalır: dümen, küre, fener, harita ve sandık (Pirate Kit'te karşılığı varsa o kullanılır).
- Değişmeyenler: `roomLayout` çarpışma kuralları, oda bütçesi (40 çağrı), CV duvar yansıması ve Paylaşımlar ekranı.
- İç mekân `.webp` görselleri `npm run images:interiors` ile yeniden üretilir.
- Commit'ler: `feat(rooms): furniture from the CC0 furniture kit`, `chore: re-render interior pictures`.

### 15H. Karakter ve hayvanlar (en son, uygunluk denetimli)

1. **Uygunluk denetimi:** KayKit Rogue ve Kenney Mini Characters pişirilir, ölçülür, ekran görüntüsü alınır.
   - Ölçüt: kemiklerimizin 16 eklemine eşlenebilmeli (`rig.ts` `applyPose`, dinlenme pozu düzeltmesiyle).
   - Bütün duruşlar bozulmadan çalışmalı. 13 duruş var: oturma, salıncak, barfiks, bench, ata binme…
   - `config/park/fit.ts` ve `config/gym/fit.ts` testleri yeni ölçülerle geçmeli.
   - En çok 2 500 üçgen.
2. **Geçerse:** model karakter olur. Şapka ve kılıç gibi ayırt edici parçalar korunur ya da modele eklenir.
3. **Geçmezse:** prosedürel karakter kalır ama iyileştirilir: daha yumuşak gövde, yüz, ceket ayrıntısı. Hangisinin seçildiği raporlanır.
4. **Kedi ve köpek:** Cube Pets denenir. Kutu tarzı sahneye uymazsa bugünkü hayvanlar kalır.
5. Commit: `feat(character): …`.

### Aşama sonu

- Tam e2e takımı bir kez çalışır (GPU, 2+ worker).
- Bütün denetçiler çalışır: `three-specialist`, `code-reviewer`, `a11y-perf-auditor` (yük, bellek, bütçe), `ui-design-qa` (3 boyut, gündüz ve gece), `security-reviewer` (yeni statik dosyalar, başlıklar, lisans).
- Belgeler: ADR-0021 ve eklerinin tamamı, `docs/PLAN.md` ilerleme satırı, "önce / sonra" ekran görüntüleriyle kısa bir rapor (`docs/reports/stage-15-visual-quality.md`), hafıza notu.
- Birleştirme ve yayın sahibin isteğine bırakılır: commit'ler `stage-15` dalında kalır, push yapılmaz.

## Doğrulama (her bölüm)

1. `npm run check` (lint, typecheck, test, build) ve `format:check`.
2. `npm run models:bake` iki kez çalışır; çıktı birebir aynı olmalı (deterministik).
3. Bütçe ölçümü: görünüm başına ≤ 120 çağrı / 160 bin üçgen, ilk 3D yükü < 10 MB.
4. E2E: ilgili spec'ler, en sonda tam takım.
5. Playwright MCP ekran görüntüleri: önce ve sonra.
6. Konsolda GL hatası ya da CSP ihlali olmamalı.

## Varsayımlar (sahibin "sorma" talimatıyla benim kararım)

- Tek tarz ailesi Kenney'dir. KayKit ve Tiny Treats yalnızca Kenney'de karşılığı olmayan yerde kullanılır. Quaternius lisans riski yüzünden kullanılmaz.
- Dolap, atlı karınca, gemi salıncağı ve gym istasyonları için CC0 model yok. Bunlar kodla kalır ama ayrıntı ve ampul alır.
- Neon Miami renkleri ve İngilizce alet adları ("Bench press", "Monkey bar") bilerek korunur.
- Hızlı tren, çarpışan oto ve balon oyunu (12G B–D) bu aşamada yok.
- Push ve yayın yapılmaz. Sahip isteyince `main`'e birleştirilir.
