# ADR-0019: Bölgeler, birleşik yürüme alanı, tembel kurulum, klavyeyle yürüme ve koşu

- **Durum:** Kabul edildi (Aşama 12A).
- **Değiştirdiği kararlar:**
  - ADR-0008: yürünebilir alan tek bir disk değildir; şekillerin birleşimidir.
  - ADR-0016: statik gölge haritası yeniden çizilmez kararı. Artık oyuncu bölge değiştirince bir kez yeniden çizilir.
  - ADR-0016: oyun köşesi ve gül bahçesinin meydandaki yeri.
  - ADR-0011 ve 0016'daki bütçenin tanımı. Bütçe bütün sahne için değil, herhangi bir noktadan görünen sahne için geçerlidir.

> Sahibin isteği (`docs/plans/stage-12-expanding-world.md`): Meydan sade kalsın. Bahçe ve park meydandan çıksın. Meydanın dışında yan yana, büyük, içine girilebilen bölgeler olsun: bahçe, park, açık gym, lunapark, iskele. Harita sonradan genişletilebilsin.

## Karar 1: Bölge kaydı (`src/config/districts/`)

- Her bölge ayrı bir veri dosyasıdır: `garden`, `park`, `lunapark`, `gym`, `pier`. Dosyada şunlar bulunur:
  - kimlik ve Türkçe ad;
  - `open` bayrağı;
  - eksen hizalı sınır kutusu;
  - kapılar: kenar, konum, genişlik ve kapıya giden bağlantı yolu;
  - varış noktası (`arrival`);
  - kabuk stili: zemin ve çit;
  - bütçe: en çok 25 çizim çağrısı ve 30 bin üçgen.
- Gövde yolları (`paths.ts`):
  - promenad (z 41–47, x −108…26);
  - meydandan promenada inen güney yolu.
- Kayıttan türeyen bilgiler (`index.ts`):
  - yürünebilir kutular;
  - düzleştirilecek ve ağaçsız kalacak arazi (`RESERVED_LAND`);
  - çizilen yollar;
  - kapı pozları;
  - `districtAt`.
- Yeni bölge eklemek iki adımdır: yeni bir veri dosyası ve `buildDistricts.ts`'teki `DISTRICT_CONTENT`'e bir kurucu.
- `open: false` olan bölge yalnızca yer ayırır. Yürünmez, listelenmez ve kurulmaz. Yine de çakışma testlerine girer ve arazisi şimdiden düzdür.
- 12A'da açık olanlar Bahçe ve Park. Lunapark, gym ve iskele kendi alt aşamalarında açılır.

## Karar 2: Birleşik yürüme alanı ve A\* tamponu

- `WALK_AREA` artık bir `UnionWalkArea`'dır. Parçaları şunlardır:
  - meydan diski (`PLAZA_WALK_AREA`, eskisi gibi `maxX` ile kesik);
  - gövde yolları;
  - açık bölgelerin zemini (çitten 0,6 m içeride);
  - kapı bağlantıları. Bir bağlantı, kapı aralığından her yanda `GATE_CLEARANCE_M` (gövde yarıçapı artı payı, 0,5 m) kadar dardır. Yürünebilir kutuların kenarları engel değildir, aralık bırakmaz; bu yüzden gövde kapı direklerine sürtmesin diye bağlantı daraltıldı.
- `overWater` bayrağı taşımayan kutular kıyıda kesilir.
- Oda ızgarası (`RectWalkArea`) değişmedi.
- `rasterize.isOutsideArea` birleşimi tanır.
- Dış dünya ızgarası yaklaşık 390 × 310 hücredir (0,4 m hücre). Doğma noktasından parka A\* birim testte 150 ms sınırının altında kalır; tipik olarak birkaç milisaniye sürer.
- A\* artık her aramada `Float64Array`, `Int32Array` ve `Uint8Array` ayırmaz. Izgara başına bir tampon tutulur (`WeakMap`). Hücreler nesil damgasıyla işaretlenir, bu yüzden aramalar arasında temizlik gerekmez. Hayvanlar sık rota planladığı için bu, arama başına megabaytlarca çöpü önler.
- Hayvanlar zaten meydan diskinde kalıyordu (`canStand`). Bu kural değişmedi.

## Karar 3: Kıyı düz kalır, rıhtımın güneyi kum sahil olur

- Ana planda kıyıyı bir çoklu çizgiyle kesme fikri vardı. Bunun yerine kıyı `COAST_X`'te düz bırakıldı.
- Rıhtımın taş bloğu İletişim evinin güneyinde (z = 34) biter. Oradan güneye 16 m genişliğinde kum bir şerit uzanır. Kıyıda kum, deniz seviyesinin altına inen bir eğimle biter.
- Deniz shader'ı, köpük ve sığ su hiç değişmedi; zaten `x = COAST_X` boyunca çalışıyorlar.
- Gym ve iskele bu sahile oturur.
- Yollar ve sahil yeni bir çizim çağrısı eklemez:
  - yollar meydanın paving ağıyla birleşir;
  - sahil uzak araziyle birleşir.
