# ADR-0020: Araçlar ve sürüş (iskeledeki motorlu tekne)

- **Durum:** Kabul edildi (Aşama 12E, bölüm B, 2026-11-15).
- **İlgili kararlar:** ADR-0019 (bölgeler, birleşik yürüme alanı, oturma ve alet aktiviteleri), ADR-0016 (yaşayan meydan, `SquareLife`).
- **Plan:** `docs/plans/stage-12e-pier-boat.md`, "Bölüm B".

> Plan: gymin sahilinden denize uzanan, üzerinde yürünebilen bir iskele ve ucunda bağlı, binilip sürülebilen küçük bir motorlu tekne. Tuşlar yürürken olduğu gibi ekrana göre çalışır. "İn" denizin ortasında basılırsa tekne kendisi iskeleye döner.

## Bağlam

Bölgelerdeki her etkileşim şimdiye kadar yerinde duran bir şeydi: bank, salıncak, gym istasyonu. Karakter bir noktaya yürür, yerleşir, ayağa kalkar. Tekne ise karakteri taşıyan, hareket eden ilk nesnedir.

Bu yüzden birkaç şey yeni çözüm istedi:

- kendi hareket kuralı olan bir araç;
- yürüme alanının dışında, denizde kalan bir sınır;
- kameranın denizde izlemesi;
- binme, sürme ve inme için bir aktivite.

12G'deki çarpışan oto da aynı çekirdeği kullanacak.

## Karar 1: Saf araç simülasyonu (`src/three/vehicles/`)

- **`vehicleSim.ts`:** `stepVehicle(state, input, dt, params, world)` çağrısı.
  - Durum: `{ x, z, yaw, speed }`.
  - Girdi: `{ headingX, headingZ, throttle, boost }`.
  - three.js kullanmaz, kare içinde bellek ayırmaz, birim testlerle sınanır.
- **Sayılar** (`config/pier/boat.ts`, `BOAT_SIM`):
  - en yüksek hız 9 m/s, Shift ile × 1,5;
  - ivme 3,2 m/s²;
  - suyun sürtünmesi;
  - en çok 2,2 rad/s dönüş;
  - geri sekme katsayısı 0,35.
- **Dönüş hıza bağlıdır.** Duran tekne yerinde dönmez; en küçük dönüş çemberi yaklaşık 1,6 m'dir.
  - Gaz basılıyken dönüş en az `minTurnSpeedMps` (1,2 m/s) hızındaymış gibi hesaplanır. Böylece duvara dayanmış bir tekne dönüp uzaklaşabilir.
- **Çarpışma** (`collide.ts`): daireler ve dikdörtgenler (`VehicleWorld`).
  - Tekne engelin dışına itilir. Hızın engele dik payı katsayıyla tersine döner; boyuna payı korunur.
  - **Önden çarpma:** sekmiş hız burnun tersine bakıyorsa burun dönmez, yalnızca yana kayma kalır. Teknenin bir karede 180° dönmesi böyle önlendi (ilk sürümde görülen hata).
  - Bir çarpma burnu en çok `maxBumpTurnRad` (30°) çevirir.
  - Dönüş hızı (`yawRate`, yatma için kullanılır) sınırlanır.
