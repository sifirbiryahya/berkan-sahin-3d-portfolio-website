# Aşama 10: Gezilebilir ev içi — rapor

Kararlar ADR-0013'tedir. Bu belge ne yapıldığını, nasıl doğrulandığını, ölçümleri ve açık kalanları kaydeder.

## Ne yapıldı

| Parça | Özet                                                                                                                                                                                                                                             |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 10A   | `/cv` gerçek CV verisini gösterir: profil ve kariyer hedefi, eğitim, 2024 stajı ve yapılan işler, gruplanmış yetenekler (yüzdesiz), ilgi alanları, `mailto:`/`tel:` bağlantılı iletişim. Şema buna göre değişti.                                 |
| 10B   | CV evinin kapısından girince aynı tuvalde gezilebilir oda açılır. Meydan gizlenir ama sökülmez. Aynı karakter (model boyunda, daha yavaş), tıkla/dokun-yürü, oda kamerası, araç çubuğu (klavye yolu), duyurular, "Sayfa görünümü" yedeği.        |
| 10C   | Duvarda projeksiyon perdesi (ad, unvan, üç satırlık özet), projektör ve ışık hüzmesi; perdenin önünde kamera perdeyi okutur; Enter/tık aynı sayfa içeriğini modal panel olarak açar. CV eşyaları. Doğrudan ziyarette "Odayı gez" sahneyi yükler. |

Diğer üç ev (Hakkımda, Paylaşımlar, İletişim) 2D sayfa olarak kaldı; oda eklemek `config/interiorRooms.ts`'e veri eklemektir.

## Doğrulama

