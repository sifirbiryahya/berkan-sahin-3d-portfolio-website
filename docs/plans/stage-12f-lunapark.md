# Aşama 12F: Lunapark I (dönme dolap, atlı karınca, gondol)

## Bağlam

Aşama 12'nin altıncı alt aşaması. Lunapark açılıyor: çitli alan, giriş kemeri, bilet gişesi ve gece yanan ışık zincirleri. İçinde üç alet var ve üçüne de binilir:

- **Dönme dolap:** beyaz kafes çark, renkli asılı kabinler, A biçimli ayaklar. Tabela özgündür, "Ege Güneşi" yazısı kopyalanmaz.
- **Atlı karınca.**
- **Gondol:** iki ayağa asılı, ileri geri sallanan gemi.

Sahibin bu turdaki kararları:

- "Gondol" sallanan gemidir.
- Alet, "İn"e basılana kadar çalışır.

İş 12E'deki gibi iki bölüme ayrılır:

- **Bölüm A:** önceki aşamadan kalan sorunlar.
- **Bölüm B:** lunapark.

Her bölümün kodunu bir Sonnet alt ajanı yazar. Ben her bölümün sonunda gözden geçirir, ölçer ve commit'lerim.

- Dal: `stage-12`.
- Dokunulmayacaklar: `.claude/settings.json` ve `docs/design/music/`.
- **Adım 0:** bu plan, `docs/plans/stage-12f-lunapark.md` olarak repoya kopyalanır. Commit: `docs: plan for stage 12F`.

### Model kaynağı araştırması (sizin "hazır CC0 model" kuralınız)

Ücretsiz, hesapsız ve CC0 lisanslı modelleri aradım: Kenney, Quaternius, KayKit ve Poly Pizza.

- **Dönme dolap:** CC0 olan tek model Poly Pizza'daki "Ferris Wheel" (CreativeTrio). İçine baktım:
  - tek parça bir ağ; çark ve kabinler ayrı değil;
  - yaklaşık 10 700 üçgen, 840 kB, dokulu.
  - Kabinleri dik tutarak çevirmek ve kabine binmek mümkün değil. Fotoğraftaki beyaz kafes görünüme de uymuyor.
- **Atlı karınca ve gondol:** CC0 model yok. Bulunanlar ya CC-BY (atıf ister, örneğin "Merry go 'round") ya da ücretli.
- **Kenney'nin lunapark kiti yok.** Yalnızca "Coaster Kit" var: CC0, hızlı tren rayları ve vagonları. Bu 12G'deki hızlı tren için adaydır, orada değerlendirilir.
- **Sonuç:** üç alet ve süsler prosedürel çizilir, yani kodla üretilir. Mevcut sahnenin stiliyle de uyumlu kalır. GLB yükleme hattı kurulmaz. `LICENSES` dosyaları değişmez.

---

## Bölüm A: Sorunlar ve çözümleri

### A1. `room.spec.ts` telefonda hep kalıyor

**Sorun:** test, fare ile bakış katmanını (`[data-room-look="false"]`, `e2e/room.spec.ts:277`) bekliyor. Bu katman dokunmatik ekranda hiç çizilmiyor (`RoomLookOverlay`, `coarse`).

**Çözüm:** bu beklenti yalnızca fare olan projelerde yapılır. Testin geri kalanı telefonda da çalışır.

### A2. `quality.spec.ts` yalnızca GPU'da kalıyor

**Sorun:** ekran kartının gölgelendirici derleyicisi (ANGLE d3d11) X4122 ve X4008 uyarılarını yazıyor. Testin süzgeci (`:51`) bunları hata sayıyor.

**Çözüm:** süzgece bu iki uyarı kodu eklenir. Dar bir düzenli ifade kullanılır: yalnızca uyarı satırları geçer, gerçek GL hataları (`GL_INVALID`) yine yakalanır. Bir birim testi ya da test içi örnek bunu sabitler.