- **Deniz sınırı** (`SEA_AREA`): kıyının 1,5 m açığından başlayan büyük bir kutu.
  - **Dikdörtgen engeller:** kum sahilin sığ şeridi, eski kısa iskele ve yeni iskelenin güvertesiyle baş platformu. Tekne kazıkların arasından geçemez.
  - **Daire engeller:** mendirek ve fener kayaları, kale adası ve kayaları (`FOAM_SPOTS`'tan) ve üç yelkenli (gövde uzunluğu × ölçek).

## Karar 2: Sürme yolları

- **Tuşlar ekrana göredir** (`steer.ts`): yürümeyle aynı alışkanlık.
  - "Yukarı" basılıysa tekne ekranın yukarısına döner ve hızlanır.
  - "Aşağı" tekneyi kameraya doğru çevirip sürer, geri vites yoktur.
  - "Sola dön / sağa dön" türü tank sürüşü seçilmedi.
- **Tıklama ya da dokunma** (`autopilot.ts`, `route.ts`): denizde tıklanan noktaya otomatik pilot.
  - Yaklaştıkça yavaşlar, `arriveM` (1,8 m) içinde durur.
  - **Rota:** engellerin şişirilmiş çevresinin köşelerinden ve teğetlerinden basit bir sapma rotası.
    - Birbirine değen daireler (kale adası ve kayaları) tek bir çevreleyen daire sayılır.
    - Bir dikdörtgenin köşeleri yakındaki dikdörtgenlerle birlikte hesaplanır (güverte ve baş platform).
  - Tıklanan nokta bir engelin çevresine düşüyorsa dışarı itilir (`freeTarget`).
- **Karaya ya da iskeleye tıklamak** (`boatClick.ts`, `isLandClick`) tekneyi kıyıya sürmez.
  - Sürüş biter: tekne yerine konur, karakter biniş noktasında ayağa kalkar ve tıklanan yere yürür.
  - Bir eve ya da başka bir hedefe tıklamak da böyledir.

## Karar 3: Sürüş aktivitesi

- **Yeni hedef:** `SquareTarget` içinde `{ kind: "vehicle", vehicleId }`. Tıklama hacmi yalnızca tekne görünürken vardır.
- **Yeni aktivite:**
  - `driving { vehicleId, posture: "sit", version, elapsedS, from, phase, resumed }` ([playerSim.ts](../../src/three/character/playerSim.ts));
  - `phase`: `boarding | driving | returning`.
- **Binme:**
  - Karakter iskele başındaki biniş noktasına yürür.
  - Koltuğa, pivotun dünya matrisi × koltuk kayması ile oturur (`placeMount` deseni).
- **Sürme:**
  - [BoatDriver.tsx](../../src/three/vehicles/BoatDriver.tsx) `FRAME_PRIORITY.vehicle`'da çalışır (−3,3). Kare sırası: tuşlar (−3,5), sonra tekne, sonra aktivite koltuğa oturtur (−3,2), sonra karakter, en son kamera.
  - Karakterin konumu teknenin konumuna yazılır. Böylece kamera, gölge, etiketler ve probe tekneyi kendiliğinden izler.
  - `moveVersion` artmaz.
- **İnme:** "İn" düğmesi, Escape ya da karaya tıklama.
  - Bağlama yerine `dockRadiusM` (4,5 m) yakınsa karakter hemen iskeleye çıkar.
  - Uzaktaysa tekne otomatik pilotla döner (`returning`, "İskeleye dönülüyor."), sonra iner.
  - Dönüş en çok `BOAT_RETURN.timeoutS` (25 s) sürer. Süre dolarsa ya da hareketi azalt açıksa tekne doğrudan yerine konur.
  - Dönüş 0,6 m'de biter; konma sıçraması küçük kalır.
  - Dönerken bir tuşa basmak ya da denize tıklamak dönüşü iptal eder ("Tekne yeniden sürülüyor.").
- **Bölge listesiyle bir yere gitmek:** `leaveApparatus` sürüş dalına girer. Tekne yerine konur, karakter biniş noktasından yürür.
- **Tekne yalnızca iskele görünürken görünür**, ya da sürülürken. Uzaktaki bir bölgeden bakınca iskelesiz bir tekne yüzmez.

## Karar 4: Kamera

- Sürüşte izlenen nokta `WALK_BOUNDS` yerine `SEA_AREA ∪ WALK_BOUNDS` içinde sınırlanır (`DRIVE_BOUNDS`).
- Takip mesafesi `CAMERA.vehicle.extraDistanceM` (6 m) kadar yumuşakça artar, inince geri döner. Hareketi azalt açıkken artış yumuşatılmaz, bir anda olur.

## Karar 5: Görsel

- **Tekne** ([createBoat.ts](../../src/three/builders/createBoat.ts)): yaklaşık 4,2 × 1,7 m.
  - Gövde, güverte, dümen konsolu, ön cam, koltuk ve dıştan takma motordan oluşur.
  - Renkleri köşelere işlenmiş tek bir ağdır (`toFlatColor`), yani tek çizim çağrısı. Hareket ettiği için gölge düşürmez.
- **Sallanma:**
  - Bağlıyken yelkenliler gibi sallanır (`BOAT_MOTION.motor`).
  - Sürerken hıza göre burnu kalkar, dönüşte yatar.
  - Bağlıyken salınım kalkışta yumuşakça söner.
  - Hareketi azalt açıkken ne sallanma ne yatma olur.
- **Dümen suyu izi** ([Wake.tsx](../../src/three/vehicles/Wake.tsx), [wakeTrail.ts](../../src/three/vehicles/wakeTrail.ts)):
  - önceden ayrılmış bir halka arabellek ve tek bir saydam şerit ağı;
  - en yeni nokta kıçla birlikte gider, yeni sabit nokta son sabit noktadan `spacingM` (0,7 m) uzaklaşınca eklenir;
  - arabellek kapasitesi en yüksek hızdan türer (49 nokta), iz kesilmeden söner;
  - tekne yerine konunca iz silinir;
  - kare içinde bellek ayrılmaz.

## Karar 6: Erişilebilirlik

- **Durum çubuğu:**
  - Sürüş sırasında "Kalk" düğmesinin yazısı **"İn"** olur. Erişilebilir adı "İn: karakter tekneden iner", görünen yazıyla başlar (WCAG 2.5.3).
  - Düğme açık denizde de görünür.
- **Duyurular** (canlı bölge):
  - "Tekneye binildi. Yön tuşlarıyla ya da denize tıklayarak sürülür."
  - "İskeleye dönülüyor."
  - "Tekne yeniden sürülüyor."
  - "Tekneden inildi."
- **Odak:**
  - Sürüş boyunca bölge yayınlanmaz, bu yüzden "Aletler" gizli kalır. Bağlama yeri bölge sınırının dışında olduğu için önceden düğme yanıp sönüyordu.
  - "Aletler"den "Tekne" seçilince odak "İn"e geçer. İnince odak "Aletler"e döner.
- **Metin alternatifi:** meydanın metin alternatifi iskeleyi, tekneyi ve nasıl sürüldüğünü anlatır.

## Sonuçlar

- **Bütçe:** iskele 4 çağrı, tekne 1, iz 1. Bakış noktası ölçümleri ADR-0019'un 12E ekindedir. Açık denizde sahne 22–40 çağrıdır.
- **Probe:** `life.activity: "driving"`, `life.vehicle: { x, z, yaw, speed, phase, docked }`, `life.usableScreen.boat`.
- **Testler:**
  - birim: `vehicleSim`, `autopilot` (kale adasının arkası dahil 10 noktadan dönüş), `steer`, `wakeTrail`, `boatClick`, `pier.test.ts` ve `squareLife.test.ts` içinde `driving` bloğu;
  - e2e: `e2e/pier.spec.ts`, masaüstü ve telefon.
- **Bilinen sınırlar:**
  - Çok uzak kuzey ya da doğudan (> ~300 m) dönüş 28–30 s sürer. 25 s'lik sınır dolunca tekne doğrudan yerine konur.
  - Karaya tıklanınca tekne uzaktaysa bir anda yerine konur. Bu, eve tıklamanın ve bölge listesinin davranışıyla aynıdır.
  - Motor sesi yok.

## Ek: binilen aletler (Aşama 12F, 2026-11-15)

> Lunaparkın dönme dolabı, atlı karıncası ve gondolu (sallanan gemi) binilen aletlerdir. Teknenin aksine sürülmezler: karakter oturur, alet onu taşır ve "İn"e basılana kadar çalışır. Yerleşim ve bütçe ADR-0019'un 12F ekindedir.

### Model kaynağı

- Ücretsiz, hesapsız CC0 modeller arandı (Kenney, Quaternius, KayKit, Poly Pizza). Tek CC0 dönme dolap tek parça bir ağdı: kabinler ayrılamıyor, binilemiyordu. Atlı karınca ve gondol için CC0 model yoktu.
- Üç alet prosedürel çizildi. GLB hattı kurulmadı; `LICENSES` dosyaları değişmedi. Kenney Coaster Kit (CC0) 12G'nin hızlı treni için adaydır.

### Hareket: `src/three/rides/` (saf, test edilir)

- **Dönen aletler** (dolap, karınca), `rideMotion.ts`. Durum `{ angle, speed, mode }`:
  - `idle`: boşken yavaş döner (dolap 90 s'de, karınca 20 s'de bir tur);
  - `run`: binilince döner (dolap 48 s, karınca 12 s);
  - `stopAt`: verilen açıda tam durur, `v = min(seyir, √(2·a·kalan))` kuralıyla. Yalnızca ileri döner, hedefi aşmaz. Dolabın en kötü durması yaklaşık 16 s.
- **Sarkaç** (gondol): `{ clock, amplitude }`. Binilince genlik 15 s'de 50°'ye çıkar; periyot sarkaç boyundan gelir (yaklaşık 5,9 s). Durunca genlik üstel söner (0,33/s); 0,5°'nin altında gemi dinlenir. Boşken gemi durur.
- **Yuvalar:** `rideSeats.ts` koltuğun dünyadaki matrisini saf matematikle verir:
  - kabin göbeğin çevresinde döner ama hep diktir;
  - at platformla döner ve sinüsle iner-çıkar (atlar arasında faz farkı vardır);
  - gemi oturağı pivot × sallanma açısıdır.
- **`rideRuntime.ts`** her aletin durumunu tutar. **`RideDriver.tsx`** `FRAME_PRIORITY.rides` (−3,25) ile aktiviteden (−3,2) önce çalışır: aletleri adımlar, pivotları ve örnek matrislerini yazar. Binici ile alet aynı karede aynı açıdan hesaplanır, bir kare geride kalmaz. Oda açıkken (`active` değil) durur; kare içinde bellek ayrılmaz.

### `riding` aktivitesi

- Yeni hedef `{ kind: "ride", rideId }`, yeni aktivite `riding { rideId, slot, posture, phase, … }`. `phase`: `waiting` → `boarding` (0,5 s oturma) → `running` → `stopping`.
- **Akış:**
  1. Alete tıklanır ya da "Aletler"den seçilir; karakter biniş noktasına yürür. 14 m kala alet çağrılır (`stopAt`) ve bir yuvayı girişe getirir.
  2. Karakter platformda ayakta bekler. Yuva gelince oturur (`settleMount`), alet `run`'a geçer.
  3. "İn" ya da Escape: `stopping`. Dolap kabini aşağı, karınca atı girişe getirir; gondol söner. Düğme "Hemen in" olur, ikinci basış hemen indirir. 20 s içinde (`stopTimeoutS`) durmazsa karakter yine iner.
  4. Karakter biniş noktasında ayağa kalkar.
- **Başka yere tıklama ya da bölge listesi** (`leaveApparatus`): karakter biniş noktasına konur, yürüyüş oradan başlar; alet boş olarak kendi durur. Hiçbir şey istemeyen bir tıklama (gökyüzü, yürünemeyen yer) ya da binilen alete tıklama karakteri indirmez.
- Beklerken bir yürüme tuşu karakteri platformdan çıkarır. Binince yürüme tuşları çalışmaz.
- **Duruşlar:** kabinde `sit`, gemide `sitHold` (eller tutamakta), atta yeni `astride` (bacaklar iki yana, eller direkte).

### Kamera

- Değerler alet başınadır (`CAMERA.ride.byRide`):

  | Alet    | `liftShare` | `followShare` | Ek uzaklık |
  | ------- | ----------- | ------------- | ---------- |
  | Dolap   | 0,7         | 0,3           | 2 m        |
  | Karınca | 0           | 0,3           | 4 m        |
  | Gondol  | 0           | 0             | 8 m        |

- **Dolap:** odak yüksekliği binicinin yüksekliğinin 0,7'si kadar yükselir; tepedeki karakter ekranın ortasında kalır. Ek uzaklık küçük tutuldu, çünkü tepedeki karakter zaten küçük görünüyor (denetimde 1440 px'te yaklaşık 15 px).
- **Yanlamasına** kamera, binicinin biniş noktasından uzaklığının yalnızca `followShare` kadarını izler.
- **Gondol:** gemi biniciyi birkaç saniyede bir 6,5 m sağa sola ve yukarı taşır. Kamera ilk denemede payla izlerken görüntü sallanıyordu (denetimde ±32 px). Artık kamera biniş noktasında sabit durur; bütün gemi görünür.
- **Karakter işareti** (dar ekranda halka ve ok) binerken koltuğun yüksekliğinde çizilir. Önceden dolabın tepesindeyken yerde kalıyordu.
- Platformda beklerken kamera değişmez. Dar ekrandaki yakın kamera (12F bölüm A) binerken de çalışır.

