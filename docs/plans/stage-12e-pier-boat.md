# Aşama 12E: İskele ve tekne

## Bağlam

Aşama 12'nin beşinci alt aşaması. Sahibin isteği şu: denize uzanan, üstünde yürünebilen bir iskele ve ucunda küçük bir motorlu tekne. Tekneyle denizde serbestçe gezilebilecek.

Engel bütçe. Ekran kartı her kare için sahneyi parça parça çizer. Her parça bir **çizim çağrısıdır**. Çağrı sayısı arttıkça kare hızı düşer, sınırımız 120.

Gymden bakınca sahne bugün gündüz 117, gece 118, akşam 119 çağrı. İskele ve tekne bu görüntüye girecek. Bu yüzden plan önce yer açıyor, sonra yeni içeriği ekliyor.

İş iki parçaya bölünür. Her parçanın kodunu bir Sonnet alt ajanı yazar. Ben her parçanın sonunda gözden geçirir, ölçer ve commit'lerim.

- **Bölüm A:** sorunlar ve çözümleri. Çağrı kazancı burada, ölçümü de bu bölümün sonunda yapılır.
- **Bölüm B:** iskele ve tekne.

Dal: `stage-12`. Dokunulmayacaklar: commit'lenmemiş `.claude/settings.json` (madde A5 hariç) ve `docs/design/music/`.

---

## Bölüm A: Sorunlar ve çözümleri

### A1. Yelkenlilerin her biri tek malzeme olsun (6 çağrı kazanç)

**Sorun:** her yelkenli 3 parça çiziliyor: gövde, ahşap ve yelken. Üç yelkenli 9 çağrı ediyor.

**Çözüm:** her teknenin üç parçası tek bir ağda (`mats.flat`) birleşir. Renkler parçaların köşelerine işlenir.

- Yeni yardımcı: `src/three/builders/geometry/` altına `toFlatColor(geometry, materialKey)`.
  - Parçanın köşe rengini o malzemenin `MATERIAL_GAIN` değeriyle çarpar ([src/config/builders.ts](src/config/builders.ts)).
  - Dokunun ortalama rengi gerekirse `config/materials.ts` içine `meanColor` olarak eklenir. `paving` bunu zaten yapıyor: `pavingTextureTint`, [createGround.ts](src/three/builders/createGround.ts).
- [createSailboat.ts](src/three/builders/createSailboat.ts) 1 ağ döndürür.
  - Bayrak `Boats.tsx` tarafından ayrıca canlandırılmıyor; yine de doğrulanacak.
  - Grup adları (`sailboat:n`) aynı kalır, böylece sallanma çalışmaya devam eder.
- Önce ve sonra ekran görüntüsü alınır. Renk farkı config'de ince ayarla kapatılır.
- Bu yardımcı B bölümündeki motorlu tekne için de kullanılır.

### A2. Meydanın küçük eşyası uzaktan gizlensin (gymden yaklaşık 10–13 çağrı)

**Sorun:** gymden bakınca meydan 60–90 m ötede kalıyor. Fenerler, saksılar, banklar ve kuyular, gece ışık havuzları ve ateş böcekleri o mesafeden nokta kadar görünüyor. Yine de her biri çağrı yiyor.

**Çözüm:** 12D'de bahçe için kurulan "ayrıntı uzaktan gizlenir" düzeni ([districtVisibility.ts](src/three/world/districtVisibility.ts), `DISTRICT_DETAIL_FLAG`) meydana genişletilir.

- **Ne gizlenir:** `buildWorld` içinde `lanterns`, `planters`, `clutter` ve `flower-bushes` gruplarına yeni bir işaret konur: `SQUARE_DETAIL_FLAG` (`contract.ts`). `NightLights` içindeki `night:lantern-pools` ve `night:fireflies` de aynı işareti alır.
  - Kesin liste ölçümle seçilir: gymden ve iskeleden görünüp çağrı yiyenler.
