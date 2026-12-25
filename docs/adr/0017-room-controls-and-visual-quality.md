# ADR-0017: Oyun tarzı oda kontrolü, büyük CV ve fotoğraf; görsel kalite revizyonu

- **Durum:** Kabul edildi (Aşama 11 revizyonu, 11I; 11J–11N ilerledikçe bu kayda eklenir).
- **Değiştirdiği:** ADR-0014 Karar 2'deki "pointer lock yok" ve "fareyle tıklayıp yürüme" kararları; ADR-0016 Karar 6'da CV odasına konan arka köşe bitkisi.

> Sahibin isteği:
>
> - CV'de fotoğrafım yok.
> - CV'nin önündeki çiçek kalksın.
> - CV daha geniş olabilir, duvarın alt kısmı boş duruyor.
> - Ev içlerinde fareyle (sağ tık) hareket ettirilmesin. W A S D ile yürünsün, kamera oyunlardaki gibi fareyle dönsün.

## Karar 1: Fare oyunlardaki gibi bakar (pointer lock)

- **Kilit:** Fareyle odaya yapılan bir tık, imleci tuvale kilitler: `requestPointerLock({ unadjustedMovement: true })`. Ham hareket desteklenmezse kilit seçeneksiz istenir; bu mantık `src/three/input/pointerLock.ts` içindedir. Kilitliyken farenin her hareketi bakışı döndürür, düğmeye basılı tutmak gerekmez. Hassasiyet `ROOM_FPS.look.lockedRadPerPx` değeridir. Bazı tarayıcılar kilit başlarken tek bir sıçrama bildirir; bu yüzden bir olaydaki hareket `maxLockedMovePx` ile sınırlanır.
- **Fare artık yürütmez.** Sağ tık ve zemine yapılan tık yürümeyi kaldırıldı. `contextmenu` yalnızca tarayıcının menüsünü engeller. Yürüme yalnızca klavyeyle yapılır: W/S ileri ve geri, A/D yana kayma. Ok tuşları yürütür ve döndürür; araç çubuğu düğmeleri de yürüyüş başlatabilir.
- **Kilitliyken tık nişan alır.** Seçim bakışın ortasından yapılır: projeksiyona tık okuma noktasına yürütür, akışta nişan alınan yazıyı açar. Tekerlek, nişan akışın üstündeyken akışı kaydırır. Zemine tık hiçbir şey yapmaz.
- **İmleç serbestken:** Akıştaki bir yazıya tık o yazıyı açar; başka her tık kilidi ister. Sürükleyerek bakma, tarayıcı kilidi reddederse diye yedek olarak kalır (iframe, izin yok, API yok).
- **Kilit şu durumlarda bırakılır:**
  - Esc ile (tarayıcının kendisi),
  - pencere odağı ya da görünürlüğü kaybolunca,
  - sahne `paused` olunca (ayarlar penceresi),
  - odanın formu açılınca,
  - oda girdi almayı bırakınca (çıkış),
  - bileşen kaldırılınca.
- **Dokunmatik değişmedi:** Sürükleyerek bakılır, dokunarak yürünür; dokunmatikte pointer lock yoktur.
- **Arayüz** (`RoomLookOverlay`):
  - Kilitliyken görünümün ortasında bir nişangâh noktası ve "Esc: imleci serbest bırak" yazısı olur.
  - Serbestken "Fareyle etrafa bakmak için odaya tıklayın" yazısı olur.
  - Bunlar süs öğesidir (`aria-hidden`); aynı bilgi giriş duyurusunda (`WALK_HINT`) ve araç çubuğu ipucunda vardır.
  - Kilit durumu sayfa tarafında `pointerlockchange` olayıyla okunur; UI three'yi import etmez, depo gerekmez.

**Neden:** Sahibinin açık isteği budur ve oyun alışkanlığıyla örtüşür. ADR-0014'te pointer lock reddedilmişti, çünkü imleç araç çubuğuna ulaşamazdı. Esc bu sorunu çözer ve her diyalog kilidi bırakır. Klavye kullanıcıları için bir şey değişmez.