### A3. Teknenin simülasyon sayıları arayüz paketine giriyor

**Sorun:** "Aletler" menüsü `config/pier/usables.ts` üzerinden bütün `boat.ts`'i yüklüyor. Bu dosyada simülasyon sayıları, `scenery` ve `world` var; hepsi gereksiz yere sayfanın arayüz koduna giriyor.

**Çözüm:**

- `PIER_BOAT` (id, pivot, mesh, label) ve `probeHeightM`, yeni `config/pier/names.ts` dosyasına taşınır.
- `usables.ts` ve `three/life/activityStatus.ts` buradan okur.
- Arayüz paketinin boyutu önce ve sonra ölçülür (gzip).

### A4. Dümen suyu izi oda açıkken de çalışıyor

**Çözüm:**

- `Wake`, `BoatDriver`'dan `active` alır. Oda açıkken `useFrame` hemen döner.
- `WorldMotion`'a da aynı `active` bayrağı verilir (`Experience.tsx:144`). Lunaparkın boş aletleri de orada döneceği için bu önemli.

### A5. Açık "Bölgeler" listesi "Aletler"i örtüyor (768 ve 390 px)

**Sorun:** iki öğe de ekranın sağ kenarına yaslı. Liste camı saydam olduğu için arkadaki düğme soluk görünüyor.

**Çözüm:**

- "Bölgeler" listesinin açık olduğu, küçük bir store alanına yazılır.
- Dar ekranda (bar tam genişlikteyken), liste açıkken yüzen "Aletler / Kalk" grubu `invisible` olur. Böylece ne görünür ne de odak alır.
- Liste kapanınca grup geri gelir.

### A6. "Aletler" listesinde simge yok

**Çözüm:**

- `components/scene/usableIcons.ts`, `districtIcons.ts` deseniyle kurulur.
- Her kullanılabilir şeyin bir lucide simgesi olur: bank, salıncak, tekne, dambıl, dönme dolap…
- Simgeler yalnızca `components/ui/icons.ts` üzerinden alınır.
- Satır, "Bölgeler" satırıyla aynı düzende olur: `aria-hidden` simge ve yazı.

### A7. Telefonda tekne çok küçük (30–40 px)

**Sorun:** dar ekranda kamera, meydan sığsın diye uzaklık ölçeği kadar geri çekiliyor. 390 × 844'te bu ölçek 4,66.

**Çözüm:**

- Sürerken, alete binmişken ve iskele bölgesindeyken bu ölçeğe bir üst sınır konur: `CAMERA.closeUp.maxFitScale`.
- Başlangıç değeri 2,5'tir. Değer, 390 × 844 ekran görüntüsüyle seçilir. Hedef: tekne en az yaklaşık 60 px genişlikte.
- Görünürlük sınırları aynı (sınırlanmış) ölçeği kullanır. Bu bir testle denetlenir.
- Geçiş yumuşaktır. Hareketi azalt açıkken bir anda olur.

### A8. İngilizce alet adları

"Bench press" ve "Monkey bar" görünen yazılarda `lang="en"` içine alınır. Ekran okuyucu bunları böylece İngilizce okur (WCAG 3.1.2).

Adlar değişmez. Türkçe ad kararı yine sizde.

### Sonraya kalanlar (bilerek)

- **Görsel kalite aşamasına:** iskele güvertesinin gece kararması ve kıyının gece düz gri görünmesi.
- **Aşama 13'e:** 1440 px'te en uzak zoom'da doğma noktası 109 çağrı / 168 000 üçgen ölçüyor.
  - Lunapark güneyde, kameranın arkasında kalıyor. Bu yüzden bu ölçümü kötüleştirmemeli.
  - Bölüm B'de yeniden ölçülür.

### A sonu

