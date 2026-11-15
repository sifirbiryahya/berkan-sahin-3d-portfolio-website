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