## Karar 2: Büyük CV ve fotoğraf

- **Bitki kalktı.** CV odasının arka sol köşesindeki saksı kaldırıldı. Projeksiyonun önünde zeminde hiçbir şey durmaz; bunu bir test denetler.
- **Yeni boyut:** CV, arka duvarın sol yarısının tamamını kaplar: 4,2 × 2,4 m, alt kenar 0,35 m, üst kenar 2,75 m, merkez x −2,15 (`CV_DOCUMENT`).
- **Resim, perdesinin oranını alır.** Bu oran `documentAspect` ile hesaplanır ve en az `ROOM_SCREEN.minAspect` = 1,75 olabilir. Hakkımda ve İletişim 2:1 kalır.
  - Sütun metinlerinin boyu `screenUnit` değerinden türer; bu değer genişliğin yarısıdır. Böylece uzun resim sütunlara ek yükseklik kazandırır.
  - CV bu boşluğu doldurmak için `maxScale.cv` = 1,3'e kadar büyür.
  - Doku bellek tahmini en dar oran üzerinden yapılır.
- **Fotoğraf:**
  - Sahibin vesikalığı `public/images/cv/portrait.jpg` dosyasındadır (400×400).
  - Profil şemasında `photo { src, alt }` alanı vardır. `src` yalnızca `/images/` altındaki aynı köken bir görsel olabilir, çünkü tuvali kirletmemelidir.
  - Projeksiyonda üst bandın solunda durur: yuvarlak köşeli bir kare, ince altın çerçeve. Ad ve unvan sağa kayar ve bandın kendi yarısında kalır.
  - Görsel yüklenince doku bir kez yeniden çizilir. Yüklenene kadar yer tutucu bir renk görünür.
  - Fotoğraf yalnızca CV duvarındadır. `/cv` sayfası ve Hakkımda'daki portre değişmedi.

## Sonuçlar

- CV dokusu orta ve yüksek katmanda 2048×1170'tir. Oda doku bütçesi değişmeden içinde kalır; bunu `roomBuildCache.test` denetler.
- e2e: Odada fare tıkları (sol ve sağ) yürütmez; araç çubuğu düğmesi okuma noktasına yürütür; yedek sürükleme bakışı döndürür.

## Karar 3 (11J): Gerçek güller

> Sahibin isteği: Tüm çiçekler browniye benziyor. Gerçek çiçeğe, güllere benzesin; ev içinde de meydanda da.

- **Gül, taç yaprağı taç yaprağı kurulur** (`src/three/builders/flowers/rose.ts`, `src/config/flowers.ts`).
  - Üç halka vardır. Her yaprak bir öncekinden altın açı (137,5°) kadar döner, böylece yapraklar gerçek bir gül gibi üst üste biner.
  - Her taç yaprağı küçük, kıvrık bir ızgaradır: enine çanaklıdır, ucu dışa kıvrılır, dibe doğru rengi koyulaşır. Normaller pürüzsüzdür.
  - Gonca, iç iki halkanın kapalı hâlidir.
- **Ayrıntı düzeyleri:**
  - `far`: 28 üçgen. Ev pencere kutuları.
  - `square`: 72 üçgen. Meydan.
  - `room`: 448 üçgen. Oda saksıları.
- **Gül çalısı:** Ayaktan dışa eğilen saplar vardır; her sapın ucunda bir çiçek ya da gonca durur. Saplar boyunca yapraklar vardır. Çalının gövdesinde, sapları saran dik bir elipsoid içine dağılmış yapraklar bulunur; ayakta da bir halka yaprak vardır. Odada yapraklar bileşik yapraktır (bir çift ve uçta bir yaprakçık), meydanda tek yaprakçıktır.
- **Nerede:**
  - gül tarhları ve kemerdeki sarmaşık güller,
  - kenar gülleri: artık genel çiçekli çalının kopyası değil, kendi örneklenmiş prototipleri (`createRoseBush`) ve kendi renkleri var,
  - çiçekli çalıların çiçekleri,
  - meydandaki yuvarlak tarhlar,
  - verandalardaki ve odalardaki saksılar: daha çok parçalı, ağzı kalın bir saksı, toprak ve gül çalısı; odada `room` ayrıntısıyla,
  - ev pencere kutuları.
  - Çimdeki kır çiçekleri beş taç yapraklı küçük açık çiçek oldu, ayçiçeklerine taç yaprağı halkası eklendi.
