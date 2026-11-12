# ADR-0013: Gezilebilir ev içi

- **Durum:** Kabul edildi (Aşama 10); kamera, girdi, perde, panel ve perdede iletişim kararları ADR-0014 ile değiştirildi (birinci şahıs oda, duvara yansıyan tam CV); "diğer üç ev 2D kalır" kapsamı ADR-0015 ile kalktı (her evin odası var)

> Aşama 10 kararları: bir evin iç sayfasının, aynı tuvalde gezilebilir bir 3D oda olarak da gösterilmesi. İlk oda CV evindedir; diğer üç ev bu aşamada 2D sayfa olarak kalır ve veriyle eklenebilir.

## Bağlam

Aşama 9'a kadar bir eve girmek, kapı geçişinin ardından 2D bir iç sayfa açmak demekti: arka planda kodla üretilmiş statik bir oda görseli (`.webp`), tuval gizli ve duraklatılmış (ADR-0002, ADR-0010). İstenen: karakterin evin içinde de doğup gezebilmesi, şimdilik tek odalı ama çok odaya genişleyebilen bir yapı, odanın ne için olduğunu anlatan bir duvar perdesi (projeksiyon) ve gerçek CV içeriği.

Kısıtlar: ikinci bir `<Canvas>` açılamaz (her tuval bir WebGL bağlamı sızdırır, ADR-0012); erişilebilirlik 3D'ye bağlı olamaz; iç sayfa kendi başına three indirmemelidir (ADR-0002); meydanın davranışı değişmemelidir.

## Karar 1: Aynı tuval, iki sahne; meydan sökülmez

- `SceneRoot` artık `active` yerine `view: "square" | "room" | "hidden"` alır (`config/scene.ts` `SceneView`). Kararı saf `sceneView({pathname, simple, roomView, roomHouse})` verir (`components/scene/sceneView.ts`): `/` → meydan; odası açık olan evin sayfası → oda; diğer her yer ve basit mod → gizli.
- **Meydan bir oda için sökülmez, gizlenir.** `Experience` meydanın görünen her şeyini tek bir `<group visible={…}>` altında tutar; ışıkları da bu grubun içindedir, yani gizliyken odayı aydınlatmazlar. Meydanın karakteri, dünyası, kapı durumları ve `NavigationBridge` yerinde kalır. Gerekçe: `NavigationBridge` çıkışın `waiting` kenarını store aboneliğiyle yakalar ve karakteri kapı eşiğine yerleştirir; bileşen o sırada bağlı değilse kenar kaçar. Ayrıca dünya yeniden kurulmaz (aşamalı kurulum saniyeler sürer).
- Gizliyken devre dışı kalanlar: `CameraRig` (`enabled`: kamerayı oynatmaz, tekerleği dinlemez; iki rig aynı kamerayı yazamaz), meydan karakterinin test sondasına yazması (`Character` `current`), "meydan yeniden çiziliyor" kare sayacı (`NavigationBridge` `squareShown`: oda kareleri sayılmaz, aksi halde çıkış perdesi bayat bir karenin üstünde kalkardı). `PointerInput` olduğu gibi kalır: makine `inside` iken `decideCommand` zaten hiçbir komut üretmez.
- `Atmosphere` tek bileşendir ve `mode` alır: aynı sahne özelliğine (`background`, `fog`) bağlanan iki bileşen birbirini geri alırdı. Odada sis yoktur, arka plan evin karanlığıdır.
- Post-processing yalnız meydanda çalışır (`view === "square"`); oda görünümünde kompozitörün hedefleri serbesttir.

## Karar 2: URL aynı kalır; iki görünüm

