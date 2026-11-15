# Aşama 12 — Genişleyen dünya: bahçe, park, açık gym, lunapark, iskele ve tekne

## Bağlam

Site sahibi yayını erteledi; önce dünyayı büyütmek istiyor. Şu an oyun köşesi (salıncak, kaydırak, tahterevalli) ve gül bahçesi meydanın ön yarısında duruyor. Sahibe göre bu dağınık ve saçma görünüyor. İstekler:

- Meydan sade kalacak. Bahçe ve park meydandan çıkacak.
- Meydanın dışında **yan yana, büyük, içi dolu ve içine girilebilen** bölgeler olacak:
  - **Bahçe:** büyük, farklı farklı çiçekli, içine girilebilen.
  - **Park:** gerçek bir park gibi, belli bir alanın içinde. Salıncak, kaydırak, tahterevalli ve monkey bar olacak.
  - **Açık gym:** Miami Beach tarzında, içine girilebilen, spor aletli.
  - **Lunapark:** etrafı kapalı, içine girilen bir alan. İçinde dönme dolap (verilen fotoğraftaki gibi), atlı karınca, gondol, hızlı tren, çarpışan oto ve balon vurma oyunu olacak.
  - **İskele:** denize uzanacak ve üstünde yürünebilecek. Ucunda küçük bir tekne olacak.
- Sahibin cevapları:
  - Lunaparktaki **bütün aletlere binilebilsin**.
  - Çarpışan otoyu oyuncu **kendisi sürsün**.
  - **Balon vurma** oyununu kazanınca bir hediye verilsin; tebrik sesi sonraya kalabilir.
  - Tekneyle **denizde serbestçe gezilsin**.
  - Park ve gymde **bazı aletler kullanılabilsin**.
  - "Sonradan mapı genişletiriz": bu yüzden dünya, yeni bölge eklemeye açık kurulmalı.

Bu iş tek seferde yapılamayacak kadar büyük. Önceki revizyonlarda olduğu gibi her alt aşama kendi plan ve onay turuyla ilerleyecek: 12A, 12B, …

## Adım 0: Planın kalıcı kaydı (tamamlandı, 2026-11-13)

- Bu planın tamamı repoya kopyalanır: `docs/plans/stage-12-expanding-world.md`.
- [docs/PLAN.md](docs/PLAN.md) aşama tablosuna Aşama 12 satırı eklenir ve bu dosyaya bağlanır.
- `docs: plan for stage 12 (expanding world)` mesajıyla `stage-12` dalına commit'lenir.
- Hafızaya bir proje notu yazılır: "Aşama 12 planı `docs/plans/stage-12-expanding-world.md` dosyasında; sıradaki alt aşama 12A". Böylece `/clear` sonrası yeni oturum planı bulur.

## İlerleme

- **12A tamamlandı (2026-11-13, ADR-0019).** Bölge kaydı, birleşik yürüme alanı ve A* tamponu, yollar ve kum sahil, tembel kurulum ve görünürlük, gölgenin yeniden ortalanması, WASD ve Shift ile koşu, uzun yürüyüşte koşu, "Bölgeler" listesi ve bölge etiketleri. Oyun köşesi parka, gül bahçesi bahçeye taşındı. Açık bölgeler: Bahçe ve Park.
- Uygulanan yerleşim aşağıdaki çizimden şu noktalarda ayrılır:
  - **Kıyı düz kaldı** (`COAST_X`). İletişim'in güneyinde rıhtım kum sahile döner, deniz shader'ı değişmedi.
  - Bahçe meydanın batısında: x −92…−42, z −24…20.
  - Promenad z 41–47'de.
  - Park: x −128…−78, z 50…92.
  - Lunapark: x −72…−8, z 50…124.
  - Gym ve sahil: x −2…28, z 50…86.
  - İskele: x 26…68, z 66…72.
  - Kesin değerler `src/config/districts/*` dosyalarında.