- **Malzeme:**
  - Yeni `petal` malzemesi iki yüzlüdür, pürüzlülüğü 0,55'tir (saten görünüm).
  - `foliage` artık `flatShading` kullanmaz ve iki yüzlüdür, çünkü gül yaprakları tek yüzeydir. Ağaçların köşeli görünümü kendi geometrilerinden gelir; o da 11L/11M'de değişir.
  - Kırmızı, daha soğuk ve koyu bir tondur (`#b3122e`). Turuncu gün batımı ışığı sıcak bir kırmızıyı kahverengiye çevirir.
- **Bütçe:**
  - Sahnenin üçgen bütçesi 100k'dan 160k'ya çıktı. Bu, plandaki 11M yükseltmesinin ilk adımıdır; yumuşak hedef 120k'dır.
  - Bir evin üçgen bütçesi 3500 oldu (pencere kutuları).
  - Yeni çizim çağrıları: bahçe taç yaprakları, tarhların yaprakları ve taç yaprakları, kenar güllerinin iki örneklenmiş ağı. Yumuşak hedef 96'dır, sabit bütçe 120'de kaldı.
  - Düşük katman isteğe bağlı bitki örtüsünün yarısını kurar.

## Karar 4 (11K): Pencerede gerçek meydan

> Sahibin isteği: CV evinin penceresindeki görüntü gerçekçi değil. Dış görüntüyü gerçekten versin.

- **Gezilebilir odanın penceresinde boyalı manzara yoktur.** `buildWindow` boyalı deniz yerine bir işaretçi bırakır: `ROOM_ANCHORS.windowView`, camın konumu, yönü ve boyu. Çevrimdışı sayfa görselleri boyalı manzarayı korur.
- **Küp haritası** (`WindowView`):
  - Oda açılınca meydan, ekran dışında tek bir kez bir küp kameraya çizilir. Meydan zaten bellekte durur, yalnızca gizlidir.
  - Kamera evin pencerenin olduğu duvarının 1,8 m dışında, pencerenin ortası yüksekliğinde durur (`windowViewPose`). Daha yakında evin üst katının çıkması ve saçağı görüntüyü kapatıyordu.
  - Oda, onun ışıkları ve karakter bu çizim boyunca gizlenir. Meydanın kendi ışıkları, göğü, denizi ve günün saatinin sisi ve arka planı kullanılır.
  - Harita sahne hazır olunca çizilir. Meydan her yeni ortam ürettiğinde (ilk gerçek ortam ve her gün saati) ve kayıp bağlam geri gelince yeniden çizilir. Kare başına çizim yoktur. Cam 8×8 parçaya bölünür, çünkü yön köşe başına hesaplanır.
- **Cam:** Haritayı bakış yönünde örnekleyen bir düzlemdir. Kırılma oranı 1 olan kırılma eşlemesi, bakış yönünün kendisidir; özel shader gerekmez. Oda çerçevesinden meydanın çerçevesine dönüşü `envMapRotation` evin yönüyle verir. Ziyaretçi pencerenin önünden geçerken dışarının başka bir yerini görür, tıpkı gerçek bir pencerede olduğu gibi.
- **Eşleme:** Oda, evinin içidir; kapı duvarı evin önüdür (iki çerçevede de +z). Odanın bir noktası, ölçeklenerek evin taban alanına düşer, çünkü iç mekân dışarıdan büyüktür.
- **Bellek:** Harita yarım kayan noktalıdır ve mipmapsizdir. Kenarı düşük katmanda 256, orta ve yüksek katmanda 384'tür; yüksek katmanda yaklaşık 7 MB eder. Oda doku bütçesi 40'tan 48 MB'a çıktı; `estimateRoomTextureMegabytes` haritayı sayar.
- **Sınır:** Küp haritası sonsuz uzaklık varsayar. Uzak sahne (ağaçlar, tepeler, dağ, gök) doğrudur; pencerenin hemen önündeki nesnelerde paralaks yoktur.

