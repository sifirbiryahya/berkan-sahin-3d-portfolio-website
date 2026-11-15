# Aşama 12G: Lunapark II (hızlı tren, çarpışan oto, balon vurma)

## Bağlam

Aşama 12'nin son alt aşaması. 12F'de lunapark açıldı: dönme dolap, atlı karınca ve gondol var, üçüne de binilir. Ana plana göre ([docs/plans/stage-12-expanding-world.md](docs/plans/stage-12-expanding-world.md), 12G satırı) lunaparka üç şey daha gelecek:

- **Hızlı tren:** ray bir eğri (spline) boyunca uzanır. Vagon yol uzunluğuna göre ilerler, hızı enerji korunumuna yakındır. Kamera vagonu izler. Hareketi azalt açıkken binilemez, kısa bir not çıkar.
- **Çarpışan oto:** karakter kendi arabasını sürer; 12E'deki araç simülasyonu kullanılır. Pistte 4 yapay zekâ arabası vardır, çarpışınca esnekçe sekerler.
- **Balon vurma:** süre ve atış hakkı olan bir oyun. Klavyeyle de oynanır: HUD'da balon duvarını yansıtan bir düğme ızgarası vardır. Kazanınca tezgâhta peluş bir hediye belirir ve "Tebrikler!" bildirimi çıkar. Ses için yalnız bir kanca bırakılır.

12F'deki gibi önce önceki aşamanın sorunları ve bütçe ele alınır. İş dört bölüme ayrılır:

- **A:** sorunlar ve bütçe;
- **B:** hızlı tren;
- **C:** çarpışan oto;
- **D:** balon vurma.

Her bölümün kodunu bir Sonnet alt ajanı yazar. Ben her bölümün sonunda gözden geçirir, ölçer ve commit'lerim.

- Dal: `stage-12`.
- Dokunulmayacaklar: `.claude/settings.json` ve `docs/design/music/`.
- **Adım 0:** bu plan `docs/plans/stage-12g-lunapark-2.md` olarak repoya kopyalanır. Commit: `docs: plan for stage 12G`. Hafıza notu da güncellenir.
- **Bu oturumda yalnızca Adım 0 yapılır** (sahibin isteği: "planı yap, sonra devam etmeyeceğim"). Bölüm A, sonraki oturumda Sonnet alt ajanıyla başlar.

### Bütçe durumu (sade dille)

"Çizim çağrısı", ekran kartına verilen bir "şunu çiz" komutudur. Bir karede 120'yi aşarsa zayıf cihazlarda takılma başlar.

- Lunapark girişinden bakınca bugün **113/120** çağrı var. Yani yalnızca 7 çağrılık yer kaldı.
- Bu 113'ün yaklaşık 70'i meydandan geliyor (evler, çeşme, ağaç ev, çalılar, kediler, güvercinler). Bunlar lunaparktan 90 m ötede ve ekranda nokta kadar görünüyor.
- **Çözüm:** önce uzaktaki meydan eşyası gizlenir (bölüm A). Sonra yeni aletler, mevcut ağların içine katılarak kurulur. Böylece hepsi birlikte en çok yaklaşık 5 yeni çağrı getirir.

### Model kaynağı (sizin "hazır CC0 model" kuralınız)

Ücretsiz, hesapsız ve CC0 lisanslı modelleri aradım: Kenney, Quaternius, KayKit, Poly Pizza ve OpenGameArt.

- **Hızlı tren: Kenney Coaster Kit kullanılır, ama yalnızca vagonlar.**
  - Lisans CC0, resmi sayfada doğrulandı. Sürüm 1.0, 2024.
  - İndirme hesapsız ve ödemesiz: OpenGameArt'ta doğrudan bağlantı var (`kenney_coaster-kit.zip`, 6,7 MB).
  - İçinde ayrı vagon modelleri var (ön vagon, orta vagon).
  - Kitin rayları ızgara parçalarıdır. Serbest bir eğriye uymadıkları için **ray prosedürel** çizilir.
  - Kenney modelleri renkleri küçük bir renk paleti dokusundan (`colormap.png`) alır. Bu renkler, dönüştürme sırasında köşe rengine çevrilir. Sonuçta model sahnenin geri kalanıyla aynı malzemeyi kullanır; doku yüklenmez.