- **12B tamamlandı (2026-11-14, ADR-0019 12B eki).** Botanik bahçesi:
  - çakıl yollar, gül meydancığı ve gül kemeri;
  - nilüferli havuz, dere ve köprü;
  - salkım çiçekli pergola ve banklar;
  - yedi yeni çiçek türünün tarhları, yapraklı tümseklerin üstünde.
  - İçerik 43 küçük adımda kurulur. Düşük katman çiçeklerin yarısını kurar.
  - Plandan sapmalar ADR ekinde: tür başına instanced ağ yerine malzeme başına birleşik ağ; bahçe bütçesi 45 bin üçgen.
- **12C tamamlandı (2026-11-14, ADR-0019 12C eki).** Oyun parkı:
  - kauçuk ve kum pedler, halka yol;
  - üç oturaklı salıncak, tahterevalli, kaydırak ve tırmanma kulesi, monkey bar, yaylı atlar, kum havuzu, banklar.
  - Salıncak, tahterevalli ve banklara oturulur. Kaydırak ve monkey bar birer rota betiğidir: karakter tırmanır ve kayar, asılıp el el geçer.
  - Klavye için barın sağ üstünde yüzen bir "Aletler" listesi ve kullanırken bir "Kalk" düğmesi var.
  - Bu binme ve kullanma sistemi 12D ve 12F tarafından yeniden kullanılacak.
- **12D tamamlandı (2026-11-14, ADR-0019 12D eki).** Açık gym ve sahil:
  - kum üstünde palmiyeler, denize bakan banklar, cankurtaran kulesi ve duş;
  - pembe ve turkuaz korkuluklu kauçuk platform; dört süs aleti (paralel bar, halkalar, squat rack, dambıl rafı).
  - Barfiks, bench press ve mekik kullanılır: karakter alete yerleşir ve "Kalk"a kadar tekrar yapar. Yeni hedef türü `station`, yeni aktivite `exercising`.
  - Bahçenin çiçekleri ve yaprakları 75 m ötede gizlenir; gymden görülen sahne böylece bütçeye girdi.
  - Bakış noktası ölçümü katmanı URL ile sabitleyerek yeniden yapıldı; eski "orta katman" değerleri düşük katmandı.
  - Erişilebilirlik ve performans denetiminde kritik bulgu çıkmadı.
- **12E tamamlandı (2026-11-15, ADR-0019 12E eki, ADR-0020).** Gymin sahilinden denize uzanan, üzerinde yürünebilen iskele ve ucunda binilip sürülen motorlu tekne. Önce bütçe kazanıldı: gym görünümü 116 çağrıdan 97'ye indi.
- **12F tamamlandı (2026-11-15, ADR-0019 12F eki, ADR-0020 "Ek: binilen aletler").** Plan ve sonuçlar `docs/plans/stage-12f-lunapark.md` içinde.
  - Bölüm A: 12E'den kalan sorunlar; "Aletler" listesinde simgeler, dar ekranda yakın kamera.
  - Bölüm B: lunapark. Giriş kemeri, ampullü "LUNAPARK" tabelası, gişe ve ışık zincirleri. Dönme dolap, atlı karınca ve gondol (sallanan gemi); üçüne de binilir, "İn"e kadar çalışır.
  - Üç alet de prosedürel; uygun CC0 model bulunamadı.
  - Lunapark görünümü 113/120 çağrı.
- **Sıradaki: 12G** (lunapark II: hızlı tren; Kenney Coaster Kit, CC0, aday). Güney şerit (z 100…124) ve doğu kenar boş bırakıldı.

## Yerleşim (varsayım: güneye ve batıya yayılan, yan yana bölgeler)

Kamera kuzeye bakıyor. Bu yüzden güneye kurulan bölgeler açılış görüntüsüne girmez, meydan sade kalır. Bölgeler birbirine bitişik olacak ve bir **ana yol (promenad)** ile bağlanacak.