- Oda `/cv` adresindedir; yeni rota yoktur. Aynı sayfa iki biçimde gösterilir: **sayfa** (her zamanki 2D içerik) ve **oda**. Hangisinin gösterildiğini yeni saf makine `store/room.ts` (`transitionRoom`) tutar: `view`, `houseId`, `ready`, `walking`, `zone`, `panelOpen`, `leaving`, `request`. Gezinme makinesi (ADR-0003) **değişmedi**: `inside` hâlâ "bir iç sayfadayım" demektir.
- Odaya iki yoldan girilir:
  1. **Kapıdan.** `NavigationSync`, kapı geçişiyle gelen bir sayfada, evin odası varsa ve sahne çalışıyorsa (`canShowRoom`) `ROOM_OPENED` gönderir ve sayfanın "ilk boyama" bildirimini (rAF) atlar; onun yerine oda birkaç kare çizilince `RoomReadySignal` hem `ROOM_READY` hem `PAGE_PAINTED` gönderir. Perde, oda gerçekten ekrandayken kalkar.
  2. **"Odayı gez" düğmesiyle** (`WalkRoomButton`): sayfa görünümündeyken, sahne çalışabiliyorsa (`canOfferRoom`: basit mod değil, WebGL2 var, sahne çökmemiş) gösterilir.
- Yenileme, doğrudan ziyaret ve tarayıcı geçmişiyle gelinen sayfa **sayfa görünümüdür**. Oda başka bir evin sayfasında gösterilmez; `NavigationSync` yol değişince odayı kapatır.
- **Yedek her zaman altındadır.** Sahne çökerse, bağlam geri gelmezse, basit mod açılırsa ya da oda `ROOM_TIMING.readyTimeoutMs` içinde çizilmezse `useRoomSync` odayı kapatır ve aynı sayfa görünür (gerekirse kapı perdesini de serbest bırakır). Yeni bir yedek ekran gerekmedi.

## Karar 3: "İç sayfalar three indirmez" kuralının yeni hali

ADR-0002'nin garantisi şöyle daraltıldı: **bir iç sayfa kendi başına three istemez.** Three yalnızca ziyaretçi `/`'te bulunduktan sonra ya da bir iç sayfada "Odayı gez"e bastıktan sonra istenir. Doğrudan açılan `/cv` three indirmez, tuval kurmaz; düğme sunucu HTML'inde yoktur (istemcide, hydration'dan sonra belirir ve sayfanın köşesinde yüzer, yerleşimi kaydırmaz).