- **Kutular:** her işaretli grubun yer kutusu bir kez hesaplanır (`Box3.setFromObject`) ve önbelleğe alınır.
- **Kural:** saf bir `detailVisible(box, camX, camZ, wasVisible, limit, hysteresis)` fonksiyonu.
  - `districtVisible`'ın mantığı tek bir yardımcıya çıkarılır, iki yer bunu paylaşır.
  - Sınır config'de durur: `SQUARE_DETAIL.view.beyondM`, başlangıç değeri 60 m, histerezis 10 m.
- **Gölge:** bu eşyalar gölge düşürür. Ama statik gölge haritası yalnızca oyuncu meydandayken meydana ortalanır.
  - O sırada kamera meydana en çok `CAMERA.distance.max` (40 m) uzaktadır.
  - Bir birim testi şunu sabitler: `beyondM − histerezis > CAMERA.distance.max + pay`.
  - Böylece meydanın gölgesi çizilirken eşyalar hep görünür olur. Gölge haritasının yeniden çizilmesi gerekmez.
- **Çalışma yeri:** her kare, `Districts.tsx`'teki görünürlük döngüsünde çalışır. Kare içinde bellek ayrılmaz.

### A3. Ölçüm gece ve akşamı da kapsasın, katman sabit olsun

**Sorun:** bütçe ölçüm betiği iki şeyi yapamıyor:

- Günün saatini seçemiyor, oysa en kötü durum gece ve akşamda.
- URL'de katman verilmezse kendiliğinden düşük kaliteye iniyor ve yanlış ölçüyor.

**Çözüm:** [scripts/measure-scene-budget.mjs](scripts/measure-scene-budget.mjs) iki yeni davranış kazanır:

- `--time day|evening|night` seçeneği. Ayarlar anahtarı `addInitScript` ile yazılır, `seedSettings` deseni kullanılır.
- `--viewpoints` verilip `--query` verilmezse varsayılan olarak `quality=medium` kullanılır ve bu konsola yazılır.

Ayrıca akşamın gündüzden neden 2 çağrı fazla olduğu bulunur (12D denetimi "akşama özel ağ yok" diyor) ve ADR'ye yazılır.

### A4. Küçük kusurlar (12D notlarından)