```
                         KUZEY (dağlar, orman)
        CV        Hakkımda       Paylaşımlar        ~~~ deniz ~~~
 +-----------+                                   ~~  fener  ~~  ⛵
 |  BAHÇE    |====(        MEYDAN       )   İletişim   ~~~~~~~~~~~~
 | ~50x44 m  |         (sade, banklar)          rıhtım ~~~~~~~~~~~~
 +-----------+               ‖                       ~~~~~~~~~~~~~~
 ======================= ANA YOL (promenad) =====================~~
 +-----------+ +---------------------------+ +-------------+  ~~~~~
 |  PARK     | |        LUNAPARK           | |  AÇIK GYM   |  ~~~~~
 | ~50x42 m  | |        ~64x74 m           | | kum sahil,  |=İSKELE=====> 🚤
 | çitli,    | | 🎡 dolap   🎠 karınca     | | palmiyeler  |  ~~~~~ (~40 m)
 | kapılı    | | 🎢 hızlı tren  ⛵ gondol   | +-------------+  ~~~~~
 +-----------+ | 🚗 çarpışan  🎈 balon     |                  ~~~~~
               +---------------------------+
                      GÜNEY (kamera tarafı)
```

- Ölçüler başlangıç değeridir; ekran görüntüleriyle ayarlanır.
- Kıyı, İletişim evinin güneyinde rıhtımdan **kum sahile** döner. Gym ve iskele bu sahilde durur.
- Mevcut kısa iskele ve ilk yelkenli bu yeni iskeleye yer açmak için taşınır.

## Mimari kararlar (ADR-0019 ve ADR-0020)

### 1. Bölge kaydı: `src/config/districts/`

- Her bölge bir veri dosyasıdır. İçinde şunlar bulunur:
  - `id` ve Türkçe etiket;
  - sınır (dönük dikdörtgen);
  - kapı noktaları;
  - yürünebilir şekiller;
  - engeller;
  - tıklama hedefleri;
  - bütçe.
- Yeni bölge eklemek = yeni bir veri dosyası + bir kurucu. "Mapı genişletme" isteği böyle karşılanır.
- `PLAYGROUND`, `GARDEN` ve diğer mevcut yapılar bu kayda taşınır.

### 2. Yürünebilir alan, tek bir diskten şekillerin birleşimine geçer

- Bugünkü `WalkArea` (bir disk, deniz tarafında `maxX` ile kesilir) [src/config/navigation.ts](src/config/navigation.ts) içinde **birleşime** dönüşür. Birleşimin parçaları:
  - meydan diski;
  - bölge dikdörtgenleri;
  - yol koridorları;
  - iskele güvertesi.
- Deniz, kıyı çoklu çizgisiyle (polyline) kesilir.
- `rasterize` ([src/three/navigation/rasterize.ts](src/three/navigation/rasterize.ts)) bir "nokta içeride mi?" fonksiyonu alacak şekilde genelleştirilir. Oda ızgarası (`RectWalkArea`) aynen kalır.
- Izgara yaklaşık 150x150 m olur; 0,4 m hücreyle yaklaşık 140 bin hücre. A\* süresi birim testte ölçülür. Gerekirse açık alanda hücre 0,5 m'ye çıkarılır.
- Bugün iskele güvertesi bir **engel**. Yeni iskele **yürünebilir** bir şekil olur.

### 3. Görünürlük ve tembel kurulum (performans bütçesinin korunması)

- Canlı ölçüm şu an 108/120 çizim çağrısı ve 154/160 bin üçgen. Bütçe dolu, yeni bölgeler ancak görünmedikleri yerde çizilmeyerek sığar.
- Her bölge kendi birleşik ağlarından oluşan **ayrı bir gruptur**: malzeme başına bir ağ, bölge başına en çok yaklaşık 25 çizim çağrısı.
- Görünürlük iki katmanlıdır:
  - Mesafeye göre görünürlük: kamera bölgeden uzaksa grup gizlenir.
  - three'nin frustum elemesi.