- **Çarpışan oto: CC0 model yok.** Bulunanlar sıradan araba ya da ücretli. Prosedürel çizilir: yuvarlak gövde, kalın lastik tampon, koltuk, anten.
- **Balon, ok ve peluş ayıcık: CC0 model yok.** Bulunanların hepsi CC-BY, yani atıf istiyor. Prosedürel çizilir; balon ve ok zaten basit şekiller.
- **Doğrulanamayanlar:** zip'in içindeki dosya adları, üçgen sayıları ve vagonun parçalı olup olmadığı. Bunlar B0 adımında indirilip bakılınca netleşir. Vagon uygun çıkmazsa (örneğin 2 000 üçgenden ağır ya da tuhaf ölçekli) prosedürel vagona dönülür ve raporlanır.

---

## Bölüm A: Sorunlar ve bütçe

### A1. Bütçe: uzaktaki meydan gizlenir

Hedef: lunapark görünümü 113 çağrıdan **≤ 100**'e insin; diğer bakış noktaları kötüleşmesin.

1. **Meydanın büyük eşyası uzaktan gizlenir.**
   - Yeni bir uzaklık katmanı eklenir: `SQUARE_DETAIL.far` (başlangıç 85 m, histerezis 10 m, ekran ölçeğiyle büyür; `squareDetailLimits` deseni).
   - Kapsadıkları: çeşme (3 çağrı), ağaç ev (6), çalılar ve gül çalıları (3), çitler (1). Yeni bayrak `SQUARE_FAR_FLAG`, mevcut `flagSquareDetail` ([buildWorld.ts](src/three/builders/buildWorld.ts)) gibi uygulanır.
   - Evler, ağaçlar, dağlar ve deniz her zaman görünür. Böylece ufuk çizgisi değişmez.
   - Gölge güvencesi: mevcut test (`beyondM − hysteresis > CAMERA.distance.max + pay`) yeni katman için de yazılır.
2. **Meydanın kedileri, köpekleri ve güvercinleri** aynı kuralla 60 m'nin ötesinde gizlenir ([Animals.tsx](src/three/life/Animals.tsx), [Birds.tsx](src/three/life/Birds.tsx) ya da gerçek yerleri). Gizliyken beyinleri de adımlanmaz. Yaklaşık −7 çağrı.
3. **Bölge kabuğunun `planks` ağı `timber`'a katılır** ([createDistrictShell.ts](src/three/builders/districts/createDistrictShell.ts)). Tahtalar köşe rengiyle (`toFlatColor`) ya da timber malzemesiyle çizilir. Görünen her bölgede −1 çağrı. Testlerde `SHELL_CALLS` ve ağ listeleri güncellenir (lunapark, park, gym, iskele, districts).
4. **Lunaparkın `timber` ağı `flat`'e katılır** (`toFlatColor`, yelkenli deseni). −1 çağrı.

Ölçüm her adımdan sonra yapılır. Hedefe ilk iki adımda ulaşılırsa 3 ve 4 yine yapılır, çünkü B–D'nin payını büyütürler.

### A2. Bölge etiketi tabelanın üstüne biniyor

**Sorun:** lunaparkın içindeyken "Lunapark" etiketi ampullü tabelanın üstünde duruyor. 1440 px'te "Bahçe" etiketi de oraya düşüyor.

**Çözüm** ([LabelProjector.tsx](src/three/labels/LabelProjector.tsx), `districtLabelShown`):

- Karakter bir bölgenin içindeyse o bölgenin etiketi gizlenir. Etiket, oraya gitmek için bir işarettir; içerideyken gerek yoktur.
- Karakter bir bölgenin içindeyken diğer bölgelerin etiketleri yalnızca `labels.insideRangeM` (başlangıç 70 m, ekran ölçeğiyle) içinde gösterilir. Meydanda kural değişmez.
- Birim testi ve 1440 px ekran görüntüsü.

### A3. Gece ampulleri zayıf

Görsel kalite aşaması beklenmeden, ek çağrı getirmeyen kısım yapılır:

- Tabela ampulleri büyür (`decor.ts`).
- Dolap jantındaki ampuller sıklaşır, iki ampul arası bir segmentten yarım segmente iner.
- Gemi gövdesinin küpeştesine bir sıra ampul eklenir. Bunlar `lunapark:wheel-bulbs` ağına katılamaz, çünkü gemi ayrı döner. Bu yüzden **gemi ampulleri gemi ağının içine köşe rengiyle çizilir.** Gece parlamazlar ama renkli görünürler. Gerçek parlama, görsel kalite aşamasına kalır.
- **Işık havuzları** (ampullerin altında yere düşen ışık) bilerek görsel kalite aşamasına kalır: her biri yeni bir çağrı ister.

### A4. Gemi sade, gişe dolabın arkasında