- Düğmeye basılınca `SceneHost` meydandaki karar yolunun aynısını yürütür (kalite, doku önyüklemesi, `enterSquare`), yükleme ekranı gösterilir, sahne hazır olunca oda çizilir. Bu yolda **meydanın dünyası da kurulur** (kaynak sahibi tek `Experience`'tir); bedeli kabul edildi, "önce oda" yüklemesi ileride yapılabilir.
- `scripts/find-three-chunks.mjs` değişmedi (derlenen hiçbir sayfa three chunk'ına referans vermez); `e2e/room.spec.ts` doğrudan ziyarette tuval olmadığını ve düğmeden sonra odanın geldiğini doğrular.

## Karar 4: Oda verisi ve yapımı

- **Kayıt:** `config/interiorRooms.ts` `INTERIOR_ROOMS: Partial<Record<HouseId, WalkableRoom>>`. Bir evin odası yoksa sayfası yalnız 2D'dir; oda eklemek veri eklemektir. `WalkableRoom`: görünüm (`presetId`, mevcut `ROOM_PRESETS`'ten), giriş ve doğma noktaları, çıkış bölgesi, perde (`ProjectionScreen`), `removeItems`/`extraItems` ve `portals` (şimdilik boş: aynı evin başka odasına geçiş için ayrılmış tip).
- **Yapım:** Aşama 8'in oda üreticisi (`createRoom`) aynen kullanılır; `walkable: true` tavanı ve kirişleri kurmaz (kamera içeri yukarıdan bakar) ve pencere manzarasını duvarın hemen arkasına, pencere boyunda asar (uzaktaki manzara düzlemi duvarın üstünden taşardı). Çevrimdışı görsel (`npm run images:interiors`) preset'ten kurulduğu için değişmez: `removeItems`/`extraItems` yalnız `walkPreset` üzerinden çalışma zamanına uygulanır.
- **Önbellek:** `roomBuildCache` (dünya önbelleğinin küçük kardeşi): referans sayımlı, son bırakıştan bir tık sonra geometrileri serbest bırakır, hiç bağlanmayan kurulum TTL ile düşer, paylaşılan malzemelere dokunmaz. `RoomPrefetcher` karakter kapıya varınca odayı boşta kurar; perde kalktığında kurulacak bir şey kalmaz.
- **Işık:** preset'in gök ışığı ve pencere güneşi (orta ve yüksek katmanda bir kez çizilen statik gölgeyle) + en çok 2 gölgesiz lamba noktası ışığı (düşük katmanda hiç). Oda bütçesi `BUDGET.room` altında ayrı tutulur; meydan gizli olduğu için iki sahnenin ışıkları aynı anda yanmaz.
- **CV odasının eşyaları** CV'den gelir: perde ve projektör; yazılım becerileri için masada laptop; Tersan Shipyard stajı için gemi maketi ve dümen; tarih ilgisi için küre ve bayrak. Hepsi `createRoom` parçalarıdır (`parts/room/cvProps.ts`), malzemeye göre birleştiği için ek çizim çağrısı getirmez.

## Karar 5: Karakter, hareket, kamera, girdi

- **Aynı karakter**, oda ziyareti başına yeni bir `PlayerSim` ile. `Character` ölçek ve hareket ayarını parametre alır: odada model boyunda (`ROOM_CHARACTER.scale` 1; meydandaki 1,3 kat büyütme uzak kamera içindir, 3,1 m'lik odada gerekmez) ve daha yavaş (`maxSpeedMps` 2,6).
- **Hareket yalnız tıkla/dokun-yürü** (ADR-0008'in ızgarası ve A\*'ı): `WalkArea` artık disk ya da dikdörtgendir (`RectWalkArea`), oda ızgarası `roomGrid` ile kurulur (0,2 m hücre), engeller preset'te yerde duran eşyalardan türetilir (`isStanding`). Klavyeyle serbest yürüme eklenmedi (kullanıcı kararı); klavye yolu aşağıdaki araç çubuğudur.
- **Girdi** (`RoomPointerInput`): içeride sol tık da yürütür (girilecek ev yoktur, tıklanacak tek şey zemindir); perdeye tık oraya yürütür, önündeyken paneli açar. Seçim meydandaki gibi düz matematiktir (`roomPick`).
- **Kamera** (`RoomCameraRig`, `roomRigMath`): açık ön taraftan, yukarıdan bakan sabit açılı kamera; odanın sekiz köşesi ekrana sığana kadar geri çekilir (ikiye bölerek). Yakınlaştırma karaktere yaklaşır ve onu izler. Sayfanın menüsü (masaüstünde sol kenar, telefonda alt çubuk) tuvalin bir kısmını örter: sayfa boş alanı ölçüp store'a yazar (`insets`) ve kamera odayı o alana ortalar (three `setViewOffset`, negatif başlangıçlı); seçim aynı izdüşümü kullandığı için doğru kalır. Oda kapanınca kamera düz izdüşümüne döner.

## Karar 6: Perde ve panel

- **Perde** (`ProjectionScreen`): duvardaki kasa odanın geometrisidir; ışıklı resim onun önünde, ışıktan etkilenmeyen bir düzlemdir. Resim `CanvasTexture`'dır: `lib/screenSummary` (saf) içeriği özetler → `screenLayout` (saf) çizilecekleri verir → `screenPaint` çizer. Bir kez çizilir, sitenin fontları yüklenince bir kez daha; kare başına çizim yoktur. Boyut kalite katmanından gelir (512/768/1024 px). Hareketi azalt açıkken resim sabittir.
- **Perdede iletişim bilgisi yoktur.** Özet yalnız ad, unvan ve üç satırdır (eğitim, deneyim, yetenekler); testler e-posta ve telefonun özete de çizime de girmediğini denetler.
- **Panel:** perdenin önünde Enter, düğme ya da perdeye tık, **aynı sayfa içeriğini** odanın üstünde kalıcı (modal) diyalog olarak gösterir (`InteriorStage`): `role="dialog"`, `aria-modal`, sayfanın adıyla adlandırılır, odak içine girer ve içinde kalır, Escape ve "Paneli kapat" kapatır, odak açan düğmeye döner, sahne o sırada dinlenir (`paused`). İçerik kopyalanmaz: sunucuda üretilen aynı düğümlerdir.

## Karar 7: Erişilebilirlik

- Tuval süs olarak kalır (`aria-hidden`); odanın sunduğu her şey gerçek düğmedir (`RoomHud`): "Perdeye git" (varınca aynı düğme "CV'yi aç" olur, odak yerinde kalır), "Dışarı çık", "Sayfa görünümü". Enter, karakterin durduğu yerin sunduğunu yapar; odak Enter'ı kendisi kullanan bir denetimdeyse karışmaz.
- Olanlar kibar bir canlı bölgeden okunur (`roomAnnouncement`): odaya girildi, perdenin ya da kapının önünde, panel açıldı/kapandı, çıkılıyor. Yürümenin kendisi okunmaz.
- Oda görünümünde sayfanın `h1`'i gizlidir; oda kendi `h1`'ini verir, panel açılınca sayfanınki geri gelir (her an tek `h1`).
- Hareketi azalt: içeri yürüme yok (karakter yerleştirilir), kamera kaymaz, perde sabit; araç çubuğu yürüyüşleri yerleştirmedir.
- Basit mod ve WebGL2'siz tarayıcı odayı hiç görmez; sayfa görünümü eksiksiz içeriktir.

## Karar 8: İçerik ve gizlilik

- `src/content/cv.ts` gerçek CV'dir. CV'de olmayan bilgi yazılmaz: lisans dönemi boştur (tarih verilmedi), yeteneklerde yüzde yoktur (tasarım görselindeki çubuklardan bilinçli sapma; şema artık gruplanmış yetenekler tutar).
- E-posta ve telefon sahibinin kararıyla yayımlanır; **yalnız CV sayfasında** düz metin ve `mailto:`/`tel:` bağlantısı olarak. Perde dokusunda, meta/OG verisinde yoktur. Düz metin toplayıcılara açıktır; gizleme erişilebilirliği bozacağı için yapılmadı, risk kabul edildi. Depo herkese açıksa numara git geçmişinde kalır.

## Sonuçlar

- Gezinme makinesi, kapı geçişi ve çıkış akışı değişmeden kaldı; oda bunların üstüne oturan ikinci, küçük bir makinedir.
- Diğer üç eve oda eklemek: `INTERIOR_ROOMS`'a bir giriş, isterse perde özeti (`screenContent.ts`). Çok odalı ev: `portals` tipinin uygulanması (bu aşamada yok).
- Bedeller: oda görünümüne ilk geçişte yeni ışık düzeni için gölgelendirici derlemesi (perde altında kalır); doğrudan ziyarette "Odayı gez" tüm sahneyi yükler; telefonda dik ekranda oda genişliğe sığdığı için küçük görünür (yakınlaştırma karakteri izler).

## Açık kalanlar

- "Önce oda" yüklemesi (doğrudan ziyarette meydanı kurmadan odayı göstermek).
- Hakkımda, Paylaşımlar ve İletişim odaları; çok odalı ev (`portals`).
- Yan duvarda görünür bir kapı (şimdilik çıkış açık ön eşiktendir).
- Kalıcı "iç mekânı gez" tercihi (şimdilik görünüm oturumluktur).