- **Oturan karakter bir eve yürürken oturağın içinden çıkıyor.** `leaveApparatus` ([playerSim.ts:250](src/three/character/playerSim.ts#L250)) oturaklar için de `from` noktasına koyar. Teknenin "in" dalı da buraya eklenecek.
- **Gym yaklaşma noktaları yalnızca 0° ve 90° dönüş için doğru.** Bu noktalar `itemPoint` ile türetilir; dönük bir alet için bir test eklenir.
- **Kalanlar sonraya bırakılır**, çünkü saf görsel cila ve 12E'nin kapsamı dışında (CLAUDE.md #9). Aşama 13 notuna taşınırlar:
  - yerleşirken gövdenin minderden geçmesi;
  - şapka kenarının bara ve mindere girmesi.

### A5. `format:check` kırmızı

**Sorun:** biçim denetimi yalnızca sizin commit'lenmemiş `.claude/settings.json` değişikliğiniz yüzünden kırmızı.

**Çözüm:** `npx prettier --write .claude/settings.json` çalıştırılır. Bu yalnızca boşlukları ve satır sonlarını düzeltir, içerik değişmez. Dosya commit'lenmez, sizde kalır.

### A sonu: ölçüm

- Üretim derlemesi, GPU'lu tarayıcı, `?quality=low|medium|high`, gündüz, akşam ve gece.
- Bakış noktaları: doğma noktası, bahçe, park ve gym.
- Hedef: gym görünümü gece en çok yaklaşık 104 çağrı. Böylece iskele ve tekne için en az 10 çağrı pay kalır.
- Commit'ler:
  - `perf: draw each sailboat with one material`
  - `perf: hide small square props from afar`
  - `chore(scripts): time of day and fixed tier in viewpoint budget`
  - `fix: leave a seat at its approach point before a walk`

### A sonucu (tamamlandı, 2026-11-14; commit e5f5aff…ee5a205)

- Ölçüm koşulları:
  - `measure-scene-budget.mjs --gpu --viewpoints --time <saat> --query quality=<katman>`;
  - GTX 1650 SUPER, 1440 × 900;
  - hareketi azalt açık.
- Bakış noktası ölçümü (çağrı / üçgen):

  | Bakış noktası | Orta, gündüz | Orta, akşam  | Orta, gece   | Düşük, gece  | Yüksek, gece |
  | ------------- | ------------ | ------------ | ------------ | ------------ | ------------ |
  | Doğma noktası | 94 / 121 563 | 94 / 121 563 | 96 / 121 625 | 93 / 99 915  | 96 / 123 605 |
  | Bahçe         | 55 / 145 937 | 55 / 145 937 | 57 / 145 999 | 54 / 106 094 | 57 / 147 979 |
  | Park          | 75 / 100 878 | 75 / 100 878 | 75 / 100 878 | 72 / 77 636  | 75 / 102 858 |
  | Gym           | 97 / 110 218 | 97 / 110 218 | 97 / 110 218 | 94 / 85 020  | 97 / 112 198 |

- Gym görünümü 116 çağrıdan 97'ye indi. İskele ve tekne için 23 çağrı pay kaldı.
- Akşam gündüzle aynı ölçüldü. 12D'deki "akşam +2" farkı, katman sabitlenmemiş ölçümün gürültüsüydü. Hareketi azalt kapalıyken martılar ve hayvanlar birkaç çağrı ekler; gym gündüz 102.
- **Plandan sapma, telefon düzeltmesi:**
  - Dar ekranda kamera uzaklık ölçeği kadar uzaktadır: 390 × 844'te ölçek 4,66, en uzak zoom'da 186 m.
  - Bu yüzden bölgelerin 140 m sınırı, oyuncu bahçenin içindeyken bütün bahçeyi gizliyordu (12D'den kalma hata).
  - Artık bütün görünürlük sınırları ekranın ölçeğiyle büyür (`districtViewFor`, `squareDetailLimits`).
  - Telefonda en uzak zoom'da (gece) ölçüm:
    - düşük katman: doğma 103 / 125 843, gym 107 / 127 266;
    - orta katman: gym 110 / 170 379. Gerçek telefonlar dokunmatik oldukları için düşük katmanla açılır.
- **Bilinen aşım (Aşama 13'e):**
  - 1440 px'te, orta katmanda, en uzak zoom'da doğma noktası 109 / 168 302 ölçüyor. Bu 12E'den önce de vardı.
  - Üçgen sınırı %5 aşılıyor; çağrı sınırının içinde. Zoom'a bağlı bir ayrıntı sınırıyla çözülebilir.
- Ölçüm betiğine `--gpu` eklendi (planda yoktu). Başsız tarayıcı ANGLE ile ekran kartında çizer, `E2E_GPU=1` ile aynı ayarlarla.

---

## Bölüm B: İskele ve tekne

### B1. İskele bölgesi (config)

Bölge açılır: [src/config/districts/pier.ts](src/config/districts/pier.ts) içinde `open: true`. Böylece "Bölgeler" listesine ve bölge etiketlerine kendiliğinden girer.

Yeni klasör `src/config/pier/`, gym desenindedir: `layout`, `decor`, `boat`, `obstacles` ve `usables`.

- **Güverte:** x 26…66'da 4 m eninde (z 67…71), yaklaşık 40 m. Ucunda 8 m'lik bir baş platform var (x 60…68, z 65…73).
  - Bölge sınırı buna göre z 65…73 olur.
  - Batı kapısı aynı kalır (z 69) ve gymin `boardwalk` şeridine bağlanır.
- **Güverte yüksekliği:** üstü `GROUND_Y`'nin 2 cm üstünde. Karakter hep `GROUND_Y`'de çizildiği için yürürken batmaz.
- **Varış noktası:** iskelenin ortası (x yaklaşık 50, z 69). Kamera kuzeye bakar; buradan güverte ve uçtaki tekne görünür.
- **Süsler:**
  - her iki yanda yaklaşık 8 m arayla fener direkleri;
  - güneye, yani kameraya ve denize bakan 2 bank (oturulur, `Seat` `bench`);
  - babalar, bir can simidi ve halat korkuluk.
- **Engeller:** fener direkleri, banklar ve tekne yanaşma kenarı. Hepsi `pierObstacles()` ile aynı veriden türer.
- **Kabuk:** suyun üstündeki bölgede yer kaplaması çizilmez, çünkü güverte zemindir. `createDistrictShell` bu durumda zemin ağı üretmez.
- **Tıklama düzlemi** bugün kıyıda (`QUAY_INNER_X`) bitiyor. Bu yüzden güverteye tıklanınca hiçbir şey olmuyor. Su üstündeki bölgelerin yürünür kutuları tıklama düzlemine eklenir (`pickPlaneBounds`).
- **Eski kısa iskele (meydanda, z 1) yerinde kalır.** Açılış görüntüsünün bir parçası; tekne için bir engel olur.
  - Plan "taşınır" diyordu. Ama yeni iskele z 66…72'de, eskisinin yerine çakışmıyor.
  - İlk yelkenli de yerinde kalır.

### B2. İskele ve tekne kurucuları

- **`three/builders/pier/createPierBuild.ts`** (`createGymBuild` deseni, adım adım kurulur). Ağlar:

  | Ağ            | İçerik                               |
  | ------------- | ------------------------------------ |
  | `pier:planks` | güverte tahtaları                    |
  | `pier:timber` | kazıklar, kirişler, banklar, babalar |
  | `pier:flat`   | fener metali, can simidi, halat      |
  | `pier:glass`  | fener başları, gece parlar           |
  - Düşük katmanda süslerin bir kısmı kurulmaz. Güverte, banklar ve tekne her katmanda tamdır.
  - `DISTRICT_CONTENT.pier` olarak kaydedilir ([buildDistricts.ts](src/three/builders/buildDistricts.ts)).

- **`three/builders/createBoat.ts`:** yaklaşık 4,2 × 1,7 m'lik bir motorlu tekne.
  - Parçaları: gövde, güverte, dümen konsolu, ön cam, koltuk ve dıştan takma motor.
  - **Tek ağdır**, `toFlatColor` ile.
  - Pivot adı `pier:boat`. Hareket ettiği için gölge düşürmez.
- **Dümen suyu izi** (`three/vehicles/Wake.tsx`): önceden ayrılmış bir halka arabellek (son N nokta) ve tek bir saydam şerit ağı. Kare içinde bellek ayrılmaz.
  - Yalnızca tekne hız eşiğinin üstündeyken görünür.
- **Bütçe:** iskele 4 çağrı, tekne 1, iz 1. Toplam 6 çağrı ve yaklaşık 6 bin üçgen. Bölge bütçesi (25 / 30 000) birim testle denetlenir.

### B3. Araç simülasyonu (`src/three/vehicles/`, saf ve test edilir)

ADR-0020'nin çekirdeği budur. 12G'deki çarpışan oto da bu simülasyonu kullanacak.

- **`vehicleSim.ts`:** `stepVehicle(state, input, dt, params, world)`.
  - Durum: `{ x, z, yaw, speed }`.
  - Girdi: `{ headingX, headingZ, throttle, boost }`.
  - Gaz verme, sürtünme ve en yüksek hız vardır. Dönüş hıza bağlıdır: duran tekne yerinde dönmez, en küçük dönüş yarıçapı vardır.
  - Kare içinde bellek ayrılmaz.
- **`collide.ts`:** çarpışma için daireler ve dikdörtgenler, `VehicleWorld` içinde.
  - Çarpışınca tekne engelin dışına itilir. Hızının engele dik payı yumuşakça geri sekme katsayısıyla tersine döner; boyuna payı korunur.
- **Su sınırı** (`config/pier/boat.ts`, `SEA_AREA`):
  - büyük bir kutu, kıyı payı `COAST_X + 1,5`;
  - kum sahilin sığ şeridi (x 30…38, z 34…130) bir dikdörtgen engeldir;
  - eski iskele ve yeni iskele de dikdörtgen engeldir. Tekne yeni iskelenin kazıklarının arasından geçemez.
- **Engeller:**
  - mendirek ve fener kayaları ile kale adası ve kayaları: hazır `FOAM_SPOTS` dairelerinden ([scenery.ts:374](src/config/scenery.ts#L374));
  - üç yelkenli: `BOATS`'tan, gövde uzunluğu × ölçek kadar bir daire.
- **Yön sürme** (`steer.ts`): tuşlar yürürken olduğu gibi **ekrana göredir**. "Yukarı" basılıysa tekne kuzeye döner ve hızlanır; "aşağı" basılıysa geri döner. Shift hızlandırır.
  - Böylece yürümeyle aynı alışkanlık sürer. Tanka benzer "sola dön, sağa dön" sürüşüne gerek kalmaz.
- **Tıklama ya da dokunma ile sürme:** `autopilot.ts`.
  - Tekne, denizde tıklanan noktaya döner. Yaklaştıkça yavaşlar ve `arriveM` içinde durur.
  - Yol üstündeki dairelerden kaçmak için basit bir "engelden sap" kuralı vardır.
- **"İn" ile dönüş:** aynı otomatik pilot tekneyi bağlama yerine götürür.
  - En çok `returnTimeoutS` sürer (başlangıç 25 s). Süre dolarsa ya da hareketi azalt açıksa tekne doğrudan yerine konur (`placeVersion`).

### B4. Binme, sürme, inme (mevcut sistemin genişlemesi)

- **Yeni hedef:** `SquareTarget` içinde `{ kind: "vehicle", id: "boat" }` ([squareLife.ts](src/config/squareLife.ts)).
- **Yeni aktivite:** `driving { vehicleId, posture: "sit", version, elapsedS, from, phase: "boarding" | "driving" | "returning" }` ([playerSim.ts](src/three/character/playerSim.ts)).
- **Binme:**
  - Tekneye tıklanır ya da "Aletler" → "Tekne" seçilir.
  - Karakter iskele başındaki biniş noktasına yürür.
  - `settleMount` ile koltuğa oturur. Koltuğun yeri `placeMount` deseniyle bulunur: pivotun dünya matrisi × koltuk kayması.
- **Sürme:**
  - `three/vehicles/BoatDriver.tsx`, `FRAME_PRIORITY.life`'ta çalışır. Simülasyonu adımlar, `pier:boat` pivotunu yerleştirir ve `follower.x/z/yaw`'u teknenin konumuna yazar (`placeOnStation` deseni).
  - Böylece kamera, gölge, etiketler ve probe kendiliğinden tekneyi izler. `moveVersion` artırılmaz, aktivite bozulmaz.
- **Klavye:** [SquareKeyboardInput.tsx](src/three/input/SquareKeyboardInput.tsx) sürüş sırasında `takeOver`/`standUp` çağırmaz. Yön niyetini paylaşılan bir `VehicleControl` nesnesine yazar.
- **Fare ve dokunma:** [PointerInput.tsx](src/three/input/PointerInput.tsx) sürüş sırasında şöyle davranır:
  - su yüzeyine (`SEA_LEVEL` düzlemi) tıklama ya da dokunma otomatik pilot hedefi olur; düz sol tıklama da kabul edilir;
  - bir eve ya da başka bir hedefe tıklanırsa önce inilir, sonra yürünür.
- **Kamera:** [CameraRig.tsx](src/three/camera/CameraRig.tsx) sürüşte `WALK_BOUNDS` yerine `SEA_AREA ∪ WALK_BOUNDS` ile sınırlar.
  - Takip mesafesi `CAMERA.vehicle.extraDistanceM` kadar (başlangıç 6 m) yumuşakça artar ve inince geri döner.
- **Sallanma:**
  - Bağlıyken tekne yelkenliler gibi sallanır (`BOAT_MOTION` desenine yeni bir giriş).
  - Sürerken hıza göre burnu kalkar, dönüşte hafif yatar.
  - Hareketi azalt açıkken sallanma ve yatma olmaz. Sürüş aynen çalışır, iz görünür.
- **İnme:** "İn" düğmesi ya da Escape.
  - Tekne bağlama yerinde ya da yakınındaysa (`dockRadiusM`) karakter iskeleye çıkar.
  - Uzaktaysa önce otomatik pilotla döner, sonra iner.
  - Bölge listesiyle ya da bar bağlantısıyla bir yere gidilirken `leaveApparatus` sürüş dalına girer: tekne yerine konur, karakter iskelede ayağa kalkar ve yürüyüş oradan başlar.
- **Durum çubuğu** ([store/activity.ts](src/store/activity.ts), [activityStatus.ts](src/three/life/activityStatus.ts), [ActivityStatus.tsx](src/components/scene/ActivityStatus.tsx)):
  - Sürüş sırasında "Kalk" düğmesinin yazısı **"İn"** olur (`ACTIVITY_TEXT`).
  - Düğme, bölgeden bağımsız olarak açık denizde de görünür.
  - "İn"den sonra odak "Aletler"e döner (`useFocusHandOff`).
- **Duyurular:**
  - "Tekneye binildi. Yön tuşlarıyla ya da denize tıklayarak sürülür."
  - "İskeleye dönülüyor."
  - "Tekneden inildi."
- **"Aletler" listesi:** `DISTRICT_USABLES.pier` içinde "Tekne" ve "Bank" bulunur.
- **Metin alternatifi:** meydanın metin alternatifi iskeleyi ve tekneyi anlatır.
- **Probe:** `life.activity: "driving"` ve `life.vehicle: { x, z, yaw, speed, phase, docked }`. `usableScreen` tekneyi de kapsar.

### B5. Testler

**Birim:**

- Araç simülasyonu:
  - hızlanma, en yüksek hız ve sürtünmeyle durma;
  - ekrandaki yöne dönme;
  - sınırın içinde kalma;
  - daireden ve dikdörtgenden sekme;
  - sayının bozulmaması (NaN yok);
  - otomatik pilotun hedefe varması;
  - birkaç başlangıç noktasından bağlama yerine zamanında dönüş, kale adasının arkası dahil.
- İskele:
  - güverte bölgenin içinde;
  - A\* ile gym varışından iskele varışına ve biniş noktasına ulaşılıyor;
  - bölge bütçesi her katmanda tutuyor.
- Tekne ve yelkenli tek ağ.
- Meydan ayrıntısı:
  - gymden gizli;
  - meydandaki her kamera mesafesinden görünür.
- Eski testler güncellenir:
  - `districts.test.ts`: açık bölgeler listesi.
  - `worldGrid.test.ts`: "kapalı bölge" iddiası.
  - `districtGround.test.ts`: tıklama düzlemi.
  - `stages.test.ts`: aşama adları.

**E2E** (`e2e/pier.spec.ts`, gym deseni):

- "Bölgeler" → İskele; karakter güvertede (x > `COAST_X`).
- Tekneye tıklayınca `driving` başlıyor.
- Yukarı ok basılı tutulunca tekne ilerliyor.
- Denize tıklayınca tekne o noktaya yaklaşıyor.
- "İn" ile karakter iskelede, aktivite `none`.
- Escape ile inme.
- Hareketi azalt açıkken sürüş çalışıyor.
- Mobilde dokunma.
- axe denetimi.

### B6. Belgeler

- **Yeni ADR-0020:** araç simülasyonu, sürüş aktivitesi, kamera ve deniz sınırı, otomatik pilot ve dönüş, erişilebilirlik.
- ADR-0019'a "Ek: Aşama 12E": bütçe kazançları ve bakış noktası tabloları (gündüz, akşam, gece).
- Plan dosyasının "İlerleme" bölümü ve proje hafıza notu güncellenir.
- Commit'ler:
  - `feat: walkable pier on the beach (stage 12E)`
  - `feat: drivable motor boat (stage 12E)`
  - `test(e2e): board, drive and leave the boat`
  - `docs: ADR-0020 vehicles and progress of stage 12E`

### B sonucu (tamamlandı, 2026-11-15)

- B1–B5 yapıldı. Kararlar ADR-0020'de, ölçümler ve notlar ADR-0019'un 12E ekindedir.
- **Bütçe** (GPU, 1440 × 900):
  - gym görünümü 97'den 103'e çıktı;
  - iskele görünümü 86 çağrı / 102 342 üçgen (orta katman, gece);
  - açık denizde 22–46 çağrı.
- **Son incelemede düzeltilenler:**
  - dümen suyu izi hiç görünmüyordu: nokta aralığı her karede sıfırlanıyordu;
  - önden çarpan tekne bir karede 180° dönüyordu;
  - klavyeyle binince odak kayboluyordu;
  - sürerken karaya tıklayınca tekne kıyıya sürülüyordu;
  - uzaktan bakınca tekne iskelesiz görünüyordu;
  - dönüş sonunda sıçrama ve yanlış "Tekneye binildi" tekrarı vardı;
  - dönüşte düğme "Hemen in" olur;
  - odak "İn"deyken W A S D tekneyi sürer.
- **Plandan sapmalar:**
  - Tıklama düzlemine ek gerekmedi: tıklama yer düzlemiyle analitik olarak kesişir. Eklenen ağ kaldırıldı.
  - İskele ve tekne tek bir `feat` commit'inde: kodları iç içe geçtiği için ayrı commit'ler tek başına derlenmezdi.
- **E2E:** `pier`, `gym`, `districts`, `park` ve `keyboard` yeşil (70 geçti). Tam takım bir kez çalıştı. Kalan iki sorun 12E'den bağımsızdır; ADR-0019'un 12E notlarındadır.

---

## Doğrulama (her bölümün sonunda)

1. `npm run check`: lint, typecheck, test ve build. A5'ten sonra `format:check` de yeşil olmalı.
2. Bütçe:
   - `measure-scene-budget.mjs --viewpoints --time day|evening|night`;
   - üç katmanda, GPU'lu tarayıcıda;
   - bakış noktaları: doğma, bahçe, park, gym ve iskele;
   - teknenin açık denizdeki görünümü Playwright MCP ile elle ölçülür.
   - Sınır: her yerde ≤ 120 çağrı ve ≤ 160 bin üçgen.
3. E2E:
   - `E2E_GPU=1`, en az 2 worker;
   - önce 3100 portu boşaltılır, eski derleme kullanılmaz;
   - önce `pier`, `gym` ve `districts`; en sonda **tam takım bir kez**.
4. Alt ajanlar:
   - `three-specialist` ve `code-reviewer`;
   - `a11y-perf-auditor`: klavye ve "İn" odağı, hareketi azalt;
   - `ui-design-qa`: 1440, 768 ve 390 genişlikte.
   - Kritik bulgular düzeltilir, sonra commit atılır.

## Varsayımlar (onayda düzeltilebilir)

- Tekne tuşlarla **ekrana göre** sürülür, yürümede olduğu gibi. "Sağa basınca tekne sağa döner" türü sürüş seçilmedi.
- "İn" denizin ortasında basılırsa tekne kendisi iskeleye döner ve karakter orada iner.
- Eski kısa iskele ve ilk yelkenli yerinde kalır; tekne için birer engel olurlar.
- Motor sesi yok; ses sonraki işlere kalır.
- Pier fenerleri gece yalnızca camlarıyla parlar. Işık havuzu eklenmez, çağrı tasarrufu için.