### Erişilebilirlik

- **Duyurular:** "Dönme dolaba binildi.", "Dolap durduruluyor. Hemen inmek için yeniden basın.", "Dönme dolaptan inildi." Karınca ve gondol için de aynı kalıp kullanılır.
- **Odak:** "Aletler"den binince odak "İn"e geçer, inince "Aletler"e döner.
- **Hareketi azalt:**
  - Aletler boşken de binilince de hareket etmez.
  - Binişte yuva girişe bir anda konur; "İn" hemen indirir.
  - Durum çubuğunda şu not yazar: "Hareketi azalt açık: alet çalışmıyor, karakter oturuyor."
  - Beklerken hareketi azalt açılırsa yuva hemen girişe gelir.
- **Metin alternatifi:** meydanın metin alternatifi lunaparkı ve üç aleti anlatır.

### Testler

- **Birim:**
  - `rideMotion`: durma açıyı aşmıyor ve geri dönmüyor; en kötü süre sınırın içinde; doğru yuva seçiliyor; sarkaç büyüyüp sönüyor ve 50°'yi aşmıyor; hareketi azalt; NaN yok.
  - `rideSeats`: kabin her açıda dik; en alttaki kabin platform yüksekliğinde; at iniş-çıkış aralığında.
  - `squareLife.test.ts` içinde `riding` bloğu: binme, durma, "Hemen in", zaman aşımı, `leaveApparatus`, beklerken ayakta durma, beklerken açılan hareketi azalt.