- Tepeler bölge ve yol kutularında ve onların 14 m ötesine kadar düzdür (`districtFlatMarginM`; uzak arazinin ağı orada 8–12 m'lik hücrelidir, kutunun kenarını kesen bir üçgen zeminin üstüne çıkmasın). Sonra `districtFlattenM` (24 m) boyunca yeniden yükselir. Orman, ot ve kır çiçeği bu kutulara girmez.

## Karar 4: Tembel kurulum, görünürlük ve bütçe

- Oyun köşesi ve gül bahçesi ana dünya kurulumundan çıktı.
- `Districts.tsx`, sahne `ready` olduktan sonra açık bölgeleri kurar:
  - hazır olduktan 2,5 saniye sonra, tarayıcı boştayken (`whenIdle`, en geç 3 saniye bekler) başlar; böylece ilk etkileşimlerin penceresine düşmez;
  - küçük aşamalarla ilerler (`runStagedBuild`);
  - her bölge önce kabuğunu (zemin, çit, kapı direkleri, ad tabelası), sonra içeriğini kurar.
  - Bitince `world`'e eklenir ve `DistrictState.revision` artar.
  - Açılış süresi ve ilk yük değişmez.
- Dünya yeniden kurulursa (katman değişimi) ya da bileşen sökülürse kurulum durdurulur ve geometriler serbest bırakılır. Paylaşılan malzemelere dokunulmaz.
- `WorldMotion` ve `SquareLifeDriver` salıncak pivotlarını her revizyonda yeniden arar. Pivot gelmeden salıncak sabit bir oturak gibi davranır.
- Kamera bir bölgeye 140 m'den uzaksa bölge gizlenir. Geri gösterilmesi için 10 m histerezis vardır. Bunun üstüne three'nin frustum elemesi gelir: bölge başına birleşik ağlar tek bir sınır küresi verir.
- **Bütçe artık herhangi bir noktadan görünen sahne için geçerlidir:** 120 çizim çağrısı ve 160 bin üçgen.
  - Birim testler bölge başına bütçeyi denetler.
  - `scripts/measure-scene-budget.mjs --viewpoints` bu sınırı her bakış noktasında ölçer: doğma noktası ve her açık bölge. Bölgelere "Bölgeler" listesiyle, hareketi azalt açıkken sıçrayarak gidilir.
  - Üretim derlemesinde 1440 × 900'de ölçülen değerler (çağrı / üçgen):

    | Bakış noktası | Orta katman  | Yüksek katman |
    | ------------- | ------------ | ------------- |
    | Doğma noktası | 98 / 121 600 | 98 / 123 600  |
    | Bahçe         | 54 / 126 100 | 54 / 128 100  |
    | Park          | 82 / 136 300 | 82 / 138 200  |

## Karar 5: Gölgenin yeniden ortalanması

- Statik gölge kamerası, oyuncunun bulunduğu bölgeye ortalanır (`shadowFrame.ts`):
  - meydanda bugünkü çerçeve kullanılır (merkez 0, `extent` 34);
  - açık bir bölgede kutunun merkezi ve yarı köşegen artı 4 m kullanılır.
- Bölge değişince ışığın konumu ve hedefi taşınır ve harita bir kez yeniden çizilir.
- Yolda iken son bölge korunur. Bu yüzden promenadda yürümek gölgeyi yeniden çizdirmez.
- Bir bölge kurulduğunda ya da söküldüğünde de bir kez yeniden çizim yapılır.

## Karar 6: Açık havada klavyeyle yürüme ve koşu

- **Tuşlar:**
  - W A S D ve oklar karakteri ekranda gösterdikleri yöne yürütür. Kamera açısı sabit olduğu için yukarı kuzey demektir.
  - Shift koşturur.
  - Tuşlar konumlarıyla okunur (`code`), böylece her klavye düzeni aynı çalışır.
- **Çarpışma:** Hareket `fpsMath.stepFloorWalk` ile yapılır. Karakter çarptığı yerde kayar; ızgara karar verir.
- **Kesme:** Tuşla yürüme şunları bitirir: tıklama yürüyüşünü, bir eve ya da bölgeye yürüyüşü (makineye `CANCEL` gider; karakter kapının önünde durmuş olsa bile, `approachingDoor`), oturmayı ve sevmeyi.
- **Animasyon:** Tuşla yürürken hız `follower.speed`'e yazılır ve yürüyüş animasyonu ona göre oynar. Bu yüzden karakter adımı yalnızca rota yürürken `stepFollower`'ı çağırır. Tuşlar bir diyalog, kapı geçişi ya da oda yüzünden durdurulunca hız sıfırlanır; yoksa beden yerinde yürümeye devam ederdi.
- **Korumalar** (oda klavyesinin kuralı, ADR-0014):
  - metin alanında tuşlar yürütmez;
  - harfler odaklı bir denetimde yürütmez (WCAG 2.1.4);
  - oklar her yerde yürütür; ama ev etiketleri ve bölge listesi okları kendisi kullanırsa (`preventDefault`) yürütmez;
  - Ctrl, Alt veya Meta basılıyken, sahne dinlenirken ve kapı geçişi sürerken tuşlar yürütmez.
  - **Ayarlar'da "Harf tuşlarıyla yürü"** (`letterKeys`, varsayılan açık) harfleri tamamen kapatır; oklar her zaman yürütür. Bu, WCAG 2.1.4'ün "tek tuşlu kısayol kapatılabilir" şartını karşılar ve odalardaki klavyeyle yürümeye de uygulanır (ADR-0014'teki kural bu ayarla tamamlandı).
- **Koşu:**
  - 25 m'den uzun bir rota 7,5 m/s ile koşulur, son 5 m'si yürünür.
  - Hayvanların yürüyüş ayarlarında koşu yoktur.
  - Poz, yürüme hızının üstünde koşuya karışır: daha uzun adım, daha çok diz bükümü, daha çok öne eğilme, daha geniş kol salınımı.

## Karar 7: "Bölgeler" listesi ve bölge etiketleri

- Navigasyon makinesine yeni öğeler eklendi:
  - `GO_DISTRICT` olayı;
  - `destination: "district"` ve `targetDistrictId`;
  - kuyruğa alınabilen `{ kind: "district" }` isteği.
- Köprü karakteri bölgenin varış noktasına yürütür. Hareketi azalt açıkken oraya yerleştirir, yüzü kuzeye döner.
- Varış noktası kapının önü değil, içerdeki şeyin kamera tarafıdır. Kamera kuzeye baktığı için içerik böylece önde görünür.
- **Liste:** Alt bardaki "Bölgeler" bir açılır düğmedir (disclosure); ARIA menüsü değildir.
  - Liste sıradan düğmelerden oluşur ve barın üstünde açılır.
  - Oklar ve Home/End düğmeler arasında gezdirir.
  - Escape listeyi kapatır ve odak düğmeye döner. Escape yakalama evresinde dinlenir, böylece süren bir yürüyüşü ayrıca durdurmaz.
  - Dışarı tıklamak ya da Tab ile listeden çıkmak da listeyi kapatır.
  - Yalnızca sahne çalışırken görünür.
  - Düğmelerin adı görünen adla başlar: "Park: karakteri bölgeye yürüt" (WCAG 2.5.3).
- **Etiketler:**
  - Her açık bölgenin adı, kapısının üstünde bir düğme olarak durur. Ekran kenarında kırpılmaz.
  - Bölge kurulmuşsa, kapı görüş alanındaysa ve 140 m'den yakınsa görünür.
- Ev plaketleri karakter meydan merkezinden 46 m'den uzaktayken gizlenir. Aksi halde uzaktaki evlerin plaketleri ekran kenarına yığılıyordu.
- Yürüme durumu duyurusu hedef bölgenin adını okur. Varınca (ya da hareketi azalt açıkken yerleştirilince) "Park bölgesine varıldı." der (WCAG 4.1.3; makinedeki `arrivedDistrictId`).
- Bölge yürüyüşlerinde de "Vazgeç" düğmesi görünür.
- Odaktaki bir bölge etiketi, kapısı görüş alanından çıksa da görünür kalır; odak sayfaya düşmez.
- 400 px'in altında bardaki altı girişin yazıları yuvalarına sığar: yazı küçülür, "Bölgeler" yalnızca simgesiyle görünür (adı ekran okuyucuya söylenir).
- Meydanın metin alternatifi bölgeleri ve tuşları anlatır.
- Probe iki yeni alan yayımlar: `player.district` ve `districtsBuilt`.

## Notlar (sonraki alt aşamalar için)

- Katman değişimi ya da basit mod gidiş dönüşü dünyayı yeniden kurar; bölgeler de sökülüp yeniden kurulur. Parktaki oyuncu bir an boş çim görebilir. Yeni dünyanın bölgelerini takastan önce kurmak 12C'ye ya da 13'e bırakıldı.
- Bahçe içeriği tek bir aşamada kurulur (yaklaşık 120–150 ms'lik uzun görev). 12B bahçeyi yeniden kurarken aşamalara bölünecek.
- Bölge ve yol kutularının çevresindeki düzleşmiş arazi, renk ağının kaba hücreleri yüzünden yer yer keskin bir çizgiyle ayrılıyor. 12B, bahçenin çevresini düzenlerken ele alınacak.
- Dar ekranda, küçük karakterin işaret halkası varış noktasından görülen içeriğin bir kısmını örtüyor (12B/12C).
- `e2e/room.spec.ts` içindeki "the mouse never walks…" testi mobil projede düşüyor: dokunmatikte `RoomLookOverlay` tasarım gereği çizilmiyor ama test onu bekliyor. 12A'dan önce de böyleydi (e3099b5); kapsam dışı.

## Sonuçlar

- Meydanın önü sadeleşti:
  - oyun köşesi ve gül bahçesi meydandan çıktı;
  - güney yolunun ağzında duran orta çiçek tarhı kaldırıldı;
  - kenar süsleri yol ağızlarını boş bırakır.
- Bahçe ve park 12A'da yalnızca kabuktan ve taşınmış eski içerikten oluşur. 12B ve 12C bunları dolduracak.
- Mevcut kısa iskele ve ilk yelkenli yerinde kaldı. Taşınmaları 12E'nin işi.

## Ek: Aşama 12B, botanik bahçesi (2026-11-14)

> Plan: büyük, çitli ve kapılı bir botanik bahçesi. Çakıl yollar, gül kemeri, havuz ve köprü, pergola, banklar; lale, lavanta, papatya, gelincik, ortanca, süsen, ayçiçeği ve gül.

### Yerleşim

- İki ana çakıl aks bahçeyi böler: doğu–batı (z = −1) ve kuzey–güney (x = −67). Ortalarında yuvarlak bir meydancık var.
  - Meydancıkta dört gül tarhı ve bir kuş banyosu bulunur. Tarhların köşelerinde alçak şimşir blokları vardır.
- Gül kemeri güney kapısından girince ana aksın üstünde durur (z = 15).
- Varış noktası kemerin kuzeyine taşındı (z = 10). Böylece kemer ve bahçe kameranın önünde kalır.
- Kuzeybatıda nilüferli bir havuz var. Havuzdan doğuya akan dere kuzey–güney aksını keser ve bir havuzcukta biter.
  - Köprünün güvertesi düzdür ve yürünür. Karakterin yükseklik sistemi yok, bu yüzden yalnızca korkuluklar yükselir.
- Kuzeydoğuda salkım çiçekli bir pergola ve altında banklar var. Salkımın en alt ucu 2,06 m'dedir. Karakter 1,8 m; bunu bir test denetler.
- Bahçede altı bank var. Meydanın bank kurucusu (`benchParts`) kullanılır.
- Bütün yerleşim `src/config/garden/` altındaki veri dosyalarındadır.
  - Engeller (`gardenObstacles`) aynı veriden türer. Direk, dere ve kemer konumları için kurucuyla ortak yardımcılar kullanılır.
  - Testler şunları denetler:
    - tarhlar yollarla, suyla ve yapılarla çakışmaz;
    - iki kapı, varış noktası, köprünün iki ucu, pergolanın altı ve havuz kenarı A\* ile birbirine ulaşılabilir;
    - dere yalnızca köprüden geçilir.

### Çiçekler

- Yedi yeni tür `src/three/builders/flowers/` altında saf kurucudur: lale, lavanta, papatya, gelincik, ortanca, süsen ve ayçiçeği. Gül mevcut kurucudur.
- Her tür y = 0'da duran düşük üçgenli bir **öbek** üretir: yaklaşık 50–110 üçgen.
- Çiçek başları bilinçli olarak büyüktür, çünkü kamera tarhlara 20–40 m uzaktan bakar.
- Ölçüler `FLOWER_SPECIES` içindedir (`config/flowers.ts`).
- Tarhlar çıplak toprak değildir. Her tarhı yapraklı alçak bir tümsek kaplar:
  - seyrek bir ızgaradır;
  - yüz başına düz renklidir;
  - renklerinin bir kısmı tarhın çiçek rengine çalar.
  - Öbeklerin ayağı tümseğin yüksekliğini izler.

### Plandan sapma: tür başına instanced ağ yerine malzeme başına birleşik ağ

- `instantiate` örnek rengini bütün ağa uygular, yeşil sap da çiçeğin rengine boyanırdı.
- Tür başına sap ve çiçek için ayrı ağ 16 çağrı ederdi.
- Bahçe bu yüzden mevcut desenle **malzeme başına bir ağa** birleşir: `petals`, `leaves`, `canopy`, `flat`, `stone` ve `timber`. Bu altı çağrı eder, kabukla birlikte dokuz.
- Üçgen sayısı instancing ile aynıdır. Bedeli, CPU'da birleşik geometridir: yaklaşık 5,4 MB.
- `MeshBatch.toMesh` birleştirdikten sonra parça listesini boşaltır. Aksi halde parçalar kurulum kapanışları üzerinden oturum boyunca ikinci bir kopya olarak bellekte kalıyordu (yaklaşık 5,7 MB).

### Bütçe

- Bahçenin bölge bütçesi **25 çağrı ve 45 000 üçgen**dir. Diğer bölgeler 30 000'de kalır.
- Ölçülen değerler (kabuk dahil):

  | Katman                            | Çağrı | Üçgen  |
  | --------------------------------- | ----- | ------ |
  | Orta ve yüksek katman             | 9     | 43 944 |
  | Düşük katman (`foliageScale` 0,5) | 9     | 25 689 |

- `foliageScale` artık bölge kurulumuna da geçer: `Experience` → `Districts` → `districtBuildStages`.
  - Düşük katman tarh öbeklerini ve gül çalılarını seyreltir.
  - Yollar, su, köprü, banklar ve tümsekler aynen kalır.
- Bakış noktası ölçümü (`measure-scene-budget.mjs --viewpoints`, üretim, 1440 × 900):

  | Bakış noktası | Orta katman  | Yüksek katman |
  | ------------- | ------------ | ------------- |
  | Doğma noktası | 96 / 121 561 | 96 / 123 541  |
  | Bahçe         | 49 / 103 173 | 49 / 105 153  |
  | Park          | 69 / 111 815 | 69 / 113 795  |

- Bahçeden görülen sahne 12A'dakinden ucuzdur (54 / 126 100). Eski gül bahçesinin yuvarlatılmış çiti (8 700 üçgen) kalktı. Kamera bahçenin içinden baktığı için içeriğin bir kısmı da görüş alanının dışında kalır.

### Aşamalı içerik kurulumu

- `DISTRICT_CONTENT` artık `{ steps, finish }` döndürür (`builders/districtContent.ts`). Her adım ayrı bir `BuildStage` olur.
- Adımlar yalnızca bellekte geometri toplar. Ağlar son adımlarda birleşir. Grup, ancak bütün adımlar bittiğinde sahneye eklenir. Yarıda iptal edilen kurulum ekran kartına hiçbir şey yüklememiş olur.
- `Districts.tsx` aşamaları boşta geri çağrısının içinde kurar, böylece kurulum bitince aşamalara hiçbir şey tutunmaz.
- Bahçe **43 adımda** kurulur:
  - yollar;
  - su: havuz, havuz canlıları, dere ve köprü;
  - pergola ve banklar;
  - kemer;
  - her gül tarhı iki adım;
  - tarh planı, üç tümsek adımı, on altı öbek adımı;
  - birleştirme.
- Sıcak Node ölçümünde en uzun adım 6,5 ms, ilk soğuk çalışmada yaklaşık 15 ms.
- İlk sürüm 18 adımlıydı. Tarayıcıda 4 ve 6 kat yavaşlatılmış işlemcide 100–150 ms'lik uzun görevler verdi, bu yüzden adımlar küçültüldü. Yeni adımlarla yavaşlatılmış tarayıcı ölçümü tekrarlanmadı (bkz. Notlar).
- Testler bunları denetler:
  - son birleştirme adımlarından önce sahnede kabuktan başka ağ olmaz;
  - sonunda tam olarak altı adlı bahçe ağı bulunur;
  - yarıda iptal edilen kurulum hiçbir şey bırakmaz.

### Görsel düzeltmeler

- **Zemin dikişi.** Yakın arazi halkası (döşeme malzemesi ve doku) uzak arazinin düz malzemesiyle 66 m'de buluşuyordu. Dokunun ortalama rengi bu halkayı koyulaştırıp kahverengiye çekiyordu.
  - Halka, çayıra geçtiği yerde bu etkinin tersiyle aydınlatılır (`pavingTextureTint`, `TEXTURES.paving.meanColor`). Dokusuz katmanlarda bu kapalıdır.
  - Bahçe zemini yeni `land` yüzeyini kullanır: arazinin kendi rengindeki ızgara. Böylece bahçe zemini gece de araziyle birlikte kararır.
  - Park zemini değişmedi.
- **İşaret halkası** (`CharacterBeacon`). Karakter durunca soluklaşır ve küçülür: opaklık 0,35, ölçek 0,75. Yürürken tam görünür. Hareketi azalt açıkken geçiş yapmadan son duruma atlar. Dar ekranda artık varış noktasından görülen kemeri ve tarhları örtmez.
- **`bar()`** (`playground/parts.ts`). x düzleminde inen çubukların eğimi ters dönüyordu. Artık yön dörtlüğüyle kurulur. Gül kemerinin tepesi bundan bozuktu.
- **Diğerleri:**
  - kuş banyosunun suyu taşın üstüne çıktı;
  - dere havuzların 3 mm üstüne kaldırıldı (z-fighting);
  - `flat` ağı gölge düşürür (kemer);
  - bordürler zeminden başlar.

### Notlar

- Kalite katmanı değişince bahçe yaklaşık 3–5 saniye görünmez (gecikme ve boşta bekleme yeniden uygulanır). 12A'daki not geçerli; 12C ya da 13'e kaldı.
- Yeni adım boyutlarıyla yavaşlatılmış işlemcide tarayıcı ölçümü 13'te (performans) tekrarlanmalı.
- Dar ekranda kameraya yakın ağaçlar bahçenin kenarlarını örtüyor. Bölge görünümünde araya giren ağaçların soluklaştırılması sonraya kaldı.
- "Bahçe" etiketi 390 px'te pergolanın doğu ucunun üstüne düşüyor; okunaklı.
- Metin alternatifi bahçeyi, dereyi ve köprüyü anlatıyor. Parkın yeri "Meydanın güneybatısında, sahil yolunun batı ucunda" olarak düzeltildi.
- `e2e/interaction.spec.ts` içindeki kontrol ipucu testi tam set yüklüyken bir kez düştü, tek başına geçiyor. Zamanlamaya bağlı; kapsam dışı.

## Ek: Aşama 12C, park (2026-11-14)

> Plan: çitli bir oyun parkı. Kauçuk ve kum zemin; salıncak, kaydırak (tırman ve kay), binilen tahterevalli, monkey bar (asılarak geçiş), tırmanma kulesi, kum havuzu ve banklar. Sahibin isteği: "Park ve gymde bazı aletler kullanılabilsin."

### Yerleşim

- Bütün park verisi `src/config/park/` altındadır: `layout`, `equipment`, `decor`, `apparatus`, `fit`, `usables` ve `obstacles`. Eski `config/playground.ts` buraya taşındı ve silindi.
- Kuzey kapısından inen bir ana yol parkın ortasındaki halka yola bağlanır. Halkadan dört kol ayrılır.
- Alanlar ayrı zemin pedlerinin üstündedir:
  - kuzeybatıda üç oturaklı salıncak, kırmızı kauçuk;
  - kuzeydoğuda tırmanma kulesi ve kaydırak, kum;
  - ortada monkey bar, mavi kauçuk;
  - güneybatıda tahterevalli ve iki yaylı at, yeşil kauçuk;
  - güneydoğuda 6 m'lik kum havuzu.
- Kenarlarda alanlara bakan altı bank, dört gölge ağacı, altı fener, dört çöp kutusu ve bir çeşme vardır.
- Varış noktası halka yolun güneyine (z = 80,8) taşındı. Kamera kuzeye baktığı için aletler önde görünür.
- Güney ortadaki gölge ağacı kaldırıldı. Kamera ile varış noktası arasında kalıyor, karakteri ve monkey barı örtüyordu (görsel denetim).
- Engeller (`parkObstacles()`) aynı veriden türer. `navigation.ts` artık bunu kullanır.

### Ölçüler karaktere göre

- Karakter 1,3 kat büyük çizilir. Bu yüzden aletler gerçek ölçüden büyüktür.
- `fit.ts` çizilen gövdenin ölçülerini iskeletten çıkarır. Monkey bar yüksekliği ve asılma pozu buradan türer.
  - Raylar 3,15 m'de, basamaklar onların üstündedir (`MONKEY_BARS_RUNG_Y`). Eller basamağı tutar, ayaklar yerden yaklaşık 0,6 m yukarıda sarkar.
  - İlk sürümde bar 3,0 m'deydi ve tutuş ray ortasına göre hesaplanıyordu. Görsel denetimde karakter asılı değil, parmak ucunda duruyor gibi görünüyordu.
  - Raylar şapkanın kenarı değmesin diye ortadan 0,55 m açıktır. Basamak 0,65 m'dir, böylece basamaktan barlara uzanılır.
  - Testler şunları denetler: eller basamakta, ayaklar en az 0,5 m yukarıda, basamaktan barlara uzanılabiliyor.

### Binme ve kullanma

- **Oturaklar:** `Seat.swing` genel bir `ride: { pivotName, offset, yawDeg }` alanına dönüştü. Oturak türleri `bench`, `swing` ve `seesaw`'dur.
  - Park bankları ve tahterevallinin iki ucu da oturaktır.
  - Tahterevallinin açısı saf `seesawTilt` fonksiyonundan gelir. Boşken dinlenme eğiminde durur; ucu pedin üstüne değer.
  - Binilince kosinüsle iner-çıkar, böylece sarsıntısız başlar. Salınım ilk tepeden sonra dinlenme eğiminin %55'ine iner (`ridePeakShare`). Böylece alçak oturak yaklaşık 0,38 m'nin altına inmez.
  - Binen karakter dizlerini kaldırır ve bacaklarını tahtanın iki yanına açar (`seesawLegs`). Kalça oturağa bu pozun kendi kalça yüksekliğiyle oturur. Bir test, oturduktan sonra tabanların iki uçta da yerin altına inmediğini denetler.
  - Hareketi azalt açıkken dinlenme eğiminde kalır.
  - `WorldMotion` boş tahterevalliyi dinlenme eğimine geri getirir.
- **Rota betikleri** (`three/life/apparatus/`): kaydırak ve monkey bar oturak değildir, birer rotadır. Bunun için yeni bir `SquareTarget` türü (`apparatus`) ve yeni bir aktivite türü (`using`) eklendi.
  - Rota, config'deki anahtar noktalardan kurulur. Her parçanın bir duruşu ve bir hızı vardır; hız parça içinde düzgünce değişir (kaydırakta 0,6'dan 5,5 m/s'ye).
  - `sampleRoute` saf bir fonksiyondur ve test edilir.
  - Kaydırak: merdiven (`climb`), platform, oluk (`slide`, eğime yaslanır), koşarak çıkış. Yaklaşık 6,5 s sürer.
  - Olukta oturan gövde kalça yüksekliği kadar indirilir. İniş eğimle birlikte (`turnS` boyunca) gelir ve gider. İlk sürümde bir karede iniyordu, düz bacaklar platformun içinden geçiyordu.
  - Monkey bar: basamak (`climb`), barlar boyunca el el (`hang`), iniş. Yaklaşık 8 s sürer.
  - Gövde her kare `sim.mount` ile yerleştirilir. `follower.x/z` gövdenin yere izdüşümünü izler, böylece kamera takip eder.
  - Bitince karakter çıkış noktasında ayakta durur.
  - Yarıda kesilirse (tuş, "Kalk") gövde çıkış noktasına konur.
  - Rota sürerken yere ya da bir eve tıklanırsa karakter önce çıkışa konur, yeni yürüyüş oradan planlanır. Aksi halde yürüyüş rotanın ortasından planlanıyor ve sonraki karede karakter yolundan koparılıyordu.
  - Hareketi azalt açıkken rota canlandırılmaz; gövde doğrudan çıkışa konur.
- **Pozlar:** dört yeni duruş eklendi: `seesaw`, `climb`, `hang` ve `slide`. Asılma ve tırmanmada "kalça alttaki ayağa göre iner" kuralı uygulanmaz. Açılar `CHARACTER.pose.postures` içindedir.
  - Bir duruştan doğrudan başka birine geçilince (merdivenden barlara) iki duruş arasında çapraz geçiş yapılır (`fromPosture`, `postureCrossfade`). Böylece bacaklar ve kollar bir karede sıçramaz.

### Klavye: "Aletler" ve "Kalk"

- Sahne ile arayüz arasındaki köprü `store/activity.ts`'tir.
  - Sahne şunları yazar: oyuncunun bölgesi, kullandığı şey ve biten rota. Hepsi tek bir yazımla ve yalnızca değişince yazılır. Bir rota bitince `active` boşalır ve `completed` aynı anda dolar; böylece duyuru "Kalkıldı." değil "Kaydıraktan kayıldı." olur.
  - Arayüz, bir nonce ile istek yazar.
  - `three/life/ActivityBridge.tsx` isteği tıklama gibi yerine getirir. Yürünemeyen durumlarda (kapı geçişi, diyalog, gizli karakter) isteği reddeder.
- **Yer:** "Aletler" ve "Kalk" alt barda değil, barın sağ ucunun üstünde yüzen bir köşede durur (`ActivityStatus.tsx`). Plandan sapma budur.
  - İlk sürümde "Aletler" barın yedinci girişiydi. Görsel denetimde 390 px'te yazılı girişler 46 px'e sıkıştı ve "Paylaşımlar" komşu girişlere taştı. 1440 px'te bile "Ana Sayfa" iki satıra düştü.
  - Bar böylece her yerde 12A'daki altı girişinde kalır.
  - Sekme sırasında bardan sonra gelirler.
- **"Aletler":** açılır düğme (`ActivityControls.tsx`), yalnızca kullanılabilir şeyi olan bir bölgede görünür. Liste `DistrictMenu` deseniyle aynıdır. Düğme adları görünen adla başlar ("Kaydırak: karakter kayar").
  - Liste yüzen grubun sağ kenarına yaslanır, ekran genişliğini aşmaz.
  - Yüksekliği düğmenin üstündeki boşlukla sınırlıdır, sığmazsa kayar. Erişilebilirlik denetiminde 200% yakınlaştırmada (640 × 360) ilk seçenek ekranın üstünde kalıp görünmeden odak alıyordu (WCAG 2.4.11, 1.4.10).
  - Karakter odak "Aletler"deyken parktan çıkarsa düğme kaybolur ve odak sayfanın ana bölgesine geçer.
- **"Kalk":** bir şey kullanılırken "Aletler"in yanında çıkar.
  - Escape de karakteri kaldırır (başka bir denetim tuşu önce kullanmadıysa).
  - Odak "Aletler" düğmesine döner. Bu, "Kalk" odaktayken rota kendiliğinden bittiğinde de olur; odak sayfaya düşmez.
  - Odak ancak düğme gerçekten kaybolunca taşınır. Reddedilen bir istek (diyalog, geçiş) odağı yerinde bırakır.
  - Odağın düğmede olup olmadığı belgedeki `focusin` ile izlenir (`useFocusHandOff`), çünkü kaldırılan bir öğenin `blur` olayına güvenilemez.
- Kibar bir canlı bölge duyurur: "Tahterevalliye binildi.", "Kaydıraktan kayıldı.", "Monkey bardan geçildi.", "Kalkıldı." (WCAG 4.1.3).
- Liste config'den okunur (`DISTRICT_USABLES`). 12D ve 12F kendi listelerini buraya ekler.

### Kurulum ve bütçe

- Park 12B desenine göre `createParkBuild` ile adım adım kurulur:
  - yollar ve zemin pedleri;
  - alet grupları;
  - banklar, ağaçlar ve sokak eşyaları;
  - hareketli parçalar;
  - birleştirme.
- Malzeme başına üç birleşik ağ vardır: `park:flat`, `park:timber` ve `park:canopy`. Bunlara üç salıncak oturağı ve tahterevalli tahtası eklenir. Hareketli parçalar gölge düşürmez.
- Düşük katman yalnızca zorunlu ağaçları, fenerleri ve çöp kutularını kurar. Aletler ve banklar her katmanda tamdır.
- Parkın kendi ölçüsü (kabuk hariç):

  | Katman                | Çağrı | Üçgen  |
  | --------------------- | ----- | ------ |
  | Orta ve yüksek katman | 10    | ~6 700 |
  | Düşük katman          | 10    | ~4 600 |

  Kabuk 3 çağrı ekler. Bölge bütçesi (25 çağrı ve 30 000 üçgen) değişmedi.

- Bakış noktası ölçümü (`measure-scene-budget.mjs --viewpoints`, üretim, 1440 × 900):

  | Bakış noktası | Orta katman  | Yüksek katman |
  | ------------- | ------------ | ------------- |
  | Doğma noktası | 96 / 121 561 | 96 / 123 541  |
  | Bahçe         | 49 / 103 173 | 49 / 105 153  |
  | Park          | 72 / 112 091 | 72 / 114 071  |

### Probe ve testler

- Probe `life` alanı şunları kazandı: `using` aktivitesi, `apparatus`, `posture` ve `usableScreen`. `swingScreen` korundu.
- `e2e/park.spec.ts` şunları sınar: tahterevalli, kaydırak, monkey bar, klavyeyle "Aletler" → "Tahterevalli" → "Kalk", Escape ve axe.

### Notlar

- Tırmanma kulesinin ağı ve kum havuzu süstür. Kuleye tırmanma ayrı bir poz zinciri ister; sonraya kaldı.
- "Bölgeler" listesiyle başka bir bölgeye gidilirken karakter rotanın ortasındaysa, gövde o noktadan yere iner ve yürür. Bir karelik bir sıçramadır; ileride yürüyüş başlamadan önce çıkışa konabilir.
- Tahterevallinin alçak ucuna (`seesaw:0`) oturulurken, oturmanın ilk yarım saniyesinde tabanlar bir an zemine girer: tahta henüz dinlenme eğimindedir.
- Monkey barda eller basamakların yaklaşık 5 cm altında kalıyor (tutuş ray ortasına göre hesaplanıyor). Basamağa tırmanırken gövde üst katmanın ön kenarından kısa bir an geçiyor. Kollar barlarda basamak aralığıyla değil serbest saatle değişiyor. Üçü de küçük görsel ayrıntı; sonraya kaldı.
- Oturan karakter bar yürüyüşüyle (bölge ya da bağlantı) başka bir yere gönderilirse yürüyüş oturağın engelinin içinden başlar. Bu 12C'den önce de böyleydi.
- `SquareLifeDriver` probe için her karede kullanılabilirlerin noktalarını yeniden ayırıyor; yalnızca test probe'u içindir, Aşama 13'te önbelleğe alınabilir.
- Katman değişince bölgelerin 3–5 s kaybolması (12A ve 12B notları) Aşama 13'e kaldı.
- Görsel denetimden kalanlar:
  - karakterin kılıcı tahterevallide yere, kaydırak platformunda korkuluğa değiyor (alet kullanırken kılıç toplanabilir);
  - kaydıraktan sonra kamera bir ağaç tacının arkasında kalabiliyor (araya giren ağaçların soluklaştırılması 12B notunda da var);
  - "Aletler" listesinde "Bölgeler" listesindeki gibi simgeler yok.
- "Monkey bar" adı sahibin kullandığı İngilizce addır. Ekran okuyucu Türkçe okur (WCAG 3.1.2). Türkçe bir ad ("maymun barı") sahibin kararına bırakıldı.

## Ek: Aşama 12D, açık gym ve sahil (2026-11-14)

> Plan: Miami Beach tarzında, içine girilebilen bir açık gym. Kum sahil, palmiyeler, kauçuk zeminli ve korkuluklu bir platform. Kullanılabilir aletler: barfiks, bench press, mekik sehpası. Süs aletleri: paralel bar, halkalar, squat rack, dambıl rafı.

### Yerleşim

- Bütün gym verisi `src/config/gym/` altındadır: `layout`, `equipment`, `stations`, `fit`, `decor`, `obstacles` ve `usables`. Engeller (`gymObstacles()`) aynı veriden türer, `navigation.ts` bunu kullanır.
- Gym açıldı (`open: true`). Çitsizdir ve sahile açıktır; zemini kum rengidir. Varış noktası platformun güneyindedir (x 11, z 75), böylece aletler kameranın önünde görünür.
- **Platform:** x 2…20, z 55…72. Koyu yeşil-gri kauçuk; çevresinde pembe ve turkuaz boyalı, alçak bir çelik korkuluk vardır.
  - Kuzeyde kapı yolundan, güneyde varıştan, doğuda sahilden girilir.
  - Doğu açıklığı z 66–72'dedir, iskele kapısıyla (z 69) hizalıdır. Bu yüzden platform plandaki z 71 yerine z 72'ye uzandı.
- Ortadaki sırada üç istasyon durur: barfiks (x 5), bench press (x 11) ve mekik sehpası (x 16). Kuzeydeki sırada dört süs aleti vardır.
- Bench ve mekik sehpası x ekseni boyunca durur, baş batıdadır. Kameradan profil görünürler; halter plakaları daire olarak okunur.
- **Platform dışı:**
  - kum ve çim kenarında on palmiye;
  - denize bakan iki bank (oturulur);
  - bir cankurtaran kulesi;
  - bir duş direği.
- İskele koridoru (x 20…28, z 66…72) boştur. Bir test, varıştan iskele kapısı noktasına A\* ile ulaşıldığını denetler.

### İstasyonlar: yeni hedef ve aktivite

- Egzersizler rota değildir; karakter kalkana kadar tekrar yapar. Bu yüzden oturağa benzerler.
  - Yeni hedef: `SquareTarget` içinde `{ kind: "station" }`.
  - Yeni aktivite: `exercising`. Taşıdıkları: istasyon, duruş, sürüm, geçen süre, `from` ve `rep: { amount, count }`.
- **Akış:** karakter istasyonun yaklaşma noktasına yürür, `sitDownS` boyunca alete yerleşir, sonra tekrarlar başlar.
  - "Kalk", Escape, tuşla yürüme, yeni bir tıklama ya da "Aletler"den başka bir alet karakteri `from` noktasına koyar.
  - Bar bağlantısıyla ya da bölge listesiyle gidilirken de böyledir (`leaveApparatus`). Böylece yeni yürüyüş sehpanın engelinin içinden başlamaz.
- **Tekrar** (`three/life/exercise/rep.ts`): saf bir (1 − cos)/2 eğrisidir. Uçlarda dönemin %8'i kadar bekler. Dönemler: barfiks 2,2 s, bench 2,4 s, mekik 2,0 s.
  - Saat, yerleşme bittikten sonra başlar.
  - Bir tekrar tepeye varınca sayılır.
- **Gövdenin yeri** (`config/gym/fit.ts`, `exercise/place.ts`):
  - **Barfiks:** gövde asılıdır. Çekişte, kolların kısaldığı kadar yükselir ve geri çekilir; eller bar üstünde kalır (test: ±2 cm).
  - **Bench press:** gövde sırtüstü yatar (x ekseninde −90°). Halter (`gym:barbell`, ayrı hareketli ağ) iki elin ortasını izler. Baldırlar sehpanın ucundan sarkar, tabanlar yere girmez.
  - **Mekik:** gövde eğimli sehpada yatar ve gövdesi 70°'ye kadar kıvrılır.
  - Ölçüler gerçek iskeletle (`createAdventurer` + `poseAt`) test edilir.
- **Halter:** boşken `WorldMotion` onu rafına döndürür (`userData.occupied` deseni). Hareketli olduğu için gölge düşürmez.
- **Hareketi azalt açıkken** karakter alete hemen yerleşir ve ilk pozunda kalır: tekrar yapmaz, halter rafta kilitli durur.
- **Pozlar:** üç yeni duruş eklendi: `pullup`, `benchPress` ve `situp`. `PoseParams` iki yeni alan aldı:
  - `exerciseRep`: tekrar miktarı. Kalkınca son değerinde kalır ve duruş solarken sıfırlanır; kollar ve gövde bir karede sıçramaz.
  - `mounted`: asılma ve yatma duruşları kalçayı yalnız bir mount gövdeyi tutarken yukarıda tutar. Kalkınca, duruş solarken ayaklar yere iner.
- **Ortak yerleşme** (`three/life/settle.ts`): oturaklar ve istasyonlar aynı kayma ve dönüşü kullanır. Bu sırada eski bir hata düzeldi:
  - `quaternion.slerpQuaternions(a, quaternion, t)` önce `a`'yı alıcıya kopyaladığı için dönüş hiç harmanlanmıyordu; süre bitince sıçrıyordu.
  - Artık hedefin bir kopyası kullanılır. Banka, salıncağa ve tahterevalliye oturuş da artık dönerek yerleşir.
- Frame döngüsü ayırma yapmaz: `stationRoot` ve `benchBarAt` bir çıktı nesnesine yazar, `stationOf` düz bir döngüdür.

### Arayüz

- "Aletler" listesine gym girdileri eklendi (`DISTRICT_USABLES.gym`): Barfiks, Bench press, Mekik, Bank.
- Duyurular: "Barfikse asılındı.", "Bench press sehpasına yatıldı.", "Mekik sehpasına yatıldı.", "Kalkıldı.".
- "Bench press" sahibin kullandığı addır. Ekran okuyucu Türkçe okur (WCAG 3.1.2); monkey bar notundaki gibi Türkçe bir ad ("göğüs presi") sahibin kararına bırakıldı.
- Meydanın metin alternatifi gymi ve istasyonlarını anlatır.
- Probe `life` alanı şunları kazandı: `exercising` aktivitesi, `station` ve `reps`. `usableScreen` istasyonları da kapsar.

### Kurulum ve bütçe

- `createGymBuild` park desenine göre adım adım kurar: yollar ve platform, korkuluk, her istasyon, süs aletleri, palmiyeler, sahil eşyası, halter, birleştirme.
- Ağlar: `gym:flat`, `gym:timber`, `gym:foliage` ve halter. Toplam 4 çağrıdır, kabukla 7.
- Barfiks barı gerçeğinden kalın (11 cm) ve koyudur. İlk sürümde 7 cm'lik açık çelik bar, takip kamerasından kum ve gök önünde görünmüyordu.
- Düşük katman zorunlu olmayan palmiyeleri ve süsleri kurmaz. İstasyonlar ve banklar her katmanda tamdır.

  | Katman                | Çağrı (kabuksuz) | Üçgen |
  | --------------------- | ---------------- | ----- |
  | Orta ve yüksek katman | 4                | 6 804 |
  | Düşük katman          | 4                | 3 656 |

### Bölge ayrıntısı daha yakından gizlenir

- Gymden bakınca bahçe yaklaşık 92 m ötededir (gizleme sınırı 140 m). Bahçenin taç yaprakları (22 900 üçgen) ve yaprakları (14 400 üçgen) gymden görülen sahneyi bütçenin üstüne çıkarıyordu: 118 çağrı ve 172 600 üçgen.
- Bu yüzden ince ayrıntı, bölgesinden daha yakından gizlenir:
  - Gölge düşürmeyen ayrıntı ağları `userData.districtDetail` ile işaretlenir (`DISTRICT_DETAIL_FLAG`). Şimdilik bunlar bahçenin `petals` ve `leaves` ağlarıdır.
  - `updateDistrictVisibility` bu ağları 75 m'nin (aşama 18'den beri 54 m'nin) ötesinde gizler (`DISTRICT_SHELL.view.detailBeyondM`; histerezis aynıdır).
  - Ayrıntı gölge düşürmediği için statik gölge haritası yeniden çizilmez.
  - O mesafeden çiçekler zaten nokta kadardır. Yollar, su, ağaçlar ve banklar görünür kalır.

### Ölçüm yöntemi düzeltildi

- `measure-scene-budget.mjs --viewpoints` yazılım GL'de saniyede yaklaşık 1 kare çizer. URL'de katman verilmezse kalite izleyicisi katmanı düşük katmana indiriyor. Bu yüzden 12B ve 12C eklerindeki "orta katman" sütunları gerçekte düşük katmanı ölçüyordu.
- Bir karşılaştırma bunu doğruladı: 12C commit'inin üretim derlemesi, GPU'lu tarayıcıda `?quality=medium` ile parktan 88 / 159 691 ölçtü (ekteki değer 72 / 112 091). Yani park görünümü 12C'de de sınırdaydı; yüksek katmanda 161 673 ile aşıyordu.
- Aşağıdaki değerler GPU'lu tarayıcıda, katmanı URL ile sabitleyerek, üretim derlemesinde, 1440 × 900'de ve hareketi azalt açıkken alındı (çağrı / üçgen):

  | Bakış noktası | Düşük katman  | Orta katman   | Yüksek katman |
  | ------------- | ------------- | ------------- | ------------- |
  | Doğma noktası | 93 / 99 853   | 96 / 121 563  | 96 / 123 543  |
  | Bahçe         | 52 / 106 032  | 55 / 145 937  | 55 / 147 917  |
  | Park          | 83 / 99 136   | 86 / 122 378  | 86 / 124 358  |
  | Gym           | 113 / 110 126 | 116 / 135 324 | 116 / 137 304 |

- Gym görünümü 120 çağrının 116'sını kullanır. 12E'nin iskelesi ve teknesi buradan görüneceği için çağrı payı dardır (bkz. Notlar).

### Probe ve testler

- `e2e/gym.spec.ts` şunları sınar:
  - fareyle barfiks (tekrarlar sayılır) ve "Kalk";
  - mekik;
  - klavyeyle "Aletler" → "Bench press" → Escape;
  - sahildeki bank;
  - hareketi azalt açıkken tekrar olmaması;
  - axe.
- Test, tıklamadan önce karakterin durmasını ve tıklama noktasının sabitlenmesini bekler. Bölge kapıda (z 50) başlar, varış noktası 25 m içeridedir. İlk sürüm kamera hâlâ kayarken tıklıyordu.
- Masaüstü ve mobil projede `gym`, `park`, `districts` ve `life` testlerinin hepsi geçti (GPU, 2 worker).
- Bench press yaklaşma mesafesi değiştikten sonra `gym` testleri güncel derlemede yeniden koştu: 12/12 geçti (masaüstü ve mobil).

### Erişilebilirlik ve performans denetimi

Denetim üretim derlemesinde, GPU'lu tarayıcıda ve `?quality=medium` ile yapıldı. Kritik bulgu çıkmadı.

- **Klavye ve duyuru:**
  - Odak sırası mantıklıdır: "Bölgeler", "Aletler", sonra "Kalk".
  - Liste açılınca odak ilk alete gider. Ok tuşları, Home ve End çalışır.
  - Bir alet seçilince ya da "Kalk"a basılınca odak "Aletler"e döner.
  - Listeyi kapatan Escape karakteri kaldırmaz.
  - Odak halkası 2 px'tir ve hedefler 44 px yüksekliğindedir.
  - Durum satırı başlangıcı ve kalkışı duyurur, tekrarları duyurmaz.
  - 320 px genişlikte yatay kaydırma ve çakışma yoktur.
- **Bütçe günün saatine göre değişir.** Gym görünümü gündüz 117, gece 118, akşam 119 çağrıdır (üçgen 135 400–135 600). Gece fener ışık havuzları ve ateş böcekleri birer çağrı ekler. Bakış noktası tablosu yalnızca hareketi azalt açıkken alınan değerleri gösterir.
- **Ayrıntı gizleme çalışır.** Gymden bakınca bahçenin `leaves` ve `petals` ağları gizlidir. Gizleme olmasaydı görünüm yaklaşık 172 900 üçgen olurdu.
- **Kare başına bellek ayırma yok:**
  - `settle.ts`, `exercise/rep.ts`, `exercise/place.ts`, `stepExercise` ve `settleBarbell` modül düzeyindeki geçici nesneleri kullanır.
  - Gym ağları bölgeden çıkınca serbest bırakılır.
- **Bellek:** İlk "meydan → ev → meydan" turundan sonra geometri sayısı 136'dan 144'e, doku sayısı 21'den 22'ye çıkar. Sonraki iki turda sayılar sabit kalır. Bu bir sızıntı değildir; büyük olasılıkla oda varlıkları bilerek önbellekte tutuluyor (12D'den bağımsız).

### Notlar

- **12E için çağrı payı dar.** Gym görünümü gece ve akşam 118–119/120 çağrıdır. İskele ve tekne birkaç çağrı ekleyecek. Seçenekler:
  - ayrıntı mesafesini başka bölgelere (park ağaçları, gym palmiyeleri) ve meydanın küçük eşyalarına (fenerler, gece ışık havuzları) yaymak;
  - üç yelkenlinin her birini (3 malzeme) köşe renkli tek malzemeye indirmek (6 çağrı kazandırır);
  - uzaktaki bölgelerin kabuklarını tek ağda birleştirmek.
  - Bakış noktası ölçümüne gece ve akşam da eklenmeli; en kötü durum oradadır.
- **"Bench press" Türkçe okunur.** Ekran okuyucu bu adı Türkçe sesletir (WCAG 3.1.2). Spor salonu ağzı olduğu için kabul edilebilir. Yine de istenirse listedeki görünen etiket `<span lang="en">` ile sarılabilir. Adların değişmesi sahibin kararına bırakıldı.
- **Ölçüm betiği:** `measure-scene-budget.mjs --viewpoints` katmanı URL ile sabitlemeli (`--query "quality=medium"`). Yoksa yazılım GL'de kendiliğinden düşük katmana iner. Betiğin düzeltilmesi Aşama 13'e (performans) kaldı.
- **Yerleşme ve kalkış:**
  - Gövde, yerleşirken tabanları çevresinde döner. Sehpaya yatarken bir an minderin içinden geçebilir.
  - Kalkış ters bir yerleşme değildir; yatıştan ayağa bir karede geçer. Oturaklarda da böyleydi.
- **Görsel ayrıntılar:**
  - Sırtüstü yatışta şapkanın kenarı mindere biraz giriyor.
  - Yatarken boşta sallanma ve nefes de sürüyor.
  - Barfiksin tepesinde şapkanın kenarı barı kesiyor.
  - Bench press'te yakın halter plakası ve raf direği kolları örtüyor; halter daha çok iner-çıkar bir plaka olarak okunuyor.
- **Görsel denetimden kalanlar:**
  - Varsayılan kamera mesafesinde karakter dar ekranda 15–25 px boyunda; üç egzersiz birbirine benziyor. Egzersiz başlayınca kameranın yaklaşması ayrı bir karardır (parkta da yaklaşmıyor).
  - Pembe ve turkuaz boyalar meydanın ve parkın yumuşak renklerinden canlıdır. Bu, sahibin istediği "Miami Beach tarzı" için bilinçli bir seçimdir; değişmesi sahibin kararına bırakıldı.
  - Bench press'ten kalkınca karakter halterin ucunun yanında duruyordu. Yaklaşma mesafesi 2,1 m'den 2,5 m'ye çıkarıldı.
  - Giriş kemerinin tabelası boş, cankurtaran kulesinde pencere yok; küçük süs ayrıntıları sonraya kaldı.
- Bir eve giden yürüyüşte (bar bağlantısı) oturan karakter hâlâ oturağın içinden yola çıkar. İstasyonlar için bu düzeltildi; oturaklar için sonraya kaldı.
- Gym yaklaşma noktaları dünya z ekseninde ötelenir. Bugünkü dönüşler (0° ve 90°) için doğrudur; bir alet döndürülürse `itemPoint` ile türetilmeli.

## Ek: Aşama 12E, iskele ve tekne (2026-11-15)

> Plan: önce bütçe kazançları ve 12D'den kalan kusurlar (bölüm A), sonra gymin sahilinden denize uzanan, üzerinde yürünebilen bir iskele ve ucunda binilip sürülen bir motorlu tekne (bölüm B). Ayrıntılı plan ve A bölümünün sonuçları `docs/plans/stage-12e-pier-boat.md` içindedir. Araç simülasyonu ve sürüş ADR-0020'dedir.

### Bütçe kazançları (bölüm A)

- **Yelkenliler tek malzeme:** her yelkenlinin üç parçası köşe renkli tek bir ağdır (`toFlatColor`). 6 çağrı kazandırdı.
- **Meydanın küçük eşyası uzaktan gizlenir:** fenerler, saksılar, eşyalar, çiçek çalıları, gece ışık havuzları ve ateş böcekleri 60 m'nin ötesinde gizlenir (`SQUARE_DETAIL_FLAG`, histerezis 10 m).
  - Bir birim testi, meydanın gölgesi çizilirken bu eşyaların hep görünür olduğunu sabitler.
- **Gym görünümü 116 çağrıdan 97'ye indi.**
- **Telefon düzeltmesi:** dar ekranda kamera uzaklık ölçeği kadar uzaktadır (390 × 844'te 4,66). Bütün görünürlük sınırları artık bu ölçekle büyür. 12D'de oyuncu bahçedeyken bahçe gizleniyordu.
- **Ölçüm betiği:** `--time day|evening|night`, `--gpu` ve katman verilmezse `quality=medium`. 12D notundaki "akşam +2 çağrı" farkı, katman sabitlenmemiş ölçümün gürültüsüydü.

### İskele (bölüm B)

- **Veri:** `src/config/pier/` içindedir: `layout`, `decor`, `boat`, `obstacles` ve `usables`. Engeller (`pierObstacles()`) aynı veriden türer.
- **Yer:** iskele açıldı (`open: true`).
  - Güverte x 28…60'ta, 4 m enindedir (z 67…71). Ucunda bir baş platform vardır (x 60…68, z 65…73).
  - Batı kapısı (z 69) gymin tahta yoluna bağlanır.
  - Varış noktası güvertenin ortasıdır (x 52, z 69). Tekne buradan önde ve sağda görünür.
- **Süsler:** iki yanda fener direkleri, denize bakan iki bank (oturulur), babalar, bir can simidi ve halat korkuluk. Düşük katmanda süslerin bir kısmı kurulmaz; güverte, banklar ve tekne her katmanda tamdır.
- **Kabuk:** suyun üstündeki bölge zemin ağı çizmez, çünkü zemin güvertedir.
- **Plandan sapma, tıklama düzlemi:** plan "güverteye tıklanınca hiçbir şey olmuyor" diyordu. Ama tıklama, yer düzlemiyle analitik olarak kesişir; görünmez `ground-pick` ağı okunmaz. Güverte tıklamaları ek bir şey yapmadan çalışıyordu. Eklenen `ground-pick:water` ağı bu yüzden kaldırıldı.
- **Eski kısa iskele ve ilk yelkenli yerinde kaldı.** Tekne için birer engeldir.
- **Kurulum:** `createPierBuild` adım adım kurulur. Dört ağı vardır: `pier:planks`, `pier:timber`, `pier:flat` ve `pier:glass` (fener başları gece parlar, ışık havuzu yoktur). Bölge bütçesi (25 çağrı / 30 000 üçgen) üç katmanda birim testle denetlenir.

### Bakış noktası ölçümü

- **Koşullar:**
  - `measure-scene-budget.mjs --gpu --viewpoints --time <saat> --query quality=<katman>`;
  - GTX 1650 SUPER, 1440 × 900;
  - hareketi azalt açık.
- **Ölçüm** (çağrı / üçgen):

  | Bakış noktası | Orta, gündüz  | Orta, akşam   | Orta, gece    | Düşük, gece  | Yüksek, gece  |
  | ------------- | ------------- | ------------- | ------------- | ------------ | ------------- |
  | Doğma noktası | 94 / 121 563  | 94 / 121 563  | 96 / 121 625  | 93 / 99 915  | 96 / 123 605  |
  | Bahçe         | 55 / 145 937  | 55 / 145 937  | 57 / 145 999  | 54 / 106 094 | 57 / 147 979  |
  | Park          | 75 / 100 878  | 75 / 100 878  | 75 / 100 878  | 72 / 77 636  | 75 / 102 858  |
  | Gym           | 103 / 112 186 | 103 / 112 186 | 103 / 112 186 | 100 / 86 272 | 103 / 114 166 |
  | İskele        | 86 / 102 342  | 86 / 102 342  | 86 / 102 342  | 82 / 76 062  | 86 / 104 322  |

- Gym görünümü 97'den 103'e çıktı: iskele ile tekne görünüme girdi. Planın ayırdığı payın içindedir.
- Açık denizde, tekne sürülürken (orta katman, gece): 22–40 çağrı, 36 000–66 000 üçgen.
- Her yerde sınırın içinde: ≤ 120 çağrı, ≤ 160 000 üçgen.

### Probe ve testler

- **Probe:** `life.activity: "driving"`, `life.vehicle` ve `life.usableScreen.boat`.
- **Birim testleri:**
  - `pier.test.ts`: güverte bölgenin içinde; gym varışından iskele varışına ve biniş noktasına A\*; banklara ulaşım; bütçe; tekne ve yelkenliler tek ağ.
  - Eski testler iskelenin açılmasına göre güncellendi: `districts.test.ts`, `navigation.test.ts` ve `squareLife.test.ts`.
- **E2E:** `e2e/pier.spec.ts`, masaüstü ve telefonda yeşil.
  - Tam takım bir kez çalıştı (GPU, 2 worker): 654 geçti, 7 kaldı. Altısı yeniden çalıştırınca ya da GPU olmadan geçti. Kalan biri 12E'den önce de bozuktu (aşağıdaki notlar).

### Notlar

- **`room.spec.ts:251` telefonda hep kalıyor (12E'den bağımsız).**
  - Test, fare-bakış katmanını (`[data-room-look="false"]`) bekliyor. Ama `RoomLookOverlay` dokunmatik ekranda hiç çizilmiyor (`coarse`).
  - `3243ed8`'den beri böyle. Test, telefonda bu adımı atlamalı.
- **`quality.spec.ts` (yüksek katman, telefon) yalnızca GPU'da kalıyor.** ANGLE d3d11 gölgelendirici derleyicisi X4122 ve X4008 uyarıları yazıyor. Testin GPU uyarı süzgeci bu ikisini kaçırıyor. Yazılım GL'de geçiyor.
- **Bilinen aşım (Aşama 13'e):** 1440 px'te, orta katmanda, en uzak zoom'da doğma noktası 109 / 168 302 ölçüyor. 12E'den önce de vardı.
- **Denetimden kalanlar (kritik değil):**
  - Telefonda (390 × 844) tekne yaklaşık 30–40 px geniş. Binmek için dokunma çalışıyor, ama hedef küçük. Sürerken tekne bir nokta kadar kalıyor. Dar ekranda iskele ve sürüş için kamera yaklaşabilir.
  - Gece güverte neredeyse kararıyor: fenerler parlıyor ama tahtalara ışık düşürmüyor. Kıyı da gece düz gri görünüyor. Görsel kalite aşamasına kaldı.
  - "Aletler" listesinde simge yok; "Bölgeler" listesinin her satırında var (12C'den).
  - 768 ve 390 genişlikte açık "Bölgeler" listesi "Aletler" düğmesini örtüyor; düğme saydam camın arkasından soluk görünüyor (12C'den).
  - Teknenin simülasyon sayıları meydanın arayüz parçasına giriyor (`config/usables` → `config/pier/usables` → `config/pier/boat`). Adları küçük bir dosyaya ayırmak 1–2 kB (gzip) kazandırır.
  - Dümen suyu izi bir oda açıkken de her kare güncelleniyor. Bellek ayırmıyor; yine de `active` ile durdurulmalı.
- **Bellek:** "iskele, binme, sürme, eve gitme, dönme" turu dört kez yapıldı. Geometri sayısı 136 → 168 → 168, doku sayısı 21 → 26 → 26 oldu: ilk oda ziyaretinden sonra sabit kalıyor. Yığın 16,2 → 17,6 MB. Sızıntı yok.

## Ek: Aşama 12F, lunapark (2026-11-15)

> Plan: önce 12E'den kalan sorunlar (bölüm A), sonra üç binilen aleti olan bir lunapark (bölüm B). Ayrıntılı plan, A ve B sonuçları `docs/plans/stage-12f-lunapark.md` içindedir. Aletlerin hareketi ve binme ADR-0020'nin "Ek: binilen aletler" bölümündedir.

### Yerleşim

- **Veri:** `src/config/lunapark/` içindedir: `layout`, `wheel`, `carousel`, `ship`, `decor`, `rides`, `names`, `usables` ve `obstacles`. Engeller (`lunaparkObstacles()`) aynı veriden türer ve `NAV_SOURCE.base`'e eklenir.
- **Bölge açıldı** (`open: true`), x −72…−8, z 50…124. Kamera kuzeye baktığı için aletler varışın kuzeyindedir:
  - **Giriş:** kuzey kapısında (x −40, z 50) bir kemer ve ampullerden "LUNAPARK" tabelası. İçeride, batıda "BİLET" yazılı gişe.
  - **Dönme dolap:** x −56, z 64. Çark kameraya yüzünü gösterir; yarıçap 11,5 m, en üst nokta yaklaşık 26 m. 12 açık kabin, önünde biniş platformu.
  - **Atlı karınca:** x −40, z 80. Konik, fistolu tente; tek halkada 12 at.
  - **Gondol:** x −22, z 68. A ayaklar, 12 m'lik gemi doğu-batı yönünde, beş sıra oturak.
  - **Varış:** x −40, güney meydancık. Kapıdan varışa ışık zincirli ana yol, yol kenarında banklar (oturulur).
  - **12G için boş:** güney şerit (z 100…124) ve doğu kenar.
- Yazılar 5 × 7 nokta fontuyla ampullerden yazılır (`decor.ts` içinde küçük harf tablosu). Doku ve canvas yoktur; yazı gece parlar.

### Kurulum ve bütçe

- `createLunaparkBuild` adım adım kurulur, `DISTRICT_CONTENT.lunapark` olarak kayıtlıdır. On ağ:
  - sabit: `lunapark:flat` (gölge düşürür), `lunapark:timber`, `lunapark:bulbs`;
  - hareketli: `lunapark:wheel`, `lunapark:wheel-bulbs`, `lunapark:cabins`, `lunapark:carousel`, `lunapark:carousel-bulbs`, `lunapark:horses`, `lunapark:ship`.
- Hareketli parçalar adlı pivotlarda durur ve gölge düşürmez; statik gölge haritası yeniden çizilmez.
- Kabinler ve atlar birer `InstancedMesh`'tir (12'şer örnek, renk örnek başına). Döndükçe yerleri değiştiği için `frustumCulled` kapalıdır.
- Ampuller `glass` malzemesindedir ve renkleri köşelere işlenmiştir: renkli ampuller tek çağrıdır, gece kendiliğinden parlar. Ek ışık kaynağı yoktur.
- **Düşük katman:** ışık zincirlerinin yarısı, çarkın çapraz kafesi ve tentenin fistoları kurulmaz. Kabin ve at sayısı her katmanda 12'dir, böylece binme mantığı katmana bağlı değildir.
- **Bölge bütçesi** (birim testi, `lunapark.test.ts`): 10 ağ, kabukla 13 çağrı; 11 406 üçgen (düşük katmanda 9 850). Sınır 25 çağrı / 30 000 üçgendir.
- **Planın "bölge başına ayrıntı sınırı" adımı gerekmedi:** gym görünümü 107 çağrıda kaldı (hedef ≤ 118).

### Bakış noktası ölçümü

- **Koşullar:** `measure-scene-budget.mjs --gpu --viewpoints --time <saat> --query quality=<katman>`; GTX 1650 SUPER, 1440 × 900, hareketi azalt açık.
- **Ölçüm** (çağrı / üçgen):

  | Bakış noktası | Orta, gündüz  | Orta, gece    | Düşük, gece  | Yüksek, gece  |
  | ------------- | ------------- | ------------- | ------------ | ------------- |
  | Doğma noktası | 96 / 125 165  | 98 / 125 227  | 95 / 103 517 | 98 / 127 207  |
  | Bahçe         | 57 / 149 539  | 59 / 149 601  | 56 / 109 696 | 59 / 151 581  |
  | Park          | 81 / 107 810  | 81 / 107 810  | 78 / 83 992  | 81 / 109 790  |
  | Lunapark      | 113 / 126 015 | 113 / 126 015 | 110 / 98 789 | 113 / 127 995 |
  | Gym           | 107 / 117 130 | 107 / 117 130 | 104 / 91 216 | 107 / 119 110 |
  | İskele        | 85 / 99 400   | 85 / 99 400   | 82 / 76 974  | 85 / 101 380  |

- Her yerde sınırın içinde: ≤ 120 çağrı, ≤ 160 000 üçgen. Lunapark görünümü hedefi (≤ 115) tuttu.
- **Plandan sapma:** doğma noktası 96'dan 98'e çıktı (orta, gece), +3 600 üçgen: 26 m'lik dolap meydandan görünüyor. Sınırın çok altında olduğu için bırakıldı.
- Gym 103 → 107, park 75 → 81: lunapark onların görünümüne giriyor.

### Probe ve testler

- **Probe:** `life.activity: "riding"`, `life.ride: { id, slot, phase, angle, seatY }`; `life.usableScreen` üç aleti kapsar.
- **Birim testleri:**
  - `lunapark.test.ts`: içerik bölgenin içinde; A\* ile doğma noktasından, kapıdan ve varıştan üç biniş noktasına; biniş noktaları engellerin dışında; banklara ulaşım; katman başına bütçe; ağ adları ve sayısı; örnek sayısı ve renkleri; pivotlar gölge düşürmüyor; aşamalı kurulum ve iptal.
  - `rideMotion.test.ts`, `rideSeats.test.ts` ve `squareLife.test.ts` içinde `riding` bloğu (ADR-0020 eki).
  - Eski testler güncellendi: `districts.test.ts`, `navigation.test.ts`, `worldGrid.test.ts`, `shadowFrame.test.ts` (artık kapalı bölge kalmadı; test yapay bir kapalı bölgeyle yazıldı).
- **E2E:** `e2e/lunapark.spec.ts`, masaüstü ve telefonda yeşil. Tam takım bir kez çalıştı (GPU, 2 worker): 676 geçti, 46 atlandı, kalan yok.

## Ek: aşama 16, telefonda küçük eşyanın gizlenmesi (2026-12-22)

- **Sorun:** dar ekranda kamera karakterden çok daha uzakta döner (390×844'te ölçek 4,66, yaklaşık 110 m). Gizleme sınırları bu ölçekle çarpılıyordu, bu yüzden telefon uzak bölgelerden bile meydanın bütün saksı ve çiçeklerini çiziyordu. Gym 126 çağrı, lunapark 177 bin üçgen: ikisi de `low` sınırının üstünde.
- **Karar:** meydanın küçük eşyası, hayvanları, gece ışıkları ve bölgelerin ince ayrıntısı artık 16:9 ekranın kamerasının duracağı noktadan ölçülür (`src/three/camera/referenceEye.ts`), sınırlar ölçeklenmez. Telefon, masaüstünün gizlediğini gizler.
- **Değişmeyen:** bölgelerin kendisi ve meydanın büyük eşyası (`SQUARE_DETAIL.far`: çeşme, ağaç ev, çitler) gerçek kameradan ve ölçekli sınırla ölçülür. Telefonun geniş görüntüsünde bunlar hâlâ seçilir.
- **Sonuç (gece, telefon):** gym 108 çağrı, lunapark 140 bin üçgen.

## Ek: aşama 16, alete çıkış, hareket ve iniş (2026-12-22)

İlk halinde karakter `sitDownS` boyunca kayarak alete geçiyor, "Kalk" deyince de bir anda ayağa dönüyordu. Bu ek 12D'deki o akışın yerine geçer.

- **Aşamalar** (`life/exercise/stage.ts`): yürü → otur (ya da üstüne bas) → yerleş → ağırlığı tut → tekrar et. Tek saat ilerler; inişte önce süren tekrar tamamlanır, sonra aynı yol geriye oynar. Süreler `GYM_TRANSITION` içindedir. İstasyonun girişi (`StationEntry`) nerede durulacağını, hangi yandan oturulacağını ve ağırlığa nasıl uzanılacağını söyler.
- **Temas** (`config/gym/linkage.ts`): makinenin kolu kendi menteşesinde döner. El, taban ve baldırın yeri aynı ölçülerden hesaplanır; pozlar iki kemikli ters kinematikle oraya uzanır. Testler teması 3 cm içinde tutar (pedalda 6 cm).
- **İnerken gelen komut:** yeni bir tıklama ya da alet seçimi bekler ve karakter ayağa kalkınca yapılır. Son komut geçerlidir; yürüme tuşu ya da "Kalk" bekleyeni siler. Bölge ve ev bağlantıları beklemez, karakteri hemen alır.
- **Hareketi azalt:** çıkış ve iniş oynatılmaz. İniş sırasında açılırsa karakter hemen iner ve bekleyen komut yapılır.
- "Kalktı" duyurusu iniş başlarken bir kez söylenir.

## Ek: aşama 18, yeni lunapark (2026-12-23)

12F'nin yerleşimi ve kod çizimi modelleri geçersiz; bölgenin sınırı, kapıları ve yükleme yolu aynı kaldı. Modellerin yolu ADR-0024'te, binilen ve oynanan şeyler ADR-0020'nin ekinde.

- **Yerleşim:** karınca ortada; dolap ve pist batıda, gemi güneybatıda, hızlı tren doğuda. Aletleri `config/lunapark/` altındaki yol ve taş döşeme bağlar. Gemi ile pist yer değiştirdi, çünkü sallanan gemi pisti kapatıyordu.
- **Gömülen iki model:** dolap ile rayın ayakları zemine biraz batar; en alçak kabin ve ray zeminin hemen üstünden geçer.
- **Yedek çizim:** her modelin kutulardan bir yedeği vardır (`standIn`). Model inmezse bölge yine kurulur ve aletler çalışır.
- **Gece:** tezgâh ve arabaların önünde birer ışık havuzu; tabelalar ampul noktalarından yazılır (Ç ve Ş dahil).
- **Kısa not (`life.notice`):** bir şey o an kullanılamıyorsa nedeni düğmelerin üstünde birkaç saniye görünür ve durum bölgesinde okunur. İlk kullanan hızlı trendir.
- **Telefon bütçesi:** `low` katmanda dağların ızgarası seyreltildi (aynı sırtlar, yarı üçgen).
- **Küçük ayrıntı üç kuralla gizlenir** (12D'nin kuralı genişledi):
  - ortak sınır 75 m'den 54 m'ye indi (`DISTRICT_SHELL.view.detailBeyondM`; bugün yalnız bahçenin çiçek ve yaprakları);
  - işaret bir sayı da olabilir: o ağın kendi sınırı, metre (spor aletlerinin hareketli parçaları ve tezgâhın balonları 35 m);
  - her sınır kalite katmanının payıyla çarpılır (`QUALITY[tier].detailReach`: `low` 0,6, ötekiler 1). Meydanın küçük süsleri de bu payı kullanır.
- **Çok uzak kamera** (`CAMERA.wideView`: takip edilen noktadan 125 m'den uzak) hiçbir küçük ayrıntıyı çizmez: o mesafede bir iki pikseldirler. Yalnız dar ekranda, uzaklaştırınca olur.

## Ek: aşama 19, telefonda uzak görünüm ve zemin parçaları (2026-12-25)

- **Uzak evler tek parça.** `low` katmanda dört ev 100 m'den öteden iki ağla çizilir (`createFarHouses`, `world/farDetail.ts`): biri düz renkli, biri cam. Evlerin kendi ağları gizlenir; kapı, etiket ve tıklama etkilenmez. Dik tutulan telefonda eşik kamerayla büyür, orada hiç değişmez.
- **Uzaktan bir piksel kalanlar gizlenir:** meydanın kır çiçekleri (115 m) ve bahçenin küçük modelleri (90 m), yalnız `low`.
- **Sonuç:** yan tutulan telefonda lunapark 119 çağrı / 158 bin üçgen yerine 94 / 147 bin.
- **Zemin parçaları (`shell.floor.patches`).** Bir bölge zemininin üstüne aynı malzemeyle başka renkte kutu ve daire koyabilir. Lunaparkın yolları böyle taş dokusu aldı; zemin ağına katıldıkları için ek çağrı yok.

## Ek: aşama 20, eş ağırlıklar ve gölgeli ince ayrıntı (2026-12-25)

- **Eş ağırlıklar tek çağrıdır:** altı dambıl ve iki halter birer `InstancedMesh`'tir; her kopya, egzersizin oynattığı düğümü izler (`followPivots.ts`). Bir düğüm oynamadıkça hiçbir şey yüklenmez. Mesh, düğümlerden sonra eklenmek zorundadır.
- **Spor salonunun alçak aletleri** orta ve yüksek katmanda ayrı ağdadır ve uzaktan çizilmez (`GYM_FINE_SEEN_WITHIN_M`). Bu ayrıntı gölge düşürür; geri geldiğinde durağan gölge yeniden çizilir. Önceki "ince ayrıntı gölge düşürmez" kuralı böylece gevşedi.
- **Yolların kenar taşları** bölgenin zemin ağına katıldı (`patches.kerbs`): gece de yollarla aynı ışığı alır.
- **Kameranın aştığı çatılar** listesine korku evi ve sirk çadırı eklendi (`CAMERA.canopy.roofs`). Balon tezgâhı ile kahve arabası dışarıda: 2 metrelik geçiş payından dar oldukları için kamera inip çıkardı.
- **Üçgen sayacı** yüksek katmanda tek bir karede 550 bine çıkabilir: işlem sonrası efekt açıkken sayaç, o karede yeniden çizilen gölgeyi de sayar. Ana çizim sınırın içindedir.

## Ek: yürürken hiçbir şey birden kaybolmasın (2026-12-26)

- **Sorun:** Lunaparka yürürken karakter hızlı trenin raylarının ve tabelasının arkasında birkaç saniye görünmüyordu. Uzaktan çizilmeyen eşyalar da tek karede siliniyordu.
- **Kamera rayların da üstünden bakar.** Rayın gezinti yolu boyunca uzanan yayı `CAMERA.canopy.roofs` listesine disk olarak girdi (`COASTER.northBow`). Diskler geniştir: kamera, karakter rayın arkasına geçmeden yükselir. Dar disklerle, tam yakınlaştırmada rayın içinden geçerek yükseliyordu; bir birim testi bunu sabitler.
- **Örtülen karakter her boyda işaretlenir.** Telefondaki halka, karakter bir şeyin arkasındayken masaüstünde de çıkar (`occlusion.ts`). Bakılan şeyler `config/occluders.ts` listesindeki kutulardır: evler, tezgâhlar, atlıkarıncanın saçağı, rayların ayakları, HIZLI TREN tabelası. Sahneye ışın gönderilmez: birleşik ağlar her karede bunun için fazla ağırdır.
- **Eşyalar solarak gider ve gelir** (`detailFade.ts`, `DETAIL_FADE`, 0,7 sn). Dünya malzemelerini paylaşır; solan eşya yalnız o sürede malzemenin saydam bir kopyasını giyer. Kopyanın programı önce arka planda derlenir, o yüzden takılma olmaz; ek çizim çağrısı da yoktur. Paralel derleme bilmeyen tarayıcıda eşya eskisi gibi birden gider.
- **Birden değişmeye devam edenler:** bir bölgenin bütünü (140 m), meydanın hayvanları ve `low` katmanda evlerin uzak hâli.