## Karar 5 (11L): Işık ve render temeli

> Sahibin isteği: Görüntü çok low-poly. Daha kaliteli ve gerçekçi olsun; yerleşim aynı kalsın.

- **Görüntü tabanlı ışık (IBL), indirme yok** (`SceneEnvironment`, `ENVIRONMENT`):
  - Göğün küçük bir kopyası (aynı shader, kendi uniform'ları) ve altında sıcak bir zemin diski PMREM'e süzülür; sonuç `scene.environment` olur.
  - Her standart malzeme artık göğü ve yerin yansıyan ışığını her yönden alır. Saten bir taç yaprağı ya da bir çatı, açık havadaki gibi göğü yakalar.
  - Gök değişince (günün saati) yeniden üretilir, en çok iki saniyede bir.
  - Odalar three'nin "room" stüdyo ortamını daha loş kullanır. Pencere çekimi meydanın kendi ortamıyla yapılır.
  - Yarımküre dolgusu 0,55 ile ölçeklenir, çünkü onun işinin çoğunu ortam ışığı yapar.
  - Işık sayısı değişmedi: `BUDGET.lights` 2'dir, çünkü IBL bir ışık değildir.
- **Yumuşak gölgeler:**
  - three r182'nin PCF süzgeci Vogel disk örnekleri kullanır; `shadow.radius` 3,5'tir.
  - Yüksek katmanın gölge haritası 1536'dan 2048'e çıktı. Küçük gölgelerin (fener, bank, gül) çekirdeği böylece net kalır. ADR-0011'deki 1536 kararı değişti.
- **Ortam perdelemesi:** N8AO denendi ve çıkarıldı. Gerçek belleği 1440×900 tuvalde DPR 1,5 ile yaklaşık 240 MB'tı (composer'ın ikinci tamponu ve saydamlık modu dahil), tahmin edilen 17 MB değil. Görsel kazancın çoğu IBL ve yumuşak gölgeden geliyor.
- **Ton eşleme:** "neutral" kaldı. Tasarımın sıcak paletini koruyor; IBL ve AO ile görünüm yeterince gerçekçi oldu.
- **Bütçe:**
  - Doku belleği 24'ten 40 MB'a çıktı. Tahmin artık PMREM'leri de sayar; yüksek katmanda yaklaşık 31,5 MB'tır.
  - Composer bütçesi 112 MB'ta kaldı; yüksek katman tavanı 136'dan 152 MB'a, oda görünümü 48'den 60 MB'a çıktı.
- **Yükleme maliyeti ve erteleme:**
  - PMREM süzgecinin shader'ı (GGX, 256 örnek) Windows'un D3D'sinde saniyelerce derlenir.
  - Bu yüzden sahne, PMREM ile aynı boyutta tek renkli bir yer tutucuyla yüklenir. Yer tutucu, sahnenin ön derlemesinden önce (`useLayoutEffect`) sahneye konur. Malzemelerin programları ortamın içeriğine değil boyutuna bağlıdır; gerçek ortam sahne hazır olduktan 1,5 s sonra üretilir ve yeniden derleme olmadan yerine geçer.
  - Oda ortamı meydanda, karenin ortamından bir kare sonra ve aynı boyutta üretilir; bir oda hiçbir şey derlemeden açılır. Ortamın gök kopyasında güneş diski ve halesi yoktur; güneşin ışığı yönlü ışığındır.
  - Yarım kayan noktalı çizim desteklenmiyorsa sahne yer tutucuyla kalır, pencerenin küp haritası 8 bit olur.
  - Kayıp ve geri gelen bağlamda hedefler yalnızca bırakılır (silinmez) ve yeniden üretilir.