- `npm run lint`, `npm run typecheck`, `npm test` (151 dosya, 1926 test), `npm run build`, `npm run check:three-chunks` temiz.
- `e2e/room.spec.ts` (yeni, 10 test) masaüstü projesinde geçti: kapıdan odaya; zemine ve perdeye tık; yalnız klavyeyle perde → panel → geri → meydan; axe (oda ve panel açıkken) ihlalsiz; sayfa görünümü ↔ oda; tarayıcı geri tuşu; iki tur giriş-çıkışta geometri/doku sayısı artmıyor ve tek tuval; hareketi azalt; doğrudan `/cv` tuval kurmuyor, "Odayı gez" sonrası oda geliyor ve çıkış meydana varıyor; odasız ev sayfa olarak açılıyor.
- Mevcut e2e paketi (masaüstü, 291 test): 275 geçti, 8 atlandı, 8 başarısız. Başarısızlardan biri beklenen değişiklikti (`transition.spec`: CV'ye girince tuvalin durması; test odası olan evler için güncellendi ve geçiyor). Dördü tekrar çalıştırmada geçti. Kalan üçü (aşağıda) bu aşamayla ilgili değil.
- Elle (gerçek GPU, başsız Chromium): 1440×900, 768×1024 ve 390×844'te giriş, yürüme, perde, panel, çıkış; düşük/orta/yüksek katman; konsol temiz.

### Bu aşamadan bağımsız kararsız testler

Üç test bu makinede yazılım GL altında, **bu aşamanın 3D değişiklikleri olmadan da** (10A commit'i üzerinde, iki koşu) başarısız oluyor; hepsi hız eşiğine bağlı:

| Test                                                         | Belirti                                                                 |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `quality.spec.ts` "?quality=high&fx=off …"                   | Kare hızı çökünce katman `high` → `medium` iniyor (tasarlanan davranış) |
| `interaction.spec.ts` "pointing at a house lights it up …"   | 30 sn'lik test süresi doluyor                                           |
| `scene.spec.ts` "the heading stays readable above the scene" | Başlık 5 sn içinde görünmüyor (yükleme ekranı daha uzun sürüyor)        |

Temel koşuda birincide üçü, ikincide yalnız ortadaki başarısız oldu. Aşama 12'de (test/yayın) eşikler ya da CI donanımı ele alınmalı.

## Ölçümler (oda görünümü, 1440×900, gerçek GPU)

| Katman | Çizim çağrısı | Üçgen  | Işık                                    |
| ------ | ------------- | ------ | --------------------------------------- |
| Düşük  | 11            | 12 260 | 2 (gök + güneş, gölgesiz)               |
| Orta   | 11            | 12 260 | 4 (gök + güneş, statik gölge + 2 lamba) |
| Yüksek | 11            | 12 260 | 4                                       |

Bütçe (`BUDGET.room`): 40 çizim çağrısı, 40 000 üçgen, 4 ışık. Meydan döndüğünde sayaçlar giriş öncesiyle aynı (80 çağrı, ~79 300 üçgen, 83 geometri, 24 doku). Three chunk'ı 862 → 863 KB (230 KB gzip).

## Plandan sapmalar

- **Projektör alçak** (sehpa üstü, 0,62 m): yüksek ayaklı hali dar ekranda perdeyi okuyan kameranın önünü kapatıyordu.
- **Perdeyi okuyan kamera** plana sonradan eklendi: oda tümüyle görünürken perde yazısı okunmuyordu. Karakter perdenin önünde durunca kamera yaklaşır; "Odaya dön" düğmesi ve Esc geri götürür (yakın görünümde tıklanacak zemin az kalır).
- **Işık**: plandaki gibi gök + güneş + en çok 2 lamba; gök ve güneş çalışma zamanında biraz güçlendirildi (`ROOM_LIGHT`), çünkü çevrimdışı görseldeki lamba başına ışık ve bloom burada yok.
- **Konteyner sandıklar, diploma, film afişi, gazete** yapılmadı (öncelik sırasının sonundakiler); perde, projektör, laptop, gemi maketi, dümen, küre ve bayrak var.
- **`ui-design-qa` denetimi yapılamadı**: Playwright MCP bu oturumda bağlanmadı. Yerine betikle alınan ekran görüntüleri incelendi.

## Notlar (kapsam dışı, bilinen)

- `src/content/about.ts` konumu "İstanbul / Türkiye" diyor; CV "Çarşamba, Samsun". Dokunulmadı.
- `public/cv/berkan-sahin-cv.pdf` içeriği doğrulanmadı.
- Lisans dönemi ve staj ayları CV'de yok; içerikte boş/yalnız yıl olarak duruyor.
- Telefon numarası `b3d7a6e` commit'inde; depo herkese açılırsa geçmişte kalır.
- Telefonda dik ekranda oda genişliğe sığdığı için küçük görünür; yakınlaştırma karakteri izler.

## Denetim turu

Dört denetim yapıldı (kod, three/R3F, erişilebilirlik + performans, güvenlik + gizlilik): kritik bulgu yok. Düzeltilenler:

| Bulgu                                                                                                       | Düzeltme                                                                                                   |
| ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Piksel oranı değişince (kalite adımı, başka monitör) oda yanlış en-boy oranında çiziliyordu                 | `RoomCameraRig` görünüm kayması kontrolüne `camera.aspect` eklendi                                         |
| `viewFrame` her karede nesne ayırıyordu                                                                     | Çıktı parametresi eklendi, kamera modül düzeyinde tek nesne kullanıyor                                     |
| Doğrudan ziyarette oda, sahne hazır olmadan "hazır" sayılabiliyordu                                         | `RoomReadySignal` yalnız sahne `ready` iken kare sayıyor                                                   |
| Meydanın fare girdisi ve ev etiketleri oda görünümünde çalışıyordu                                          | `PointerInput` ve `LabelProjector` `enabled={squareShown}` alıyor; etiketler gizlenir                      |
| Kalite katmanı odadayken değişince ekrandaki geometri render sırasında serbest bırakılabiliyordu            | `roomBuildCache` eski kurulumu önbellekten çıkarır, son tutucusu bırakınca (ya da TTL ile) serbest bırakır |
| Yürüyüş sırasında zemine tıklayınca karakter perdeye/kapıya doğru dönüyordu                                 | Dönüş yalnız yürüyüş gerçekten hedefte (`arriveTurnM`) bitince yapılıyor                                   |
| Çıkış yarıda kalınca (`exiting` → `inside`) araç çubuğu kilitli kalıyordu                                   | `useRoomSync` o geçişte `EXIT_ABORTED` gönderiyor                                                          |
| Panel yalnız odak içindeyken modaldı; menü ve ayarlar düğmesi ulaşılabilirdi, Esc odak dışında çalışmıyordu | Menü ve ayarlar düğmesi panel açıkken `inert`; Esc ve Tab dinleyicisi `document`'te                        |
| Perdeden uzaklaşıp geri gelince aynı duyuru okunmuyordu                                                     | Bölgeden çıkınca bölge boşaltılıyor (canlı bölge yalnız değişimi okur)                                     |
| Enter/Esc kısayolu ayarlar penceresi açıkken arkada çalışıyordu                                             | `RoomHud` sahne `paused` iken ve `role=button/link` üzerinde kısayolu bırakıyor                            |
| `BUDGET.room` hiçbir yerde denetlenmiyordu                                                                  | `roomBuildCache.test` üçgen, mesh ve ışık sayısını `BUDGET.room`'a karşı denetliyor                        |
| Perde boyutları iki yerde yazılı (`screen` ve `screenCase`)                                                 | Test ikisinin ve resmin en-boy oranının tutarlı olduğunu denetliyor                                        |

### Bilinçli olarak yapılmayanlar

- **CV verisi 3D pakette** (`screenContent.ts`): iletişim bilgileri sahnenin tembel chunk'ında veri olarak bulunur. Gizlilik açığı değil (veri `/cv`'de zaten açık); `cv.ts` yorumu bunu söyleyecek şekilde düzeltildi. Ayırmak istenirse içerik "çekirdek" ve "iletişim" diye bölünmeli.
- **Kapı ışığının 1,5 sn'lik yedek zamanlayıcısı** odadan önce dolabilir: ışık kalkar, oda birkaç yüz ms hazır olana dek karanlık arka planla ve devre dışı araç çubuğuyla görünür. Oda 6 sn içinde hazır olmazsa sayfaya düşer. Yavaş makinede odanın kalıcı olarak kapanmasındansa bu seçildi.
- **Yakınlaştırmanın tek işaretçili/klavye alternatifi** yok: oda ekrana sığıyor, perde yakın görünümü otomatik. Gerekçe ADR'de değil burada; istenirse araç çubuğuna +/− eklenir.
- **`disabled` yerine `aria-disabled`**, uzun panelde yapışkan kapat düğmesi, `RoomHud`'ın `lg:left-72` sabiti, "Meydan yükleniyor" metni oda yüklenirken de görünür: küçük, ertelendi.
- **`config/interiorRooms` iç sayfa paketine giriyor** (`InteriorStage` istemci bileşeni): ölçülmedi; Aşama 11'de paket bütçesiyle birlikte ele alınmalı.

## 10D: Birinci şahıs oda ve duvara yansıyan tam CV (revizyon)

Kararlar ADR-0014'tedir. Sahibin isteği: oda yukarıdan bakan bir oyuncak ev değil, birinci şahıs gezilen bir oda olsun; WASD ile yürünsün; CV tıklamadan, kaydırmadan, bütünüyle duvarda okunsun.

### Ne yapıldı

| Parça | Özet                                                                                                                                                                                                        |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kabuk | Tavan ve kirişler, kapılı ön duvar, projeksiyonun altında lambrisiz ve dikmesiz sıva. Projektör tavana asıldı, perde kasası kalktı. Çevrimdışı oda görselleri değişmedi.                                    |
| CV    | Tam CV ve iletişim bilgileri tek bir 2:1 dokuda. Sözcük kaydırma, üç sütun, sığdırma ölçeği (kesme yok), saydamlaşan kenarlar. Katman başına 1536, 2048 ve 2048 px.                                         |
| FPS   | Göz kamerası; WASD ile ↑ ↓ yürüme, ← → dönüş; sürükleyerek bakma (fare ve parmak). Tıklayıp ya da dokunup yürüme sürer. Duvar ve eşya boyunca kayma. Girişte bakış projeksiyona döner. Probe'da `roomLook`. |
| Sayfa | Panel kalktı. Araç çubuğunda "Projeksiyona git", "Dışarı çık" ve "Sayfa görünümü" var; Enter kapıda çıkarır. Ekran okuyucuya CV'nin metin hâlinin "Sayfa görünümü"nde olduğu söylenir.                      |

### Ölçümler (oda görünümü, 1440×900, gerçek GPU, varsayılan katman)

| Çizim çağrısı | Üçgen  | Geometri | Doku |
| ------------- | ------ | -------- | ---- |
| 8             | 12 378 | 8        | 12   |

Bütçe (`BUDGET.room`): 40 çizim çağrısı, 40 000 üçgen. Projeksiyon dokusu orta ve yüksek katmanda yaklaşık 11 MB (2048×1024, mipmap dahil).

### Doğrulama

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (ayrıntılar commit sırasında).
- `npm run typecheck`, `npm run lint`, `npm test` (154 dosya, 1951 test) temiz.
- `e2e/room.spec.ts` birinci şahıs davranışına göre yeniden yazıldı (15 test): girişte projeksiyon görünür, W/↓ ile yürüme ve duvarda durma, ← ile dönme, sürükleme bakışı döndürür (tık sayılmaz), projeksiyona tık ve "Projeksiyona git" okuma noktasına götürür, yalnız klavyeyle kapıya gidip Enter ile çıkış, Tab + Enter ile çıkış, Ctrl+W yürütmez, axe ihlalsiz, sayfa görünümü ↔ oda, geri tuşu, sızıntı yok, hareketi azalt, doğrudan ziyaret, odasız ev. Masaüstü projesinde 15/15 geçti.
- Tüm masaüstü paketi: 292 geçti, 8 atlandı, 6 başarısız. Başarısızların ikisi bilinen kararsız testler (`interaction` "pointing at a house…", `scene` "heading stays readable…"); dördü meydan testleri ve tek işçiyle yeniden koşulunca geçti (yazılım GL altında iki işçinin yükü). Hiçbiri odaya dokunmuyor. `mobile-chrome` projesi koşulmadı; dokunarak zemine yürüme e2e'de yok (birinci şahısta zemin örnek noktası ekran dışında kalıyor).
- Elle (Playwright, 1440×900): kapıdan giriş → CV ekranda; "Projeksiyona git" → CV bütünüyle okunuyor; W ile duvara kadar yürüme (z = -3,48'de duruyor); sürükleme bakışı döndürüyor; arkaya dönünce ön duvar ve kapı görünüyor.

### Notlar

- Kapı tarafı loş; bir lamba eklenebilir.
- Telefonun dik ekranında CV yatay görüş alanına sığmıyor; ziyaretçi bakışını çevirerek okuyor. Tam metin "Sayfa görünümü"nde.
- `floorAo` ve `ceilingAo` ön kenarı hâlâ açık sayıyor (ön duvarın dibinde gölge yok). Çevrimdışı görseller de bu fonksiyonları kullandığı için dokunulmadı.

## 10E: Her evin odası, kaydırılabilir paylaşım akışı, iletişim formu penceresi (ADR-0015)

### Ne yapıldı

| Alan      | Ne                                                                                                                                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Odalar    | Hakkımda, Paylaşımlar ve İletişim de birinci şahıs gezilen odalar. Kapıdan girişte her ev odayla açılır; doğrudan ziyaret sayfa görünümüdür ve "Odayı gez" sunulur. Oda başına metinler (`WalkableRoom.text`).             |
| Belge     | `DocumentProjection` sütun sayısı ve büyüme ölçeği taşır; Hakkımda ve İletişim iki sütun, en çok 1,9 kat. Hakkımda'da yer tutucu "Daha Fazla" duvara yazılmaz; İletişim duvarında e-posta/telefon yoktur.                  |
| Akış      | Paylaşımlar duvarında dikey akış (0,7 oranı, 1,68 × 2,4 m): kapak, başlık, tarih, özet; seçili yazıda altın çerçeve; örnek yazılarda "Yer tutucu" etiketi. Tekerlek, sürükleme, Page Up/Down ve araç çubuğuyla kaydırılır. |
| Yazı açma | Duvardaki karta tık (sol tık ya da dokunuş) ya da "Yazıyı aç: {başlık}" yazının 2D sayfasını açar; oda kapanır, yazı sayfası oda sunmaz (`housePageOf`, `InteriorPage subpage`).                                           |
| İletişim  | "Mesaj yaz" sayfanın kendi formunu odanın üstünde modal pencere olarak açar: odak tuzağı, Escape, "Formu kapat", menü/ayarlar/araç çubuğu `inert`, sahne dinlenir.                                                         |
| Veri yolu | `/paylasimlar` sayfası `postsFeed` listesini `store/roomContent`'e verir; sahne oradan okur. Ağ isteği ve yeni bağımlılık yok.                                                                                             |

### Doğrulama

- `npm run lint`, `npm run typecheck`, `npm test` (158 dosya, 2037+ test), `npm run build`, `npm run check:three-chunks` temiz.
- `npm run test:e2e` tam paketi (636 test, `desktop-chrome` + `mobile-chrome`): 595 geçti, 39 atlandı (paketin kendi atlamaları), 2 başarısız. Paket hız için `E2E_GPU=1` ve 6 işçiyle koşuldu (7 dakika). Başarısız iki test (aynı test iki projede: "Escape stops the walk too…") referans olan yazılım GL ile yeniden koşuldu ve geçti. GPU'da yürüyüş daha hızlı olduğundan kapıya Escape'ten önce varılıyor; bu aşamayla ilgisi yok.
- Son değişikliklerden sonra tam paket yeniden koşuldu (GPU, 6 işçi, 7,6 dakika): 594 geçti, 39 atlandı, 3 başarısız. Yazılım GL'de "Escape stops the walk too…" ve "a press held a while…" geçti. `touch.spec.ts` "a tap on the ground walks the character there" (`mobile-chrome`) yazılım GL'de de kararsız: aynı kodla bir koşuda geçti, birinde geçmedi. Meydan dokunma kodu bu aşamada değişmedi; 10D'de mobil proje hiç koşulmamıştı. Bu aşamadan bağımsız kararsız test olarak kaydedildi.
- Yeni `e2e/rooms.spec.ts` (12 test): üç evin her biri için kapıdan giriş ve çıkış, doğrudan ziyaret ve "Odayı gez"; Paylaşımlar'da Page Up/Down ve "Sonraki/Önceki yazı" ile seçim ve duyuru, "Yazıyı aç" ile yazı sayfasına geçiş (oda kapanır), axe; İletişim'de pencere, odak tuzağı, Escape ve kapat düğmesi, arka planın `inert` olması, pencere açıkken axe.
- Elle (Playwright, 1440×900): akış duvarda alt alta görünüyor, Page Down seçimi kaydırıyor, duvardaki karta tık yazıyı açıyor; İletişim penceresi açılıyor; Hakkımda duvarı iki sütun.
- Denetim: code-reviewer (1 kritik: yazı açılınca oda kapanmıyordu; düzeltildi), three-specialist (kritik yok; uyarılar düzeltildi), a11y-perf-auditor (kritik yok; axe dört odada ve pencerede 0 ihlal; odaya 19 kez girişte doku, geometri ve dinleyici sayısı sabit; atlama bağlantısı pencerenin arkasında `inert` yapıldı) ve ui-design-qa (kritik yok; pencere menünün yanına alındı, telefonda araç çubuğu ok ikonlu, "Yazıyı aç" sabit etiketli, akışın uçları `aria-disabled`, İletişim duvarına kendi cümlesi).

### Notlar

- `playwright.config.ts`'e isteğe bağlı `E2E_GPU=1` eklendi (Windows'ta D3D11, macOS'ta Metal): yerel koşu birkaç kat hızlı ve CPU'yu boğmuyor. Varsayılan ve CI yazılım GL'dir. Meydandaki birkaç yürüyüş-zamanlama testi hızlı GPU'da başarısız olabiliyor (Escape'in yürüyüşü durdurması, odaklanmış menü girişi); başarısızlar bayraksız yeniden koşulmalı.
- Akış kaydırılırken doku her karede yeniden yükleniyor (yalnız hareket boyunca, tam piksel adımlarla). Satır başına font ayarı ve ölçüm de her çizimde yapılıyor; telefonlarda maliyet görülürse satır fontları dizilimde önceden hesaplanabilir.
- Kapaklar tam boyutlarıyla (1200×675) çözülüp her çizimde küçültülüyor; `createImageBitmap` ile kart boyunda bir kez küçültmek ileride iyileştirme olur.
- 2D `/paylasimlar` ızgarası değişmedi.
- Telefonun dik ekranında Hakkımda ve İletişim duvarlarındaki gövde metni küçük kalıyor (iki sütun dar genişliğe sığdırılıyor); tam metin "Sayfa görünümü"nde. Duvar belgesi resmin üst üçte ikisinde duruyor, dikey ortalanabilir.
- Kapaklar `/images/posts/` altından `max-age=0` ile geliyor ve her ziyarette yeniden doğrulanıyor (küçük dosyalar); `next.config.ts`'e bir önbellek kuralı eklenebilir.
- Pencere açılınca odak pencere kabının kendisindedir (adı ve duyurusu var, görünür halkası yok); Tab ile ilk alana geçilir.
- İlk ve son yazıda "Önceki/Sonraki yazı" düğmeleri etkin kalır ve bir şey yapmaz (odaktaki düğmeyi pasifleştirmek klavye odağını kaybettirirdi).
