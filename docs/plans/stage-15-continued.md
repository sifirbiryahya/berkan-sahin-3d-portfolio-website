# Aşama 15 devamı: eski evler, erkeksi renkler, mobilyalı odalar, daha kaliteli bölgeler

## Bağlam

Son araştırmada şunu buldum: **15D (evler) ve 15E (bölgeler) commit'lenmemiş halde duruyor.**

- 15D'de dört ev, Kenney Fantasy Town parçalarıyla baştan dizilmişti (`createModelHouse.ts`, `houseTiles.ts`, 17 `house-*.glb`). Sahip bunu beğenmedi.
- 15E'de gym, lunapark, iskele ve fener değişiklikleri var. Bunlar evlere bağlı değil, ayrı tutulabilir.

Sahibin bugünkü istekleri (2026-11-25):

1. Evlerin dış görünüşü eski haline dönsün (HEAD'deki kodla çizilen ev). Onun dışında her şey değişebilir.
2. **Pembe yok.** Mor, lila, pastel "şeker" renkler de yok. Renkler ve tasarım erkeksi olsun.
3. Odalara gerçek mobilya ve ev içi düzen gelsin.
4. Low-poly'den biraz çıkılsın; daha kaliteli, ücretsiz hazır paketler kullanılsın.
5. Gym, bahçe, park ve lunapark çok sade. Gym gerçek bir gym kadar detaylı olsun.

Sahip "ne gerekiyorsa kullan" diyerek izin verdi ve "sorma" kuralı geçerli. Kararları ben verdim, aşağıda gerekçeleriyle yazılı.

## Ana karar: hangi paketler, nasıl "daha kaliteli"?

Araştırmanın sonucu (2026-11-25):

| Kaynak                                                  | Lisans / giriş                                                | Görünüm                            | Kullanım                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------- |
| **Poly Haven** (522 model)                              | CC0, hesapsız, resmi API (`api.polyhaven.com`)                | Gerçekçi, PBR dokulu               | **Odaların ana mobilyası**; bahçe, park ve lunapark eşyaları                      |
| **ambientCG**                                           | CC0, hesapsız                                                 | Gerçekçi zemin ve malzeme dokuları | Kauçuk gym zemini, beton, çakıl, kumaş halı, fırçalanmış metal                    |
| **Quaternius Stylized Nature MegaKit** (ücretsiz kısmı) | CC0 (paket sayfası ve indirme içindeki .txt)                  | Yumuşak, dokulu ağaç ve çalılar    | Bahçe ve parkın ağaç ve çalıları. İndirme hesapsız olmazsa Kenney ağaçları kalır. |
| Kenney (şu an kullanılan)                               | CC0                                                           | Düz low-poly                       | Mevcut meydan modelleri kalır                                                     |
| Tiny Treats Fun Playground                              | CC0                                                           | Pastel, sevimli                    | **Kullanılmaz**: "kızların hoşlanacağı" tarza giriyor                             |
| Gym ekipmanı                                            | CC0 gerçekçi gym modeli yok. Sketchfab'dakiler hesap istiyor. | —                                  | Gym, **kodla ama gerçek ölçü ve PBR malzemeyle** baştan detaylandırılır           |

**Neden Poly Haven?** Sahibin istediği "kalite" farkını gerçekten veren tek CC0 ve hesapsız kaynak bu. Modeller 2–10 bin üçgenlik, dokulu ve gerçek ölçülü: kanepe, berjer, çalışma masası, raf, TV, saat, çerçeve, saksı, piknik masası, bank, ızgara çukuru, bahçe aletleri, fıçı, kasa, fener…

### Teknik çözüm: doku atlası

**Sorun:** bugünkü hat (ADR-0021) modellerin dokusunu atıp yalnızca köşe rengi bırakıyor. Poly Haven'ın kalitesi ise dokularından geliyor. Öte yandan, her modele ayrı doku vermek her biri için ayrı bir "çiz" komutu (draw call) demek.

**Çözüm (yeni ADR-0022, "dokulu model atlası"):**

- Pişirme betiği bir gruptaki modellerin dokularını tek bir büyük resimde birleştirir. Bu resme **atlas** denir. Örneğin 2048 px'lik bir atlasta 4×4 = 16 model, her biri 512 px'lik bir karede durur.
- Her modelin UV'leri (dokunun modele nasıl yapıştığı) kendi karesine taşınır.
- Üç atlas çıkar: renk, normal (yüzey kabartması) ve ORM (pürüzlülük ve metallik).
- Sonuç: bir odadaki bütün mobilya **tek malzeme, tek çağrı** olur.
- Karelerin kenarına 16 px dolgu konur. Bu, uzaktan bakınca komşu karenin rengi sızmasın diye.
- UV'si 0–1 dışına taşan (dokuyu tekrar eden) bir model pişirmede hata verir. O model ya seçilmez ya da kendi küçük malzemesini alır.
- Ağır modeller (örneğin 25 bin üçgenlik masa lambası) çevrimdışı sadeleştirilir.
  - Bunun için **yeni bir devDependency eklenir: `meshoptimizer`**. Yalnız pişirme betiğinde çalışır, sitenin içine girmez, CSP'yi değiştirmez (CLAUDE.md #8 gerekçesi).
- Dosyalar:
  - `public/models/atlas/<grup>-{color,normal,orm}.webp` (sharp ile WebP);
  - GLB'ler konum, normal, UV ve indeks taşır;
  - yükleyici aynı `GLTFLoader` ve `TextureLoader`dır.
- `ModelSet` yeni bir `atlasMaterial(grup)` alır. Geometri `MeshBatch` ile o atlasın tek ağına katılır.
- **Kalite katmanına göre:**
  - `low` (telefon): 1024 px renk atlası, normal haritası yok, sadeleştirilmiş geometri;
  - `medium` / `high` (masaüstü): 2048 px renk atlası, 1024 px normal ve ORM.

### Bütçe değişikliği (sahibin kuralına dokunmadan)

- **Çağrı sınırı hiç değişmez:** low ≤ 120, medium/high ≤ 200.
- **Değişen yalnızca üçgen ve doku belleği** (bunları ben koymuştum, sahibin kuralı değil):

|                  | low            | medium / high |
| ---------------- | -------------- | ------------- |
| Sahne üçgeni     | 160 bin (aynı) | 400 bin       |
| Oda üçgeni       | 60 bin         | 120 bin       |
| Oda doku belleği | aynı           | 100 MB        |

- `BUDGET.triangles` ve `BUDGET.room`, `drawCalls` gibi katman başına olur. Testler ve `measure-scene-budget.mjs` buna göre güncellenir.
- Bölge başına çağrı sınırı (25) aynı kalır. Her bölgeye en çok +3 yeni malzeme girer: atlas, metal ve kauçuk/boya.

## Bölümler

İş akışı bugünküyle aynı: kodu Sonnet alt ajanı yazar; Opus gözden geçirir, ölçer, test eder ve commit atar. Bölümler arasında soru sorulmaz. Plan `docs/plans/stage-15-continued.md` olarak kopyalanır.

### 15D′. Evler eski haline, 15E temizlenip commit

1. **Evler HEAD'e döner** (araştırma ajanının çıkardığı liste):
   - Silinir: `createModelHouse.ts`, `parts/houseTiles.ts` ve testi, `parts/chimneyModel.ts`, 17 `public/models/fantasy-town-kit/house-*.glb` ve fener dışındaki `assets/models/fantasy-town-kit/*.glb` kaynakları.
   - `git checkout HEAD --` ile geri alınır: `createHouse.ts`, `parts/chimney.ts`, `parts/door.ts`, `parts/flora.ts`, `houseAo.test.ts`.
   - `buildWorld.ts:196`: `startHouse`'a giden `models` kaldırılır.
   - `config/builders.ts`: `HouseLook`, `look:` ve `HOUSE_MODEL` kaldırılır, `posts.ivyColumns` 3'ten 4'e döner.
   - `config/models.ts` ve `models.manifest.json`: `HOUSE_MODELS` ve `house-*` girdileri silinir. **Fener kalır.**
   - `LICENSES.md`: `house-*` satırları silinir.
   - `builders.test.ts`: HEAD'e döner, fener satırları yeniden eklenir.
2. **Ajanın bulduğu hatalar düzeltilir:**
   - `buildDistricts.ts:25-26`: park ve bahçe builder'larına fazladan argüman gidiyor.
   - `gym.test.ts:277`: yeni `gym:glass` ağı yüzünden ağ sayısı eskimiş.
   - Lunapark tezgâh, çöp ve kuyruk modelleri yüklenemezse engeller "görünmez duvar" oluyor. Engeller yalnızca model varken eklenir ya da prosedürel yedek çizilir.
3. Kökteki `scratch-square1.png` silinir (önceki oturumdan kalma deneme görüntüsü). `.claude/settings.json` ve `docs/design/music/` dokunulmadan bırakılır.
4. Doğrulama: ev ekran görüntüsü HEAD ile aynı olmalı (gündüz, 1440 px).
5. Commit'ler: `revert(houses): keep the procedural houses`, sonra 15E bölge başına (`feat(gym)`, `feat(lunapark)`, `feat(pier)`, `fix: …`).

### 15P. Erkeksi renk paleti, pembe ve mor yasak

- Yeni `src/config/palette.ts` ortak tonları tutar:
  - kömür `#2b2f33`, füme `#4a5058`, çelik `#8a939b`;
  - lacivert `#1f2f4a`, orman yeşili `#2f4a35`, haki `#5a5f3a`;
  - deri kahve `#6b4226`, ceviz `#4a3222`, tuğla kırmızı `#8e2b22`;
  - pirinç `#b08d57`, ikaz turuncusu `#d9661f`, kırık beyaz `#e8e4da`.
- Renk denetiminin bulduğu ~25 sabit değişir:
  - **Çiçekler** (`flowers.ts` `ROSE_COLORS`, lale, lavanta, ortanca, süsen; `garden/beds.ts`, `roses.ts`, `structures.ts` (morsalkım), `water.ts` (nilüfer), `flora.ts:128`, `props.ts`): pembe, mor ve lila tonlar kırmızı, bordo, beyaz, sarı, turuncu ve koyu mavi olur. Lavanta tarhları biberiye ve süs otuna, morsalkım sarmaşığa döner.
  - **Gym** `GYM_COLORS`: Miami pembe, mercan ve turkuazı biter. Mat siyah çerçeve, çelik ve kauçuk siyah gelir; vurgu tuğla kırmızı ve ikaz turuncusu.
  - **GYM tabelası:** ampuller sıcak beyaz ya da amber olur, direk siyah çelik.
  - **Lunapark:** atlı karınca atlarının pastel seti değişir (pembe, şeftali, lavanta ve gül kurusu biter); yeni set kestane, siyah, kırık beyaz, gri ve kahverengi. Dönme dolap kabinlerinde mor ve magenta yerine lacivert ve haki gelir. Coaster Kit modellerinin magenta ve mor palet kareleri `recolor` ile değiştirilir.
  - **Gökyüzü:** alacakaranlıktaki mor ve gül kurusu sis, sahne ve bulut tonu amber ve lacivert olur. Şafaktaki pembe sahne tonu ve `sky.ts`'teki şeftali bulut altı da aynı şekilde.
  - **Meydan:** hayvan kalbi, fener başlığı `#ffd9c4`, `BUILDER_COLORS.terracotta` şeftalisi.
  - **Odalar:** `rooms.ts` ve `interiorRooms.ts`'teki pembe ve lila çiçekler, fotoğraf gökleri ve mor kitap sırtı.
- **Ev dışı istisnası:** ev duvarı, çatısı, kepengi ve kapısı aynen kalır. Yalnızca pencere saksılarındaki pembe çiçek rengi kırmızı veya beyaz olur. Şekil aynıdır; sahibin "pembe yok" kuralı için yapılır ve rapora yazılır.
- **Koruma testi** `tests/config/noPink.test.ts`:
  - `src/config/**` içindeki her hex rengi tarar;
  - ton 270°–345°, doygunluk > 0,25, açıklık > 0,2 olan renk testi düşürür;
  - kedi burnu gibi küçük doğal istisnalar adıyla izin listesindedir.
- Commit: `style: masculine palette, no pink or purple`.

### 15T. Dokulu model atlası hattı (ADR-0022)

- `scripts/bake-models.mjs` ve `scripts/lib/modelBake.mjs`:
  - manifestte `atlas: { group, tile }` olan girdiler UV'yi korur;
  - sharp ile renk, normal ve ORM karelerini dolguyla birleştirir;
  - `meshoptimizer` ile `maxTriangles` (ve `low` için `lowTriangles`) hedefine sadeleştirir.
- **İndirme betiği** `scripts/fetch-polyhaven.mjs`:
  - Node `fetch` ile resmi API'den 1k glTF ve jpg setlerini indirir;
  - dosyalar scratchpad'de boş bir klasöre iner; betik o klasörün dışında durur;
  - indirme tarihi ve lisans `assets/models/polyhaven/` altına yazılır.
- Çalışma anı:
  - `src/three/models/` içine `atlasMaterial(group, tier)` gelir (MeshStandardMaterial: map, normalMap, roughness/metalness ORM'den);
  - URL başına sayaçlı önbellek ve dispose eklenir.
- Testler:
  - atlas UV taşıma ve dolgu;
  - 0–1 dışı UV'nin reddi;
  - sadeleştirme hedefi;
  - aynı girdiden aynı çıktı (determinizm);
  - yedeğe düşme;
  - katman başına üçgen bütçesi.
- `budget.ts`: üçgen ve oda bütçesi katman başına (yukarıdaki tablo). `measure-scene-budget.mjs` aynı sayıları yansıtır.
- Commit'ler: `build: texture atlas for PBR models`, `feat: load atlas materials`, `docs: ADR-0022`.

### 15G. Odalar: mobilya ve ev içi düzen

Her oda gerçek bir odaya dönüşür. Tema "bir adamın evi": koyu ahşap, deri, metal, lacivert ve yeşil.

| Oda                            | Düzen                                                                           | Poly Haven adayları (pişirmede doğrulanır)                                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CV** (çalışma odası)         | Duvara dayalı büyük masa, ofis koltuğu, kitaplık duvarı, berjer ve sehpa köşesi | `metal_office_desk`, `ArmChair_01`, `wooden_bookshelf_worn`, `side_table_01`, `desk_lamp_arm_01` (sadeleşir), `binder_notebook`, `clipboard`, `wall_clock` |
| **Hakkımda** (oturma odası)    | Kanepe, sehpa, TV konsolu, halı, köşede lamba ve bitki, duvarda çerçeveler      | `sofa_02`, `modern_coffee_table_01`, `Television_01`, `ClassicConsole_01`, `potted_plant_04`, `hanging_picture_frame_02`, `modern_ceiling_lamp_01`         |
| **Paylaşımlar** (medya köşesi) | Ekrana bakan lounge koltuğu, puf, raf, plak ve kitap rafı                       | `mid_century_lounge_chair`, `Ottoman_01`, `wooden_display_shelves_01`, `standing_picture_frame_01`                                                         |
| **İletişim** (giriş ve ofis)   | Küçük yazı masası, sandalye, posta kutusu, askılık, bank, saat                  | `SchoolDesk_01` ya da `WoodenTable_03`, `WoodenChair_01`, `mantel_clock_01` (sadeleşir), `planter_pot_clay`                                                |

- **Halı:** ambientCG kumaş dokusuyla kodla çizilir; desen lacivert ve kahve.
- Korsan ve macera süsleri (küre, gemi maketi, dümen) "erkek köşesi" süsü olarak birer tane kalır.
- **Kod yolu:**
  - `ModelSet`, `Experience` → `RoomScene` → `roomBuildCache` → `createRoom` hattıyla geçirilir;
  - oda modelleri odaya girerken (`RoomPrefetcher`) yüklenir;
  - `RoomItem` birliğine `model` türü gelir (`{ kind: "model", id, at, yaw }`);
  - `roomLayout.ts`'te `itemSize`, `isStanding` ve `resolvePlacement` model sınırlarından (`boundsOf`) hesaplanır.
- **Değişmeyenler:**
  - yürüme kuralları: giriş, doğuş, çıkış koridoru ve ekran önü boş kalır (`roomGrid.test.ts`);
  - ekran, CV indirme ve form paneli;
  - ≤ 40 çağrı ve ≤ 24 ağ.
- Lamba çapaları (`anchor:lamp`) model lambaların üstüne konur.
- 2D sayfa arka planları `npm run images:interiors` ile yeniden üretilir. Önizleme sayfası da modelleri yükler. `INTERIOR_BACKDROP_FOCUS_PERCENT` güncellenir.
- Commit'ler: `feat(rooms): furnished rooms from CC0 models`, `chore: re-render interior pictures`.

### 15E′. Bölgeler: detay ve kalite

Karakterin kullandığı aletlerin ölçüleri, pivot adları ve oturma yükseklikleri **değişmez**:

- bench minder üstü, barfiks barı, mekik eğimi ve `gym:barbell`;
- salıncak oturakları, tahterevalli, kaydırak rotası ve monkey bar tutamağı;
- dolap, atlı karınca ve gemi koltukları;
- bank oturma yüksekliği 0,58 m.

Değişen: görünüm, malzeme ve çevredeki eşya.

**Gym: "demir salonu" tarzı açık hava gym'i**

- Mevcut istasyonlar gerçek ayrıntı alır, hepsi `gym/stations.ts` ve `show.ts` içinde, kodla:
  - kaynaklı kutu profil çerçeveler, J-kancalar ve güvenlik kolları;
  - plakalarda delik, dudak ve yazı halkası;
  - tırtıklı krom bar.
- Yeni ekipman:
  - power rack;
  - kablo istasyonu (makaralar, ağırlık yığını);
  - 10 çift altıgen kauçuk dambıl ve iki katlı raf;
  - plaka ağacı, kettlebell sırası;
  - kum torbası (zincirle asılı);
  - plyo kutuları, savaş halatı, traktör lastiği, sağlık topları, tebeşir kovası.
- Malzemeler: fırçalanmış çelik ve krom (metalness), mat siyah boya, kauçuk. Zemin ambientCG kauçuk karo, platformlar ahşap.
- Gym'i saran duvarın içine büyük ayna paneli eklenir (cam malzemesi, ucuz yansıma: ortam haritası).
- Lifeguard kulesi kırmızı-beyaz olur. GYM tabelası çelik ve amber.
- Bilinen hatalar da düzeltilir:
  - şapka siperi bench minderine ve barfiks barına giriyor;
  - bench press'te kollar plaka ve direğin arkasında kalıyor.

**Bahçe: "erkek bahçesi"**

- Taş ve çakıl yollar (ambientCG doku), koyu ahşap deck.
- Taş ateş çukuru (`stone_fire_pit`) ve çevresinde banklar; piknik masası (`wooden_picnic_table`); ahşap saksı kutuları (`planter_box_01/02`).
- Alet köşesi: kürek, kazma, sulama kabı, hortum (`the_shed` koleksiyonu).
- Kozalaklı ağaçlar, şimşir topiary ve süs otu. Ağaçlar Quaternius'tan gelir; olmazsa Nature Kit kalır.
- Gül bahçesi kalır: renkler kırmızı, bordo ve beyaz.
- Bahçe bankları oturulabilir yapılır (`deriveSeats`; bugün değiller).

**Park**

- Oyun aletleri kodla kalır, ama:
  - boyalı çelik (lacivert ve yeşil), paslanmaz parmaklık ve kauçuk zemin alır;
  - kaydırak oluğu cilalı metal olur;
  - ayrıntı artar: civata başlıkları, zincir halkaları.
- Poly Haven'dan bank, çöp kutusu, sokak lambası (sadeleşir) ve kasalar gelir. Ağaçlar Quaternius'tan.
- Bilinen hatalar:
  - kılıç tahterevallide yere, kaydırakta parmaklığa değiyor;
  - barfiks basamağı ele 5 cm uzak (`config/park/fit.ts`);
  - kaydıraktan sonra kamera ağaç tepesinin arkasında kalıyor.

**Lunapark**

- Dolap, atlı karınca ve gemi kodla kalır, ama:
  - krom direkler, pirinç süsler ve boyalı metal alır (yeni palet: kestane, lacivert, siyah, pirinç);
  - daha sık ampuller.
- Poly Haven'dan fıçı, kasa, fener ve tabela tahtası (`standing_chalkboard_01`) gelir, ayrıca bir dart tahtası (`dartboard`) tezgâhı.
- Coaster Kit'ten **sabit, binilmeyen bir hızlı tren rayı** arka plana konur. Ray çelik malzemeyle çizilir. 12G'de binilebilir yapılacak; parçalar o zaman tekrar kullanılır.
- Commit'ler bölge başına: `feat(gym): …`, `feat(garden): …`, `feat(park): …`, `feat(lunapark): …`, `fix: …`.

### 15F ve 15H

Eski plandaki gibi kalır: gece ışık havuzları, sonra karakter ve hayvanlar. Bunlara 15P paleti uygulanır.

## Varsayımlarım (sorma kuralı nedeniyle)

- Gerçekçi ve hesapsız gym modeli olmadığı için gym kodla ve PBR malzemeyle yapılır.
  - İleride sahip isterse, Sketchfab'den kendi hesabıyla indireceği CC0 ya da CC-BY modeller aynı atlas hattına eklenebilir.
- Dışarıdaki dünya karışık tarzda olur: kodla çizilen evler ve meydan, yanında gerçekçi dokulu eşyalar. Uyum için Poly Haven modelleri sahnenin sıcak ışık ve renk kazancıyla (`gain`/`tint`) hafifçe tonlanır.
- Tiny Treats ve diğer pastel paketler kullanılmaz.
- Push, merge ve yayın yapılmaz. Commit'ler `stage-15` dalında kalır.

## Doğrulama (her bölüm, en sonda toplu)

1. `npm run check` (lint, typecheck, test, build) ve `format:check`.
2. `npm run models:bake` iki kez çalışır; çıktı birebir aynı olmalı.
3. `scripts/measure-scene-budget.mjs --gpu --viewpoints`, gündüz ve gece, low/medium/high:
   - çağrı low ≤ 120, medium/high ≤ 200;
   - üçgen ve doku belleği yeni katman tablosuna uyar;
   - ilk 3D yükü < 10 MB (oda ve bölge atlasları tembel yüklenir).
4. E2E: `E2E_GPU=1`, 2+ worker, önce 3100 portu kontrol edilir. Önce ilgili spec'ler (`rooms`, `districts`, `gym`, `park`, `lunapark`, `smoke`, `quality`), en sonda tam takım.
5. Playwright MCP ile önce ve sonra ekran görüntüleri: 1440 / 768 / 390 px, gündüz ve gece. Evler HEAD ile aynı, odalar ve bölgeler yeni.
6. Konsolda GL hatası ve CSP ihlali olmamalı. `noPink` testi geçmeli.
7. Denetçiler: `three-specialist`, `code-reviewer`, `a11y-perf-auditor` (FPS, bellek, oda geçişleri), `ui-design-qa`, `security-reviewer` (yeni indirme betiği ve statik dosyalar, lisans).
8. Belgeler:
   - `LICENSES.md` model ve doku satırları;
   - ADR-0022;
   - `docs/reports/stage-15-visual-quality.md`;
   - hafıza notları: "evlerin dış görünüşüne dokunma", "pembe yok, erkeksi palet", "low-poly yerine Poly Haven kalitesi".
