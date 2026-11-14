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