- **E2E:** `e2e/lunapark.spec.ts`: bölgeye gitme, dolaba binip inme, "Hemen in", karınca ve Escape, klavye ve odak, gondol, hareketi azalt, telefonda dokunma, axe.

## Ek: aşama 18, hızlı tren, çarpışan oto ve balon vurma (2026-12-23)

### Hızlı tren (`src/three/rides/trackMotion.ts`, `config/lunapark/coaster.ts`)

- Dördüncü binilen alettir ama dönmez: durumu ray üzerindeki yoldur. Tren kendi ağırlığıyla kayar (yer çekimi, tekerlek ve hava direnci); yavaşladığı yokuşta zincir çeker, istasyonda fren yapar. Adım 1/60 saniyedir, kare hızına bağlı değildir.
- Ray 240 noktalık bir çizgidir; elle çizilmedi, modelden ölçüldü (ADR-0024, madde 7).
- "İn" trenin istasyona gelmesini bekler (en çok 50 saniye); "Hemen in" hemen indirir. Kamera treni bütün tur boyunca izler.
- **Hareketi azalt:** tren hareketsiz bir anlam taşımadığı için binişe kapalıdır (`needsMotion`); kısa bir not nedenini söyler. Yolda ayar açılırsa karakter binmez.

### Çarpışan oto (`src/three/vehicles/arena/`, `config/lunapark/bumper.ts`)