- `npm run check` çalıştırılır.
- E2E: `room`, `quality`, `pier` ve `park` (GPU, 2 worker).
- 390 ve 768 px'te ekran görüntüleri alınır.
- Commit'ler:
  - `test(e2e): skip the mouse-look check on touch screens`
  - `test(e2e): ignore ANGLE shader compiler warnings`
  - `perf: keep boat simulation numbers out of the UI chunk`
  - `perf: pause the wake and world motion while a room is shown`
  - `fix: keep the activity controls clear of the open district list`
  - `feat: icons in the usables list`
  - `fix: closer camera on narrow screens while driving or riding`

### A sonucu (tamamlandı, 2026-11-15; commit b395741…1eee000)

- A1–A8 yapıldı. `npm run check` ve `format:check` yeşil.
- **E2E** (GPU, 2 worker): `room`, `quality`, `pier`, `park` ve `districts` masaüstü ve telefonda yeşil.
  - Önceden hep kalan iki test artık geçiyor: `room.spec.ts:251` telefonda, `quality` yüksek katman GPU'da.
- **A3:** sayfanın ilk yüklenen kodu yaklaşık 2,4 kB (gzip) küçüldü. `boat.ts` artık yalnızca sahnenin tembel yüklenen parçasında.
- **A5:** `lg` (1024 px) altında, "Bölgeler" listesi açıkken "Aletler / Kalk" grubu gizlenir. 390 ve 768 px'te ekran görüntüsüyle doğrulandı.
- **A7, plandan sapmalar:**
  - Üst sınır 2,5 yerine **2,2**. 2,5'te sürerken tekne yaklaşık 55 px kalıyordu.
  - Sınır, sert bir kesme yerine 0'dan 1'e yumuşakça karıştırılır (`closeUp.ts`).
  - **İskelenin varış noktası x 52'den 56'ya alındı.** Yakın kamerayla telefonda tekne ekranın sağ kenarında kesiliyordu.
  - Sonuç (390 × 844): iskelede tekne yaklaşık 90 px, sürerken yaklaşık 60 px geniş. Önce 30–40 px'ti.
- **A6:** simgeler `usableIcons.ts` içindedir. Bir kullanılabilir şeyin simgesi yoksa birim testi kalır; bölüm B'nin aletleri de simge almak zorundadır.
- **Not:** `gym/usables.ts`, `stations` ve `park/equipment` üzerinden orta büyüklükte bir veri zincirini arayüz koduna taşıyor. Küçük bir kazanç; Aşama 13'e bırakıldı.

---

## Bölüm B: Lunapark

### B1. Bölge ve yerleşim (config)