- **Gemi:** bir direk, iki renkli bayrak ve belirgin bir baş figürü eklenir. Hepsi gemi ağının içindedir; yalnızca üçgen eklenir, çağrı eklenmez.
- **Gişe:** kapının içinde doğu tarafa taşınır (yaklaşık x −32, z 55). Böylece varıştan görünür. Batıdaki yerine yol kenarına bir bank konur.

### A5. Atlı karıncada binici tentenin altında kalıyor

- Karınca için kamera ayarına yükseklik açısı eklenir: `CAMERA.ride.byRide.carousel.elevationDeg`. Kamera biraz alçalır ve tentenin altını görür.
- Değer 1440 ve 390 px ekran görüntüleriyle seçilir. Hedef: binici turun her yerinde görünür.
- Bu işe yaramazsa ikinci yol: binici tentenin arkasındayken (kameradan en uzak çeyrekte) tentenin kamera tarafındaki fistolar gizlenir. Bunun için tentenin fistoları ayrı bir örnek grubu olur.

### A6. 1440 px'te varışta dolabın tepesi kesiliyor

- Lunaparkın varış noktası yaklaşık 4 m güneye alınır (z 96 → 100). Yol, banklar ve ışık direkleri buna göre kayar.
- Doğrulama: 1440 × 900'de varıştan dolabın tepesi görünür.

### A7. Binerken açılan "Hareketi azalt" duyurulmuyor

- Binerken ayar değişirse durum çubuğu bunu söyler: "Hareketi azalt açıldı: alet durdu." Kapanırsa: "Hareketi azalt kapandı: alet yeniden çalışıyor."
- Bu, `activityStatus.ts` içinde aktivitenin `still` alanından türetilir. Yeni duyuru kimliği hareketin değişmesinden gelir.
- `squareLife.test.ts` ve `ActivityStatus.test.tsx` ile sabitlenir.

### A8. Telefonda karakter işareti denetimi

- 12F'deki "işaret koltuk yüksekliğinde" düzeltmesi gerçek 390 × 844'te denenmedi. `mobile-chrome` projesi geniş çiziyordu.
- Playwright MCP ile 390 × 844 viewport'ta dolaba binilir ve tepedeyken ekran görüntüsü alınır.
- Sorun çıkarsa düzeltilir. Ayrıca `mobile-chrome` projesinin viewport'u neden geniş, bu da incelenir ve rapor edilir.

### A9. Güney zemini uzatılır

- **Sorun:** uzak arazi z 130'da bitiyor (`GROUND.far.maxZ`). Hızlı tren güney şeride yakın olduğu için kamera z 140–150'ye kadar iner. Orada ekranın altında boşluk görünür.
- **Çözüm:** `GROUND.far.maxZ` ve `BEACH.endZ` 175'e çıkar. Tek bir dörtgen olduğu için çağrı değişmez.
- Ekran görüntüsüyle doğrulanır.

### A sonu

- `npm run check` ve `format:check`.
- Bütçe ölçümü (gündüz ve gece, üç katman).
- E2E: `lunapark`, `districts`, `park` ve `pier` (GPU, 2 worker).
- Ekran görüntüleri 1440 ve 390 px'te alınır.
- Commit'ler:
  - `perf: hide the square's large props and animals from the far districts`
  - `perf: one timber mesh per district shell`
  - `fix: hide the label of the district the character stands in`
  - `feat: brighter fun-fair signs, ship mast and flags`
  - `fix: carousel rider stays in view`
  - `fix: announce a motion setting change while riding`
  - `fix: extend the far land south`

---

## Bölüm B: Hızlı tren

### B0. Vagon modeli (Kenney Coaster Kit)

- Zip, OpenGameArt'tan scratchpad'de boş ve ayrı bir klasöre indirilir. İçine bakılır; ön ve orta vagon seçilir.
- **Kaynak dosyalar:** yalnızca seçilen GLB'ler ve palet dokusu `assets/models/kenney-coaster-kit/` altına kopyalanır. Bu klasör sunulmaz, yalnızca kaynaktır.
- **Dönüştürme betiği:** `scripts/convert-model.mjs`.
  - Node ile yazılır, Windows ve macOS'ta çalışır (CLAUDE.md #12).
  - GLB'yi elle ayrıştırır: JSON ve ikili parça.
  - Palet dokusunun rengini her köşenin UV'sinden okur. PNG'yi Node'un `zlib`'iyle açar.
  - Çıktı: konum, normal ve renk dizileri. Bunlar küçük bir veri dosyasıdır (`src/three/builders/lunapark/models/coasterCart.json`), yalnızca lunaparkın tembel yüklenen parçasına girer.
  - **Yeni bağımlılık yok.** GLTFLoader ve çalışma anında GLB yükleme de yok. Böylece CSP değişmez ve Draco/CDN sorunu çıkmaz.