- **Ölçüm** (temiz tarayıcı, 1440×900, orta katman):
  - IBL olmadan 2,5 s; IBL'in ilk hâliyle 6,3 s; erteleme ve ön derlemeden önce konan yer tutucuyla 2,9 s. Yüksek katman 6,9 s'dir.
  - Hazır olduktan sonra ortam üretilirken bir kez yaklaşık 0,8 s'lik bir takılma olur.
- **e2e:** Başlığın görünmesi ve kayıp bağlamdan dönüş artık sahne zaman aşımıyla beklenir. Geri dönüşte tüm programlar yeniden derlenir; yazılım GPU'sunda bu uzun sürer.

## Karar 6 (11M): Doğal ağaçlar ve yumuşak biçimler

- **Ağaç taçları** (`builders/trees/crown.ts`, `CROWN`):
  - Yuvarlak taç, birleştirilmiş icosphere'lerden oluşur; yumuşak gürültüyle (çapraz sinüsler) itilmiş, pürüzsüz normalli, hafif yumrulu kütlelerdir.
  - Yüzeylerine dağılmış yapraklar, silueti gerçek bir yaprak örtüsü gibi bozar.
  - Selvi tek, uzun ve pürüzsüz bir taçtır. Çam katları, kenarı dalgalı ve sarkan eteklerdir.
  - Ağaç ev tacı da aynı yolla kurulur. Uzak ormanlar daha kaba yapılır ve yaprağı yoktur.
  - Düşük katman kaba ağaçları kurar (az yaprak); ağ sayısı aynı kalır.
  - Taçlar için yeni `canopy` malzemesi vardır: pürüzsüz ve tek yüzlü.
- **Çalılar** taçlarla aynı pürüzsüz kütlelerdir.
- **Bulut** parçacıkları bir kez daha bölündü ve daha az sarsıldı: yuvarlaklar, köşeli değiller.
- **Dağlar:**
  - Her katman, paylaşılan köşeli tek bir yüzeydir; ızgara iki katına çıktı.
  - Pürüzsüz normallerle boyanır, yamaçlar yumuşak gölgelenir.
  - Kaya sarsıntısı ince ızgaraya göre küçültüldü, yüzler katlanmıyor.
  - Işıksız ağ, yüzlerin kendi normallerini taşır; sarma sözleşmesi korunur.
- **Uzak tepeler:** Her ızgara düğümü, yükseklik alanının eğiminden (merkezi farklar) bir normal alır. Tepeler yumuşak gölgelenir; ek üçgen yoktur.
- **Bahçe çiti:** Kenarları yuvarlatılmış kutulardan oluşur (`RoundedBoxGeometry`). Pürüzsüz gölgelenir, bloklar hafifçe üst üste biner.
- **Gül kemeri** biraz daha az beyaz oldu, çünkü yeni ortam ışığıyla bloom eşiğini geçiyordu.
- **Bütçe:** Sahne yaklaşık 140k üçgendir; sabit bütçe 160k'dır, yumuşak hedef 140k'dır. Çizim çağrısı 98–100'dür; sabit bütçe 120'dir.

## Açık kalan (11N)

CC0 glTF modellerle oda eşyaları (Poly Haven: masa, sandalye, fıçı, fener) sahibin kararına bırakıldı.

- **Neden:** Mobilyayı modele çevirmek odanın yerleşimini, gezinme engellerini ve çevrimdışı sayfa görsellerini etkiler. Modeller indirme boyutu da ekler (model başına 1k dokuyla yaklaşık 0,5 MB, küçültülerek yaklaşık 0,15 MB).
- **Yol hazır:** Yeni bağımlılık gerekmez. Dokular projedeki `sharp` ile küçültülür, yükleme three'nin GLTFLoader'ıyla yapılır.

## Ek: gökyüzü ışığı takılmadan yapılır (Aşama 19, 2026-12-25)