- `config/districts/lunapark.ts` içinde `open: true` yapılır.
- Yeni klasör `src/config/lunapark/`, gym ve iskele desenindedir:
  - `layout` (ana ölçüler ve `LUNAPARK_NAMES`);
  - `wheel`, `carousel`, `ship` (alet ölçüleri ve hızları);
  - `decor` (gişe, kemer, ışık zincirleri, banklar; `essential` bayrakları);
  - `usables`;
  - `obstacles` (`lunaparkObstacles()`, `NAV_SOURCE.base`'e eklenir).
- **Yerleşim** (x −72…−8, z 50…124). Kamera kuzeye baktığı için aletler varış noktasının kuzeyindedir:
  - **Giriş:** kuzey kapısında (x −40, z 50) bir giriş kemeri ve ampullerden yazılmış "LUNAPARK" tabelası. Kapının içinde, batı tarafta bilet gişesi.
  - **Dönme dolap:** kuzeybatıda (yaklaşık x −56, z 64). Çark doğu-batı düzlemindedir, kameraya yüzünü gösterir.
    - Göbek 14 m'de, yarıçap 11,5 m, en üst nokta yaklaşık 26 m.
    - 12 açık kabin: yarım duvar, çatı ve oturak. İçindeki karakter görünür.
    - En alttaki kabinin önünde alçak bir biniş platformu vardır.
  - **Atlı karınca:** ortada (yaklaşık x −40, z 80). Yarıçap 6 m, platform 0,5 m yüksekte, tepesinde konik ve fistolu bir tente. Tek halkada 12 at.
  - **Gondol:** kuzeydoğuda (yaklaşık x −22, z 68).
    - A ayaklar 10 m yüksekte, kollar 8,5 m.
    - Gemi 12 m uzunluğunda ve doğu-batı yönündedir; kamera geminin yan yüzünü görür.
    - Beş sıra oturak vardır.
  - **Varış noktası:** güneyde, merkez meydancıkta (x −40, z yaklaşık 96). Kapıdan varışa ana bir yol uzanır, üstünde ışık zincirleri vardır. Yolun kenarında banklar durur.
  - **12G için boş alan:** güney şerit (z 100…124) ve doğu kenar.
- Kesin değerler ekran görüntüleriyle ayarlanır.

### B2. Kurucu: `three/builders/lunapark/`

`createLunaparkBuild(mats, foliageScale)` adım adım kurulur, pier ve gym desenindedir. `DISTRICT_CONTENT.lunapark` olarak kaydedilir.

Ağlar (her biri bir çizim çağrısı):

| Ağ                        | İçerik                                                                                         | Hareket              |
| ------------------------- | ---------------------------------------------------------------------------------------------- | -------------------- |
| `lunapark:flat`           | dolap ayakları, karınca tabanı, gondol çatısı, gişe, kemer, direkler, banklar                  | sabit, gölge düşürür |
| `lunapark:timber`         | biniş platformları, gişe tezgâhı                                                               | sabit                |
| `lunapark:bulbs`          | kemer tabelası, ışık zincirleri, gişe ampulleri (`glass` malzemesi, gece kendiliğinden parlar) | sabit                |
| `lunapark:wheel`          | beyaz kafes çark: iki jant, kollar, çapraz kafes                                               | döner                |
| `lunapark:wheel-bulbs`    | çarkın ampulleri                                                                               | çarkla döner         |
| `lunapark:cabins`         | 12 kabin, tek `InstancedMesh`, renkler örnek başına                                            | dik kalarak döner    |
| `lunapark:carousel`       | dönen platform, direkler, tente                                                                | döner                |
| `lunapark:carousel-bulbs` | tente kenarındaki ampuller                                                                     | döner                |
| `lunapark:horses`         | 12 at, tek `InstancedMesh`                                                                     | döner, iner ve çıkar |
| `lunapark:ship`           | gövde, oturaklar ve kollar                                                                     | sallanır             |

- **Bütçe:** 10 ağ, kabukla birlikte yaklaşık 14 çağrı. Hedef 25 000 üçgenin altında. Sınır, bölge bütçesi olan 25 çağrı ve 30 000 üçgendir.
- **Hareketli parçalar** adlı pivotlarda durur ve gölge düşürmez. Statik gölge haritası yeniden çizilmez.
- **Kabinler ve atlar** `InstancedMesh`'tir: 12 kabin tek bir çağrıyla çizilir. Her karede yalnızca 12 matris yazılır.
- **"LUNAPARK" yazısı** 5 × 7'lik bir nokta fontuyla ampullerden yazılır. Gişe yazısı "BİLET" de böyledir. Font, `config/lunapark/decor.ts` içinde küçük bir harf tablosudur. Doku ya da canvas gerekmez, yazı geceleri parlar.
- **Ampul renkleri** köşelere işlenir. `glass` malzemesi köşe rengini kullanır, böylece renkli ampuller tek bir çağrı olur.
- **Düşük katmanda:**
  - ışık zincirlerinin yarısı, çarkın çapraz kafesi ve tentenin fistoları kurulmaz;
  - kabin ve at sayısı aynı kalır, böylece işlev değişmez.
  - Plandaki "daha az kabin ve at" yerine bu seçildi: koltuk sayısının katmana göre değişmesi binme mantığını karmaşıklaştırıyor.

### B3. Alet hareketi: yeni `src/three/rides/` (saf ve test edilir)

- **`rideMotion.ts`, dönen aletler** (dolap ve karınca):
  - Durum: `{ angle, speed, mode }`. `mode` şunlardan biridir:
    - `idle`: boşken yavaş döner;
    - `run`: binilince döner;
    - `stopAt`: verilen açıda tam durur.
  - `stopAt`, `v = min(seyir, √(2·a·kalan))` kuralıyla yavaşlar. Yalnızca ileri döner, geri dönmez.
  - Sayılar (config):
    - dolap boşken 90 s'de, binilince 48 s'de bir tur;
    - karınca boşken 20 s'de, binilince 12 s'de bir tur;
    - durma hızı ayrı bir değerdir (dolapta en kötü durumda yaklaşık 16 s).
- **Koltuk yuvaları:** `slotAngle(i)`. `nextSlotAtBoarding(angle)`, biniş noktasına ilk gelecek yuvayı verir.
- **`rideMotion.ts`, sarkaç** (gondol):
  - `{ clock, amplitude }`. Genlik binilince 15 s içinde 50°'ye çıkar.
  - Periyot sarkaç boyundan gelir, yaklaşık 5,9 s.
  - Durunca genlik üstel olarak söner. Boşken gemi dinlenir.
- **`rideSeats.ts`:** koltuğun dünyadaki matrisi, saf matematikle hesaplanır:
  - Kabin göbeğin çevresinde döner ama hep dik kalır.
  - At platformla döner ve sinüsle iner-çıkar. İki at arasında faz farkı vardır.
  - Gemi oturağı pivot × sallanma açısıyla hesaplanır.
- **`rideRuntime.ts`** (`boatRuntime` deseni): her aletin durumu ve `seatMatrix(slot, out)`.
- **`RideDriver.tsx`:** yeni `FRAME_PRIORITY.rides` (−3,25), yani aktivitenin (−3,2) önünde çalışır. Böylece binen karakter bir kare geride kalmaz.
  - Aktiviteye bakıp aletin kipini seçer.
  - Hareketi adımlar.
  - Pivotları, kabin ve at matrislerini yazar.
  - Grubun `matrixWorld`'ünü günceller. Ajanın bulduğu "bir kare eski ebeveyn matrisi" tuzağına düşülmez.
  - `active` değilken durur.
- **Hareketi azalt açıkken** aletler boşken durur, binilince de çalışmaz. Binişte yuva biniş noktasına bir anda konur.

### B4. Binme, binip gezme, inme

- **Yeni hedef:** `SquareTarget` içinde `{ kind: "ride", rideId }`.
- **Yeni aktivite:** `riding { rideId, slot, posture, version, elapsedS, phaseS, from, phase }`. `phase` şunlardan biridir:
  - `waiting`: karakter platformda, kabin geliyor;
  - `boarding`: 0,5 s oturma;
  - `running`;
  - `stopping`.
- **Akış:**
  1. Alete tıklanır ya da "Aletler" → "Dönme dolap" seçilir. Karakter aletin biniş noktasına yürür.
  2. O sırada alet `stopAt` ile bir sonraki yuvayı biniş noktasına getirir.
  3. Yuva gelince karakter oturur (`settleMount`), alet `run` kipine geçer.
  4. **"İn" ya da Escape:**
     - `stopping` başlar: dolap kabini aşağı getirir, karınca atı biniş noktasına getirir, gondol söner. Duyuru: "Dolap durduruluyor."
     - Düğmenin yazısı "Hemen in" olur. İkinci basış karakteri hemen indirir.
     - Durma `stopTimeoutS` (20 s) içinde bitmezse karakter yine hemen iner.
  5. Durunca karakter biniş noktasında ayağa kalkar. Duyuru: "Dönme dolaptan inildi."
- **Başka yere tıklama ya da bölge listesi:** `leaveApparatus` sürüş dalındaki gibi davranır. Karakter biniş noktasına konur, yürüyüş oradan başlar. Alet boş olarak kendi kendine durur ve boşta dönmeye döner.
- **Pozlar:**
  - kabin ve gemide `sit` (gemide eller önündeki tutamakta, `seesawArms`);
  - atta yeni `astride` duruşu: bacaklar iki yana, eller direkte. Kalça yüksekliği `hipAboveRootM` ile hesaplanır.
- **Kamera** (`CameraRig`):
  - binerken `focus.y`, karakterin yüksekliğinin `CAMERA.ride.liftShare` kadarıyla yumuşakça yükselir;
  - takip mesafesi `CAMERA.ride.extraDistanceM` kadar artar;
  - böylece dolabın tepesindeki karakter ekranda kalır. `rigMath` `target.y`'yi zaten destekliyor.
- **Tıklama hacimleri:** biniş platformu çevresinde birer silindir ve aletin gövdesi. Dolap için alt kısım, yaklaşık r 4 m, h 8 m.
- **Durum çubuğu ve duyurular:**
  - `RIDE_TEXT`: binildi, durduruluyor, inildi, "İn", "Hemen in";
  - hareketi azalt notu: "Hareketi azalt açık: alet çalışmıyor, karakter oturuyor."
  - Gerekli dallar şuralara eklenir: `describeActivity`, `describeCompleted`, `activeId`, `publishLife` ve `useFocusHandOff`. Binince odak "İn"e geçer, inince "Aletler"e döner.
- **"Aletler":** `DISTRICT_USABLES.lunapark` içinde "Dönme dolap", "Atlı karınca", "Gondol" ve "Bank" bulunur, simgeleriyle (A6).
- **Metin alternatifi:** meydanın metin alternatifi lunaparkı ve üç aleti anlatır.
- **Probe:**
  - `life.activity: "riding"`;
  - `life.ride: { id, slot, phase, angle, seatY }`;
  - `usableScreen` üç aleti de kapsar.

### B5. Gece ışıkları

- Bütün ampuller `glass` malzemesindedir. `TimeOfDayDriver` gece parlaklığı artırır. Ek ışık kaynağı ve ek çağrı yoktur.
- Ampul renkleri sıcak beyaz, kırmızı, sarı ve turkuazdır. Kenar ve tente ampulleri sırayla dizilir.

### B6. Bütçe ve görünürlük

- Bakış noktası ölçümü lunaparkı kendiliğinden kapsar: betik "Bölgeler" listesindeki her bölgeye gider.
- **Hedefler** (orta katman, gece):
  - lunapark görünümü ≤ 115 çağrı ve ≤ 150 000 üçgen;
  - gym, park ve iskele görünümü ≤ 118 çağrı;
  - doğma noktası değişmemeli.
- **Gym görünümü aşarsa** (bugün 103, lunapark görünüme girecek): bölge ayrıntı sınırı bölge başına yapılır (`district.view.detailBeyondM`). Lunaparkın ışık zincirleri, gişe ve banklar `DISTRICT_DETAIL_FLAG` alır ve yaklaşık 45 m ötede gizlenir. Dolap, karınca ve gemi her zaman görünür.
- **Gölge:** lunapark büyük bir bölge (64 × 74 m). Gölge haritası buraya ortalanınca biraz daha bulanık olur. Ekran görüntüsünde bakılır; sorun olursa kenar payı küçültülür.

### B7. Testler

**Birim:**

- `rideMotion`:
  - `stopAt` açıyı aşmadan tam yakalar ve geri dönmez;
  - en kötü durma süresi sınırın içinde;
  - doğru yuva seçiliyor;
  - sarkacın genliği büyüyor ve sönüyor, 50°'yi aşmıyor;
  - hareketi azalt açıkken alet hareketsiz;
  - sayılar bozulmuyor (NaN yok).
- `rideSeats`:
  - kabin her açıda dik;
  - en alttaki kabin platform yüksekliğinde;
  - at iniş-çıkış aralığında kalıyor;
  - oturaklar engellerin dışında.
- `lunapark.test.ts`:
  - içerik bölgenin içinde;
  - promenaddan kapıya, varışa ve üç biniş noktasına A\* ile ulaşılıyor;
  - biniş noktaları engellerin dışında;
  - bütçe her katmanda tutuyor; ağ adları ve sayısı sabit;
  - aşamalı kurulum doğru.
- `squareLife.test.ts`: `riding` bloğu (binme, durma, "Hemen in", `leaveApparatus`).
- A7: sınırlanmış kamera ölçeği ve görünürlük.
- Eski testler güncellenir:
  - `districts.test.ts` (açık bölgeler);
  - `shadowFrame.test.ts` (artık kapalı bölge kalmıyor; test yapay bir kapalı bölgeyle yazılır);
  - `stages.test.ts`.

**E2E** (`e2e/lunapark.spec.ts`, gym ve iskele deseni):

- "Bölgeler" → Lunapark. Karakter bölgenin içinde.
- Dolaba tıklanınca `riding` başlıyor. Birkaç saniye sonra `seatY` yükseliyor. "İn" → `stopping` → `none`; karakter biniş noktasında.
- Klavyeyle "Aletler" → "Atlı karınca", sonra Escape. Odak geri dönüyor.
- Gondol: genlik artıyor, "Hemen in" çalışıyor.
- Hareketi azalt açıkken binince alet dönmüyor, "İn" hemen indiriyor.
- Telefonda dokunarak binme.
- axe denetimi.

### B8. Belgeler

- **ADR-0019'a "Ek: Aşama 12F":** yerleşim, ağlar, bütçe ve bakış noktası tablosu.
- **ADR-0020'ye "Ek: binilen aletler":** dönen ve sarkaç hareket, yuvalar, `riding` aktivitesi, kamera yükselmesi, erişilebilirlik ve CC0 araştırmasının sonucu.
- Plan dosyasına "A sonucu" ve "B sonucu" yazılır. Ana planın "İlerleme" bölümü ve hafıza notu güncellenir.
- **Commit'ler:**
  - `feat: fun fair with rideable ferris wheel, carousel and swing ship (stage 12F)`. Kodları iç içe olduğu için bölge ve aletler tek commit'tir, 12E'deki gibi.
  - `test(e2e): ride the fun fair`
  - `docs: ADR addenda and progress of stage 12F`

### B sonucu (tamamlandı, 2026-11-15)

- B1–B7 yapıldı. Ayrıntılar ADR-0019 "Ek: Aşama 12F" ve ADR-0020 "Ek: binilen aletler" içinde.
- **Doğrulama:**
  - `npm run check` ve `format:check` yeşil: 216 test dosyası, 2776 test.
  - Lunapark bölgesi 13 çağrı, 11 406 üçgen (düşük katmanda 9 850).
  - Bakış noktaları her katmanda ≤ 113 çağrı ve ≤ 152 000 üçgen. Lunapark görünümü 113 çağrı (hedef ≤ 115), gym 107 (hedef ≤ 118).
  - **E2E** (GPU, 2 worker): tam takım 676 geçti, 46 atlandı, kalan yok. Son düzeltmelerden sonra `lunapark`, `pier` ve `park` iki projede yeniden yeşil.
- **Denetimden sonra düzeltilenler:**
  - Hiçbir şey istemeyen bir tıklama (gökyüzü, çim) karakteri dolabın tepesinden indiriyordu. Binilen alete tıklamak da indirip yeniden sıraya sokuyordu. İkisi de artık yok sayılıyor.
  - Beklerken hareketi azalt açılırsa karakter platformda sonsuza kadar bekliyordu. Artık yuva hemen girişe geliyor.
  - Beklerken yürüme tuşları çalışmıyordu (gondol "Hemen in" sonrası yaklaşık 14 s sönerken çıkış yoktu). Artık tuşlar karakteri platformdan çıkarıyor.
  - Karakter beklerken yerde çömeliyordu. Artık ayakta bekliyor, oturma duruşu binişte geliyor.
  - Kamera gemiyle sallanıyordu (±32 px, yaklaşık 3,5 s'de bir). Kamera ayarları artık alet başına; gemide kamera sabit durup bütün gemiyi gösteriyor.
  - Dolabın tepesindeki karakter 1440 px'te yaklaşık 15 px'ti. Ek uzaklık 8 m'den 2 m'ye indi, karakter artık yaklaşık 77 px.
  - Dar ekrandaki karakter işareti binerken yerde kalıyordu. Artık koltuk yüksekliğinde çiziliyor.
  - Lunapark göründüğü ilk karede aletler eski konumlarında çiziliyordu. Artık gizliyken de konumlar yazılıyor.
  - "Durduruluyor" duyurusuna "Hemen inmek için yeniden basın." eklendi.
- **Plandan sapmalar:**
  - Bölge başına ayrıntı sınırı gerekmedi (gym 107).
  - Doğma noktası 96'dan 98 çağrıya çıktı, çünkü dolap meydandan görünüyor. Sınırın altında olduğu için bırakıldı.
- **Notlar** (görsel kalite aşamasına ya da 12G'ye):
  - "Lunapark" bölge etiketi, bölgenin içindeyken ampullü tabelanın üstüne biniyor; 1440 px'te varışta "Bahçe" etiketi de oraya düşüyor.
  - Gece ampulleri zayıf: dolap jantında az ampul var, tabela ampulleri küçük, gemide ışık yok, ışık zincirlerinin altında ışık havuzu yok.
  - Gemi sade, kırmızı bir gövde (direk, bayrak ya da baş figürü belirgin değil). Gişe çoğu açıdan dolabın arkasında kalıyor.
  - Atlı karıncada binici turun bir kısmında tentenin altında kalıyor.
  - 1440 px'te varışta dolabın tepesi ekrandan taşıyor. Lunaparkın güney yarısı 12G'nin hızlı treni gelene kadar boş görünüyor.
  - Hareketi azalt binerken değiştirilirse duyurulmuyor (alet doğru davranıyor).

---

## Doğrulama (her bölümün sonunda)

1. `npm run check`: lint, typecheck, test, build ve three parça denetimi. `format:check` de yeşil olmalı.
2. **Bütçe:**
   - komut: `measure-scene-budget.mjs --gpu --viewpoints --time day|evening|night --query quality=low|medium|high`;
   - lunapark görünümünde bir dolap turu Playwright MCP ile elle ölçülür (karakter tepedeyken);
   - sınır her yerde ≤ 120 çağrı ve ≤ 160 000 üçgen.
3. **E2E:**
   - `E2E_GPU=1`, 2 worker;
   - önce 3100 portu boşaltılır, yeni derleme kullanılır;
   - sıra: önce `lunapark`, `districts`, `park` ve `pier`; en sonda tam takım bir kez.
4. **Alt ajanlar:**
   - `three-specialist` ve `code-reviewer`;
   - `a11y-perf-auditor`: "İn" ve "Hemen in" odağı, hareketi azalt, bellek turu;
   - `ui-design-qa`: 1440, 768 ve 390 genişlikte, gündüz ve gece.
   - Kritik bulgular düzeltilir, sonra commit atılır.

## Varsayımlar (onayda düzeltilebilir)

- Boş dolap ve karınca yavaşça döner, boş gondol durur. Lunapark böylece canlı görünür.
- Kabin ve at sayısı düşük katmanda da 12'dir. Bunun yerine süs azalır.
- Dolap kabini yalnızca ileri döner. "İn" basıldığında kabinin aşağı inmesi en çok yaklaşık 16 s sürer, "Hemen in" ile beklemeden inilir.
- Ses yok.