- **Lisans:** `public/models/LICENSES.md` tablosuna yazılır: dosya, kaynak bağlantısı, Kenney, CC0 1.0, "köşe rengine dönüştürüldü", tarih (CLAUDE.md #14).
- **Ölçek ve yön:** vagon, karakterin oturacağı ölçeğe getirilir. Koltuk kayması config'te tutulur. Bir birim testi vagonun üçgen sayısını ve boyutunu sabitler.

### B1. Yerleşim

- **Yer:** lunaparkın batı-güney köşesi, yaklaşık x −71…−50, z 74…122. Bu kutu varış noktasının solundadır; varıştaki kameranın önünü kapatmaz.
  - Güney şeride (z 100…124) doğru yerleştirilseydi varıştaki kamera rayın içinde ya da arkasında kalırdı.
- **İstasyon:** kutunun doğu kenarında, varışın batısında (yaklaşık x −50, z 100). Çatılı bir peron, giriş merdiveni ve ampullü "HIZLI TREN" tabelası (5 × 7 nokta fontu).
- **Ray** (kapalı döngü, yaklaşık 250 m):
  - istasyon düzlüğü;
  - zincirli tırmanış, en üst nokta 18 m;
  - ilk düşüş;
  - iki eğimli viraj;
  - bir deve hörgücü;
  - fren bölümü, sonra istasyon.
- **Kurallar** (birim testiyle sabitlenir):
  - ray kendini 4 m'den az bir yükseklik farkıyla kesmez;
  - en küçük viraj yarıçapı 6 m;
  - eğim en çok 50°;
  - ray lunaparkın içindedir ve dolabın, karıncanın ve yolların üstüne taşmaz.
- **Yürüyüş:** ray alanı bir engeldir. Yalnızca istasyonun girişi açıktır. Destek direkleri ayrıca engel olmaz.
- Kesin değerler ekran görüntüleriyle ayarlanır.

### B2. Ray: `src/three/rides/coasterTrack.ts` (saf, test edilir)

- **Veri:** `config/lunapark/coaster.ts` içinde kontrol noktaları `{ x, y, z, bankDeg? }` ve bölüm etiketleri (`station`, `lift`, `free`, `brake`).
- **Eğri:** kapalı, merkezcil (centripetal) Catmull-Rom. Bu, sivri dönüş yapmaz.
- **Yay uzunluğu tablosu:** eğri `sampleM` (0,5 m) adımla örneklenir. `pointAt(s)`, `frameAt(s)` (teğet, normal ve yatış açısı) tabloda ikili aramayla bulunur. Kare içinde bellek ayrılmaz.
- **Çerçeve:** paralel taşıma (parallel transport), üstüne config'teki yatış açısı. Döngü kapanırken kalan dönüklük yay boyunca dağıtılır.

### B3. Tren hareketi: `coasterMotion.ts` (saf, test edilir)

- **Durum:** `{ s, speed, mode, dwellS }`.
- **Bölümlere göre hız:**
  - `lift`: zincir sabit hızla çeker (2,5 m/s).
  - `free`: `dv/dt = −g · (dy/ds) − yuvarlanma − hava direnci · v²`. Enerji korunumuna yakındır.
  - `brake`: istasyon hızına (2 m/s) iner.
  - `station`: `stopAt` ile peron işaretinde tam durur. Kural: `v = min(seyir, √(2·a·kalan))` (12F'deki dolap kuralı).
- **Güvence:** hız hiçbir yerde `minSpeedMps`'in (1,5) altına düşmez. Testler bunun hiç devreye girmediğini de ölçer; yani tasarım takılmadan döner.
- **Kipler:**
  - `idle`: boşken tren istasyonda bekler;
  - `run`: binilince tur atar, istasyondan durmadan geçer;
  - `stopRider`: bir sonraki geçişte istasyonda durur.
- **Testler:**
  - bir tur takılmadan biter;
  - en yüksek hız 20 m/s'nin altında;
  - tur süresi 35–60 s;
  - istasyonda tam durur ve geri gitmez;
  - NaN yok.

### B4. Ağlar ve bütçe

- **Ray, destekler, istasyon:** sabit. `lunapark:flat` ağına katılır, yani yeni çağrı getirmez. Raylar 4 yüzlü kesitlerdir, düzlükte seyrek, virajda sık örneklenir.
- **Tabela ampulleri:** `lunapark:bulbs` ağına katılır.
- **Vagonlar:** 3 vagon (Kenney ön vagonu + iki orta vagon), tek `InstancedMesh` (`lunapark:coaster-cars`). Ön ve orta vagon farklı modelse ikisi tek bir geometride birleştirilir ve örnek başına hangisinin görüneceği seçilir; ya da ön vagon da orta vagon modelini kullanır. Yeni çağrı: **+1**.
- **Üçgen:** ray yaklaşık 12–15 bin. Lunaparkın bölge üçgen sınırı 30 binden **45 bine** çıkar (yalnız lunapark için). Gerekçe: görünüm sınırı 160 bin; lunapark görünümü bugün 126 bin.
- Düşük katmanda çapraz destekler kurulmaz.

### B5. Binme

- `RIDE_IDS`'e `"coaster"` eklenir. `RideSpec.kind`'a `"track"` eklenir.
- `rideRuntime` ve `rideSeatMatrix`'e tren dalı eklenir. Koltuk matrisi = `frameAt(s − vagonun ofseti)` × koltuk kayması.
- `riding` aktivitesi aynen kullanılır: `waiting → boarding → running → stopping`.
- **"İn":**
  - tren istasyona kadar gider ve durur. Duyuru: "Tren istasyona dönüyor. Hemen inmek için yeniden basın."
  - "Hemen in": karakter hemen perona konur, boş tren istasyona dönüp durur.
  - `stopTimeoutS` trene göre uzatılır, çünkü bir tur 60 s'yi bulabilir.
- **Hareketi azalt açıkken binilemez.**
  - Karakter perona yürür ve ayakta kalır.
  - Duyuru: "Hareketi azalt açık: hızlı trene binilemez."
  - Binerken ayar açılırsa tren bir anda istasyona konur ve karakter iner (A7 duyurusuyla).
  - "Aletler" listesinde öğe görünür kalır, ipucunda bu not yazar.
- **Duruş:** `sitHold` (eller önündeki barda).
- **Kamera:** `CAMERA.ride.byRide.coaster`:
  - `followShare: 1`, yani kamera vagonu tam izler;
  - `liftShare` yaklaşık 0,6;
  - ek uzaklık yaklaşık 8 m.
  - Açı sabit kalır (kuzeye bakar). Hızlı izlemede titreme olursa takip yumuşatması trene özel artırılır.
- **"Aletler":** "Hızlı tren", simgesi `RollerCoaster`. Tıklama hacmi peron ve istasyondur.
- **Probe:** `life.ride` alanlarına `trackS` ve `speedMps` eklenir.

### B sonu

- Commit'ler:
  - `build: convert the Kenney coaster cart to vertex colours`
  - `feat: rideable roller coaster (stage 12G)`
  - `test(e2e): ride the roller coaster`

---

## Bölüm C: Çarpışan oto

### C1. Yerleşim ve ağlar

- **Pist:** lunaparkın doğusunda, yaklaşık x −29…−11, z 78…98. Kauçuk tamponlu, alçak bir çit; dört köşede ampullü direkler; pistin üstünde ışık zinciri. Çatı yoktur, çünkü yukarıdan bakan kamera arabaları görmeli.
- **Giriş:** pistin batı kenarında, varışa bakan bir kapı. Arabaların park sırası kapının yanındadır.
- **Ağlar:**
  - zemin, çit ve direkler `lunapark:flat`'e, ampuller `lunapark:bulbs`'a katılır;
  - 5 araba, tek `InstancedMesh` (`lunapark:bumper-cars`), renkler örnek başına. Her arabanın arkasında bayraklı bir anten var. Yeni çağrı: **+1**.

### C2. Simülasyon (saf, test edilir)

- `VehicleParams` tipi `config/pier/boat.ts`'ten paylaşılan `config/vehicles.ts`'e taşınır.
- `config/lunapark/bumper.ts` içinde `BUMPER_SIM`:
  - en yüksek hız 4,5 m/s;
  - ivme 3 m/s²;
  - dönüş 2,6 rad/s;
  - yarıçap 1 m;
  - duvardan sekme 0,6, arabadan sekme 0,85.
- **Yeni `src/three/vehicles/bumperArena.ts`:**
  - Pist alanı `VehicleWorld.area` olur; duvarlar `collideVehicle` ile çözülür.
  - **Araba araba çarpışması** yeni eklenir. Eşit kütleli iki daire, dik bileşende momentum değişimi, katsayı 0,85.
  - Sonra burun, `collide.ts`'teki gibi sekmeye doğru en çok `maxBumpTurnRad` kadar döner.
  - Çarpışmada küçük bir dönüş darbesi (`spinRadS`) verilir; yalnızca görseldir.
  - Kare içinde bellek ayrılmaz.
- **Yapay zekâ** (`bumperBrain.ts`):
  - Tohumlu bir rastgele sayı üretici (testte belirlenebilir) pistte hedef noktalar seçer.
  - Arabalar zaman zaman oyuncunun arabasını hedefler. Bu olasılık config'tedir.
  - Hedefe varınca ya da 1,5 s takılı kalınca yeni hedef seçer.
  - `autopilotInput` ile sürer, oyuncudan biraz yavaştır.
- **Testler:**
  - arabalar pistten çıkmaz;
  - çarpışmada toplam momentum korunur;
  - iki araba iç içe kalmaz;
  - yapay zekâ takılmaz (60 s'lik koşuda her araba hareket eder);
  - NaN yok.

### C3. Sürüş

- `driving` aktivitesi `vehicleId: "boat" | "bumper"` ile genelleşir.
- Teknenin sabit kodlu dalları (`squareLife`, `leaveApparatus`, `SquareKeyboardInput`, `PointerInput`, `CameraRig`, `activityStatus`, probe) bir **araç tablosu** üzerinden okur: biniş noktası, dünya, kamera ayarı ve metinler.
  - Kod değiştiren bir ajan için tuzak: teknenin bütün testleri (`pier.spec.ts` dahil) aynen geçmeli.
- **Akış:**
  1. Karakter pist kapısına yürür ve kapıdaki arabaya oturur.
  2. Yapay zekâ arabaları kalkar.
  3. Sürüş: tuşlar ekrana göredir (tekne gibi). Pist zeminine tıklamak ya da dokunmak otomatik pilotla oraya sürer.
  4. **"İn":** araba otomatik pilotla park yerine döner (en çok 8 s), karakter kapıda iner. Hareketi azalt açıkken ya da süre dolunca araba bir anda yerine konur.
  5. Pistin dışına tıklamak sürüşü bitirir: araba yerine konur, karakter tıklanan yere yürür.
  6. Kimse sürmezken yapay zekâ arabaları park sırasına döner ve durur.
- **Hareketi azalt:** oyuncu yine sürer (kendi yaptığı hareket). Yapay zekâ arabaları park yerinde durur, ama engel olarak kalır. Dönüş darbesi yoktur.
- **Bölge:** sürerken bölge `lunapark` olarak kalır. "Aletler" görünür, odak "İn"dedir. Teknenin "bölge yayınlanmaz" kuralı yalnızca tekne için geçerlidir.
- **Kamera:** `CAMERA.vehicle.byVehicle.bumper`, ek uzaklık yaklaşık 2 m (pist küçük). Dar ekrandaki yakın kamera burada da çalışır.
- **Metinler:**
  - "Çarpışan otoya binildi. Yön tuşlarıyla ya da piste tıklayarak sürülür."
  - "Araba park yerine dönüyor."
  - "Çarpışan otodan inildi."
- **"Aletler":** "Çarpışan oto", simgesi `CarFront`.
- **Probe:** `life.vehicle.id`; `life.bumper: { cars: [{ x, z, speed }], bumps }`.

### C sonu

- Commit'ler:
  - `refactor: vehicle table for the driving activity`
  - `feat: bumper cars with AI drivers (stage 12G)`
  - `test(e2e): drive the bumper cars`

---

## Bölüm D: Balon vurma

### D1. Yerleşim ve ağlar

- **Yer:** karıncanın doğusu ile pistin arasında, yaklaşık x −30, z 102 civarında, yüzü güneye. Oyuncu tezgâhın önünde kuzeye bakar, kamera da arkasından duvarı görür. Kesin yer ekran görüntüsüyle seçilir.
- **Tezgâh:** çizgili tente, tezgâh, arka duvar, hediye rafı ve ampullü "BALON" tabelası. Hepsi `lunapark:flat` ve `lunapark:bulbs`'a katılır.
- **Ağlar:**
  - **Balonlar:** 3 sıra × 6 = 18 balon, tek `InstancedMesh` (`lunapark:balloons`). Patlayan balonun ölçeği 0 olur. **+1 çağrı.**
  - **Ok:** uçarken görünen tek bir küçük ağ (`lunapark:dart`). Yalnızca atış sırasında görünür; çağrı sadece o 0,3 saniyede.
  - **Peluş:** küre ve silindirlerden prosedürel bir ayıcık, `InstancedMesh` (`lunapark:prizes`). En çok 3 tane rafa dizilir. Kazanılmadıkça görünmez.

### D2. Oyun kuralları: `src/lib/balloonGame.ts` (saf, test edilir)

- Dosya `src/lib`'de durur, çünkü hem sahne hem HUD kullanır (modül sınırı).
- **Durum:** `phase: "ready" | "playing" | "won" | "lost"`, `popped` (18 bitlik maske), `dartsLeft`, `endsAtMs`, `wins`.
- **Kurallar** (`config/lunapark/balloonGame.ts`):
  - 8 ok, 45 s;
  - 6 balon patlatan kazanır.
- **Geçişler:** `start(now)`, `shoot(index | "miss", now)`, `tick(now)` (süre dolunca `lost`), `reset()`.
  - Patlamış balona atış sayılmaz.
  - Oklar biterse ve 6 balon yoksa `lost`.
- **Testler:** her geçiş; süre bitimi; kazanınca `wins` artar; geçersiz atış durumu bozmaz.

### D3. Köprü ve oynama

- **Store:** `src/store/balloonGame.ts` (zustand). Yalnızca bir şey değişince yazılır; kare başı veri tutulmaz. `activity.ts` deseni, nonce'lu istekler.
- **Hedef ve aktivite:**
  - yeni hedef `{ kind: "game", gameId: "balloon" }`;
  - yeni aktivite `playing { gameId, version, … }`.
  - Karakter tezgâhın önüne yürür, duvara döner ve ayakta durur. Atışta kısa bir atış duruşu yapar (yeni `throw` kol pozu, `pose.ts`).
- **Atış:**
  - **Fareyle ya da dokunarak:** 3D balona tıklanır. Duvara tıklayıp balonu ıskalamak bir ok harcar.
  - **Klavyeyle:** HUD ızgarasındaki düğmeye basılır.
  - İkisi de store'a aynı isteği yazar.
- **Hareket:**
  - Ok, 0,3 s'lik bir yayla balona uçar, sonra balon patlar (küçülür).
  - Balonlar hafifçe sallanır.
  - Hareketi azalt açıkken ok uçmaz, balon bir anda kaybolur ve balonlar sallanmaz.
- **Kazanınca:**
  - rafta bir peluş belirir;
  - "Tebrikler! Peluş ayıcık kazandın." duyurulur;
  - ekranın üstünde görünür bir bildirim çıkar. Bu yeni bir `GameToast` bileşenidir; `aria-hidden` olur, çünkü duyuru zaten canlı bölgeden yapılır.
- **Kaybedince:** "Olmadı! Yeniden dene." ve "Yeniden oyna" düğmesi.
- **Ses kancası:** `src/lib/soundCues.ts`:
  - `type SoundCue = "balloonPop" | "balloonWin" | "balloonLose"`;
  - `playCue(cue)` bugün hiçbir şey yapmaz;
  - `setCuePlayer(fn)`, ileride ses eklemek için tek giriş noktasıdır.

### D4. HUD: `components/scene/BalloonGameHud.tsx`

- Oyun açıkken çubuğun üstünde bir cam panel görünür:
  - başlık "Balon vurma";
  - "Süre 0:32 · Ok 5 · Vurulan 3/6";
  - hazırken "Başla" düğmesi. Süre "Başla"ya basınca başlar; yürüyüp gelince kendiliğinden başlamaz.
- **Izgara:**
  - 3 × 6 düğme, `role="group"`, etiketi "Balonlar";
  - her düğmenin adı örneğin "Balon 4, 1. sıra, kırmızı";
  - patlamış balonun düğmesi `aria-disabled` olur;
  - ok tuşlarıyla gezilir (roving tabindex);
  - düğmeler en az 44 px'tir, 390 px genişliğe sığar.
- Oyun bitince odak "Yeniden oyna"ya geçer. Oyundan çıkınca ("Kalk" ya da Escape) odak "Aletler"e döner (`useFocusHandOff`).
- **"Aletler":** "Balon vurma", simgesi `Balloon`.
- **Metin alternatifi:** meydanın metin alternatifi hızlı treni, çarpışan otoyu ve balon oyununu anlatır.
- **Probe:** `life.game: { id, phase, popped, dartsLeft, timeLeftS, wins }`; `usableScreen` balon duvarını ve her balonu kapsar (`balloonScreen`).

### D sonu

- Commit'ler:
  - `feat: balloon dart game with a prize (stage 12G)`
  - `test(e2e): win the balloon game`
  - `docs: ADR addenda and progress of stage 12G`

---

## Bütçe hedefleri (orta katman, gece, 1440 × 900)

| Bakış noktası | Bugün | A'dan sonra     | D'den sonra |
| ------------- | ----- | --------------- | ----------- |
| Lunapark      | 113   | ≤ 100           | ≤ 106       |
| Gym           | 107   | ≤ 105           | ≤ 110       |
| Park          | 81    | ≤ 80            | ≤ 85        |
| Doğma noktası | 98    | değişmez        | ≤ 100       |
| Her yerde     |       | ≤ 160 bin üçgen |             |

- Hareketli ağlar gölge düşürmez. Sabit ray `flat` ağında olduğu için statik gölge haritasına girer.
- Lunapark bölgesi en çok 25 çağrı ve 45 bin üçgen (birim testi).

## Testler (özet)

- **Birim:**
  - `coasterTrack` ve `coasterMotion`;
  - `bumperArena` ve `bumperBrain`;
  - `balloonGame`;
  - `squareLife.test.ts`: tren (binme, istasyona dönme, "Hemen in", hareketi azalt), çarpışan oto (`driving` tablosu, park yerine dönme, pist dışı tıklama), balon (`playing`, kazanma);
  - `lunapark.test.ts`: yeni ağ adları ve sayısı, bütçe, A\* ile istasyona, pist kapısına ve tezgâha ulaşım, engeller;
  - A1: gizleme mesafeleri ve gölge güvencesi; A2: etiket kuralı.
  - `BalloonGameHud.test.tsx`: ızgara, ok tuşları, odak, aria.
- **E2E:**
  - `e2e/coaster.spec.ts`: bin, `trackS` artar, "İn" → istasyonda iner; hareketi azalt notu.
  - `e2e/bumper.spec.ts`: bin, tuşla sür, piste tıklayarak sür, "İn".
  - `e2e/balloon.spec.ts`: klavyeyle 6 balon → "Tebrikler!" ve peluş; fareyle bir balon; kaybetme.
  - Telefonda dokunma ve axe denetimi.

## Doğrulama (her bölümün sonunda)

1. `npm run check` (lint, typecheck, test, build) ve `format:check`.
2. **Bütçe:** `measure-scene-budget.mjs --gpu --viewpoints --time day|night --query quality=low|medium|high`. Trende binince tepede ve istasyonda, ayrıca çarpışan otoda elle ölçülür (Playwright MCP).
3. **E2E:**
   - `E2E_GPU=1`, 2 worker;
   - önce 3100 portu boşaltılır, yeni derleme kullanılır;
   - önce ilgili spec'ler, en sonda (D'den sonra) tam takım bir kez.
4. **Alt ajanlar:** `three-specialist`, `code-reviewer`, `a11y-perf-auditor` (oyun ızgarası, odak, süre, hareketi azalt, bellek turu) ve `ui-design-qa` (1440, 768 ve 390 px; gündüz ve gece). Kritik bulgular düzeltilir, sonra commit atılır.
5. **Belgeler:**
   - ADR-0019'a "Ek: Aşama 12G" (bütçe kazançları, yerleşim, ağlar, ölçüm tablosu);
   - ADR-0020'ye "Ek: hızlı tren, çarpışan oto ve balon oyunu";
   - plan dosyasına bölüm sonuçları; ana planın "İlerleme" bölümü; hafıza notu.

## Varsayımlar (onayda düzeltilebilir)

- **Tren boşken istasyonda bekler**, boş tur atmaz. Böylece binmek için beklenmez.
- **Trende tek binici var:** karakter. Diğer koltuklar boştur.
- **Balon oyununda süre 45 s.** WCAG 2.2.1'e göre süre oyunun zorunlu parçası sayılır. Süre "Başla"ya basınca başlar. İsterseniz süre kaldırılır, yalnızca ok hakkı kalır.
- **Balon atışı hep isabet eder.** Fareyle tıklanan balon ya da klavyeyle seçilen düğme patlar. Oyunun zorluğu, ok hakkının sınırlı olmasından ve fareyle sallanan balonu tutturmaktan gelir.
- **Hediye:** peluş ayıcık. Sayfa yenilenene kadar rafta kalır, en çok 3 tane.
- **Çarpışan otoda geri vites yok.** "Aşağı" arabayı kameraya çevirir, tekne gibi.
- **Ses yok.** Yalnızca kanca var.
- **Kalanlar** (bilerek):
  - Gece ışık havuzları ve gerçek parlayan gemi ampulleri görsel kalite aşamasına kalır.
  - 1440 px'te en uzak zoom'da doğma noktası 109 çağrı / 168 bin üçgen: Aşama 13'e. A1 bunu da düşürebilir, yeniden ölçülür.