- **Sorun:** Sahne açıldıktan 1,5 saniye sonra ekran 0,8 saniye donuyordu. Profil, sürenin tek bir gölgelendiricide geçtiğini gösterdi: three'nin ışığı süzen programı (`PMREMGGXConvolution`) ana iş parçacığında derleniyordu.
- **Karar:** Sahne hazır olunca aynı programlar tarayıcının paralel derlemesiyle önceden derlenir (`environmentWarmup.ts`), ışık ancak bitince hesaplanır. three bu malzemeleri dışarı vermez; bu yüzden çizmeyen, yalnızca neyin çizileceğini not eden bir vekil renderer kullanılır (`recordDrawn`). Yalnız herkese açık renderer çağrılarına dayanır, three'nin iç alan adlarına dokunmaz.
- **Yedek yol:** Paralel derlemesi olmayan tarayıcıda ışık eskisi gibi `deferS` sonra yapılır.
- **Bölgeler de** gölgelendiricileri derlenmeden gösterilmez (`Districts.tsx`, `precompileAsync`; en çok `SHADER_COMPILE_TIMEOUT_MS` beklenir). three'nin `compileAsync`'i her malzemenin yalnız son programını bekler ve beklerken silinen bir malzemede yakalanamayan bir hata atar; bu yüzden derleme `compile` ile başlatılır, programları `programsReady` bekler.
- **Sonuç:** Hazır olduktan sonraki en uzun kare telefonda 0,83 sn yerine 0,13 sn, masaüstünde 0,89 sn yerine 0,13 sn (bu bilgisayarda, soğuk gölgelendirici önbelleğiyle). three yükseltilince `environmentWarmup.test.ts` süzgecin hâlâ yakalandığını denetler.

## Ek: odaların ışığı, lambası ve penceresi (Aşama 20, 2026-12-25)

- **Pencere manzarası** paketli kayan noktalı biçimde (R11F_G11F_B10F, piksel başına 4 bayt) tutulur. Aynı parlaklık aralığı yarı bellekle saklandığından yüzler büyüdü: masaüstünde 384 yerine 608, telefonda 256 yerine 512 piksel. `EXT_color_buffer_float` olmayan cihaz eski biçim ve boyda kalır (`windowViewTarget.ts`). Yüksek katmanda oda dokuları için ayrılan pay 122 MB, tahmin 120,7 MB: yeni atlas dokusu eklenirken önce buraya bakılır.
- **Projektör ışığı** köşe renkleriyle kenarlara ve duvara doğru söner (`beamGeometry.ts`); ek doku ya da gölgelendirici yok.
- **Ayaklı lamba** kodla yapılmış pirinç ve koyu ahşap bir lambadır (`floorLamp.ts`). Poly Haven'da ayaklı lamba modeli yok (2026-12-25'te bakıldı).

## Ek: odaya girişte donma yok (Aşama 20, 2026-12-25)

- **Sorun:** Meydandan ilk odaya girişte ekran 3,8 saniye donuyordu. Pencere manzarası meydanı bir küp dokuya çizer; three küp doku için ayrı programlar ister ve yaklaşık 30 tanesi sırayla, beklenerek derleniyordu. Odanın kendi programları da ilk karede derleniyordu.
- **Karar:** Manzaranın programları önce paralel derlenir (`compileSquare`), çekim ancak bitince yapılır. `RoomReadySignal` da odanın programları bitene kadar çizimi bekletir; bu sırada ekranı kapının ışığı kaplar. Bekleme en çok `ROOM_TIMING.compileHoldMs` sürer. Işıklar iki kez sayılmasın diye derleme, yalnız ilgili parçaları listeleyen geçici bir sahneyle yapılır (`stageOf`).
- **Sonuç:** En uzun kare 0,27 sn (masaüstü, soğuk gölgelendirici önbelleği).
- **Katman değişince** eski manzara, yenisi çizilene kadar camda kalır (`showOnGlass`).
- **Program silme:** Derlenmesi süren bir programı silmek Chrome'da konsola GL hatası yazdırabilir. Canvas'ın `deleteProgram` çağrısı bu yüzden derleme bitene kadar bekletilir (`core/programDeletion.ts`).