- Bütçe tanımı "bütün sahne" yerine **"herhangi bir noktadan görünen sahne"** olur.
  - Birim testler: bölge başına bütçe.
  - `scripts/measure-scene-budget.mjs`: yaklaşık 10 bakış noktasında canlı ölçüm. Sınır 120 çağrı ve 160 bin üçgen olarak kalır.
- Kurulum sırası: meydan bugünkü gibi hemen kurulur. Bölgeler **sonradan**, boş zamanda kurulur (`stagedBuild` / `whenIdle`). Açılış süresi ve ilk yük değişmez.
- Gölge:
  - Statik gölge haritası, oyuncunun bulunduğu bölgeye **yeniden ortalanır**. Bölge değişince bir kez yeniden çizilir.
  - Dönen aletler, bugünkü salıncak oturakları gibi statik haritaya gölge düşürmez.
  - Bu, ADR-0016'daki "statik gölge yeniden çizilmez" kararını bölge bazında değiştirir.
- Düşük katman:
  - süslerin bir kısmı kurulmaz;
  - dolap kabinleri ve atlı karınca atları daha az olur;
  - **işlevler aynen kalır**.

### 4. Hareket ve kontrol

- Açık havada **WASD / ok tuşlarıyla yürüme** eklenir. Odalardaki `RoomKeyboardInput` deseni ve `typesText` koruması kullanılır. Tıklayıp yürüme aynen kalır.
- Uzun yürüyüşte (yaklaşık 25 m üstü yol) karakter **koşar**. Hız değeri `config/character.ts`'te tutulur.
- **"Bölgeye git" menüsü** eklenir:
  - HUD'da, klavyeyle tam kullanılabilir;
  - büyük haritada hem erişilebilirlik (CLAUDE.md #5) hem kolaylık sağlar;
  - karakteri seçilen bölgenin kapısına yürütür. Hareketi azalt açıkken yürütmek yerine oraya sıçratır (`placeVersion`).
- Bölge etiketleri: ev etiketleri gibi `LabelProjector` ile gösterilir. Rota değildirler; tıklanınca bölge kapısına yürünür.
- **Binme ve kullanma:** mevcut `PlayerSim.mount` + `Seat` + `SquareTarget` sistemi genelleştirilir. `SquareTarget` yeni türler alır:
  - `ride`: karakter bir pivotun dünya matrisini izler. Salıncakta bugün olan budur.
  - `apparatus`: alet pozu (barfiks, bench press, mekik, monkey bar).
  - `vehicle`: tekne, çarpışan oto.
  - `game`: balon oyunu.
- Yeni pozlar `pose.ts` harmanına eklenir: asılma, barfiks, sırtüstü itiş, mekik, at üstünde oturma.
- **Araç sistemi** (`src/three/vehicles/`): saf ve test edilebilir bir kinematik araç simülasyonudur.
  - gaz, dönüş, sürtünme;
  - daire ve kenar çarpışması, esnek sekme;
  - tekne ve çarpışan oto aynı simülasyonu kullanır.
  - Kontrol: WASD/oklar ya da hedef noktaya tıklama/dokunma (dokunmatikte joystick gerekmez).
  - HUD'da "İn" düğmesi bulunur.

### 5. Erişilebilirlik ve hareketi azalt

- Hareketi azalt açıkken aletler durur ve hızlı trene binilemez. Bunun yerine kısa bir Türkçe not gösterilir. Tekne ve çarpışan oto, oyuncunun kendi sürdüğü hareket olduğu için çalışır; dalga sallantısı kapanır.
- Bin, İn ve Oyna eylemleri HUD düğmeleriyle klavyeden de yapılabilir.
- Balon oyunu klavyeyle oynanabilir: 3D balon duvarının yanında, balonları yansıtan bir düğme ızgarası HUD katmanında durur.
- Meydanın metin alternatifi bölgeleri ve etkileşimleri anlatacak şekilde güncellenir.

## Alt aşamalar

Her alt aşama ayrı bir plan/onay turu ve ayrı commit'lerdir. Sıra, bağımlılığa göre belirlendi.

| #       | İçerik                                                                                                                                                                                                                                                                                                                                                               | Ana dosyalar                                                                                                                                                                                                                                                                  |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **12A** | **Temel:** bölge kaydı; yürünebilir şekillerin birleşimi ve ızgara; ana yol ve patikalar; zeminin genişlemesi ve kum sahil; görünürlük ve tembel kurulum; gölgenin yeniden ortalanması; WASD ve koşu; "Bölgeye git" menüsü ve bölge etiketleri. Oyun köşesi ve bahçe meydandan kalkar, meydanın önü sadeleşir.                                                       | `config/districts/*`, `config/navigation.ts`, `config/world.ts`, `config/scenery.ts`, `three/navigation/rasterize.ts`, `three/builders/buildWorld.ts` (bölge aşamaları), `three/world/stagedBuild.ts`, yeni `three/world/DistrictVisibility.tsx`, `components/scene/*` (menü) |
| **12B** | **Büyük bahçe:** çitli ve kapılı botanik bahçesi. Çakıl yollar, gül kemeri, havuz ve küçük köprü, pergola, banklar. Çok tür çiçek: lale, lavanta, papatya, gelincik, ortanca, süsen, ayçiçeği, gül. Her tür tek instanced ağdır.                                                                                                                                     | `config/districts/garden.ts`, `three/builders/garden/*`, `three/builders/flowers/*` (yeni türler)                                                                                                                                                                             |
| **12C** | **Park:** çitli alan, kauçuk/kum zemin. Salıncak, kaydırak (tırman ve kay), tahterevalli (binilir), **monkey bar** (asılarak geçiş), tırmanma kulesi, kum havuzu, banklar.                                                                                                                                                                                           | `config/districts/park.ts`, `three/builders/playground/*` (taşınır, genişler), `character/pose.ts`                                                                                                                                                                            |
| **12D** | **Açık gym ve sahil:** kum sahil, palmiyeler, kauçuk zeminli çitli platform. Kullanılabilir aletler: **barfiks, bench press, mekik sehpası**. Süs aletleri: paralel bar, halkalar, squat rack, dambıl rafı.                                                                                                                                                          | `config/districts/gym.ts`, yeni `three/builders/gym/*`, `character/pose.ts`                                                                                                                                                                                                   |
| **12E** | **İskele ve tekne:** yaklaşık 40 m yürünebilir iskele (fener direkleri, banklar) ve ucunda küçük bir motorlu tekne. Binince denizde serbest sürüş: deniz bölgesi sınırı; mendirek, kale adası ve yelkenlilerle çarpışma; iz efekti; kamera tekneyi izler; iskeleye dönüp inilir.                                                                                     | `config/districts/pier.ts`, yeni `three/vehicles/*`, `three/builders/createPier.ts`, `createBoat.ts`                                                                                                                                                                          |
| **12F** | **Lunapark I:** çitli alan ve giriş kemeri, bilet gişesi, ışık zincirleri (gece yanar). **Dönme dolap:** fotoğraftaki gibi beyaz kafes çark, renkli asılı kabinler ve A ayaklar; özgün bir tabela, "Ege Güneşi" yazısı kopyalanmaz. **Atlı karınca** ve **gondol**. Üçüne de binilir.                                                                                | `config/districts/lunapark.ts`, yeni `three/builders/lunapark/*`, yeni `three/rides/*`                                                                                                                                                                                        |
| **12G** | **Lunapark II:** **hızlı tren** (spline ray; vagon yol uzunluğuna göre ilerler; enerji korunumuna yakın hız; kamera vagonu izler), **çarpışan oto** (pist; 12E'deki araç simülasyonu; 4-5 yapay zekâ arabası), **balon vurma** (saf oyun durum makinesi; süre ve atış hakkı; kazanınca peluş hediye ve "Tebrikler!" bildirimi; ses için yalnız bir kanca bırakılır). | `three/rides/coaster*`, `three/vehicles/*`, yeni `three/games/balloon*`, `components/scene/BalloonGameHud.tsx`                                                                                                                                                                |

Bölge kurucuları mevcut desenle kurulur:

- birleşik ağlar: `geometry/merge`, `batch`;
- örnekleme: `geometry/instantiate`;
- paylaşılan malzemeler: `materials/createMaterialSet`;
- hareketli parçalar adlı pivotlarda durur (`PLAYGROUND_NAMES` deseni);
- hareketler saf fonksiyonlardır ve test edilir (`swingSet`, `animalBrain` deseni);
- bütün sayılar `src/config` altındadır (CLAUDE.md #4).

## Belge güncellemeleri

- [docs/PLAN.md](docs/PLAN.md):
  - Yeni **Aşama 12 "Genişleyen dünya"** eklenir.
  - Performans/SEO **13**'e, Test/yayın **14**'e kayar.
  - Numaralandırma notu güncellenir.
- ADR'ler:
  - **ADR-0019:** bölgeler, yürünebilir şekillerin birleşimi, görünürlük ve bütçe, gölge, WASD ve menü. 12A'da yazılır.
  - **ADR-0020:** aletler, araçlar ve balon oyunu. 12E'de yazılır.
- `public/models` ve `public/textures` LICENSES dosyaları: yeni dış kaynak planlanmıyor; her şey prosedürel.
- Git dalı: `stage-11` henüz `main`'e birleşmedi. `stage-12` dalı `stage-11`'den açılır.
- Dokunulmayacaklar: commit'lenmemiş `.claude/settings.json` ve izlenmeyen `docs/design/music/`.

## Doğrulama (her alt aşamanın sonunda)

1. `npm run check`: lint, typecheck, test ve build.
2. Birim testler:
   - bölgeler çakışmıyor ve kıyının karasında;
   - her bölge kapısına doğma noktasından A\* ile ulaşılabiliyor;
   - meydanın iç bölgesinde oyun ve bahçe eşyası yok;
   - bölge başına çizim çağrısı ve üçgen bütçesi tutuyor;
   - alet matematiği doğru: dolap kabini dik kalıyor, karınca atı iniş-çıkış yapıyor, ray yol uzunluğuna göre parametreleniyor;
   - araç simülasyonu sınırda kalıyor ve sekiyor;
   - balon oyunu durum makinesi doğru geçiş yapıyor.
3. E2E (`E2E_GPU=1`, en az 2 worker, eski build ve süreç bırakılmadan):
   - "Bölgeye git" ile her bölgeye gidilebiliyor;
   - aletlere binip inilebiliyor (probe `life` alanları genişletilir);
   - tekneyle sürülüp iskeleye dönülebiliyor;
   - balon oyunu kazanılabiliyor;
   - klavye akışı ve axe denetimi geçiyor.
4. `scripts/measure-scene-budget.mjs`, bakış noktalarında en çok 120 çağrı ve 160 bin üçgen ölçmeli. Hedef: masaüstünde 144 fps'e yakın, düşük katmanda akıcı.
5. Alt ajanlar: `three-specialist`, `code-reviewer`, `a11y-perf-auditor` ve `ui-design-qa` (1440, 768 ve 390 genişlikte). Kritik bulgular düzeltilir, sonra commit atılır.

## Varsayımlar (onayda düzeltilebilir)

- Bölgeler güneye ve batıya yayılır. Kıyının güney kısmı rıhtım yerine kum sahildir.
- Kamera açısı sabit kalır (kuzeye bakar). Tekne ve trende takip mesafesi biraz artar.
- Balon oyununun hediyesi peluş bir oyuncaktır: tezgâhta belirir ve "Tebrikler!" bildirimi çıkar. Ses sonraya kalır.
- Aletler gerçek dünya ölçeğindedir, büyük olur. Dönme dolap yaklaşık 26 m yüksekliktedir ve ufuk çizgisinde görünür.