- Teknenin sürüş kodu bir **araç tablosuna** (`config/vehicles.ts`) taşındı: `boatRuntime` yerine `vehicleRuntime`, metinler `VEHICLE_TEXT[id]`. Yeni araç bir satır ve kendi zemini demektir.
- Pistte ziyaretçinin kırmızı arabası ve dört rakip vardır. Rakipler gezinir, ara sıra ziyaretçiye yönelir, sıkışınca ya da çarpılınca başka yere gider (`bumperBrain.ts`). Rastgelelik tohumludur, testte tekrarlanır.
- Çarpma eşit ağırlıkta iki topun çarpmasıdır; momentum korunur, sonuç yana kayma ve küçük bir dönüş verir. Test, arabaların duvardan çıkmadığını ve iç içe geçmediğini denetler.
- "İn" deyince araba yerine kendi döner (en çok 8 saniye), rakipler de yerlerine park eder.
- Kamera piste yukarıdan bakar (`CAMERA.vehicle.byVehicle`): alçaktan bakınca öndeki araba arkadakileri kapatıyordu.

### Balon vurma (`src/lib/balloonGame.ts`, `src/three/games/`)

- Yeni hedef `{ kind: "game" }` ve yeni aktivite `playing`: karakter tezgâhta durur, oyunu simülasyon değil bir store tutar (`store/balloonGame.ts`). Kurallar saf işlevlerdir. Sahne (balona tıklama) ve sayfa (düğmeler) aynı oyunu oynar.
- **Kurallar:** 18 balon, 8 ok, 6 isabet, 45 saniye. Süre ilk okla başlar. Kazanılan ayılar sayfa yenilenene kadar tezgâhta durur.
- **Nişan:** ışın tahtanın düzlemiyle kesiştirilir, en yakın balon alınır (`pickBalloon`). Oyun sürerken tahtanın dışına tıklamak bir şey yapmaz: biraz geniş atılan ok oyunu bitirmemeli.
- **Klavye:** balonlar 3 × 6 düğmedir, oklarla gezilir, biri sekme sırasındadır; odak içeride değilken görünmez. "Aletler"den gelen odak düğmelere, bitince "Yeniden oyna"ya, çıkınca "Aletler"e geçer.
- **Süre (WCAG 2.2.1):** ilk oktan önce "Süresiz oyna" seçilebilir. **Hareketi azalt:** sıralar kaymaz, ok uçmaz, vurulan balon kaybolur.
- **Kamera:** `gameView.ts` tahtanın bütününü her ekran oranında gösterir; dik ekranda tahta üst yarıda durur. Oyun sürerken ev ve bölge etiketleri gizlenir.
- **Malzeme:** balonlar `lamplit` ile çizilir (ışıksız, gölgesi köşe renginde). Tentenin gölgesinde ve gece kararıyorlardı.
- **Ses yok:** sitede efekt sesi altyapısı yok, yalnız müzik var.
