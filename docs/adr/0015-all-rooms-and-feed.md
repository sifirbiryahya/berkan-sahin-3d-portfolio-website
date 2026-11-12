# ADR-0015: Her evin odası, kaydırılabilir paylaşım akışı ve iletişim formu penceresi

- **Durum:** Kabul edildi (Aşama 10 revizyonu, 10E)
- **Değiştirdiği:** ADR-0013'ün "diğer üç ev 2D kalır" kapsamı; ADR-0014 Karar 4'ün "panel yok" kuralı (yalnız İletişim odası için). ADR-0013 ve ADR-0014'ün geri kalanı (aynı tuval, oda makinesi, URL, yedekler, birinci şahıs kamera, WASD, duvara yansıyan belge) geçerlidir.

> Sahibin isteği: CV odasındaki sistem diğer evlere de gelsin. Paylaşımlar evinde projeksiyon, Instagram ana sayfası gibi alt alta bir akış göstersin; akış aşağı doğru kaydırılabilsin ve bir yazıya tıklanınca yazı açılsın. İletişim evinde duvarda başlık, giriş ve alıntı olsun; "Mesaj yaz" formu odanın üstünde bir pencere olarak açsın.

## Bağlam

ADR-0013 oda eklemeyi veri eklemek olarak tasarlamıştı (`INTERIOR_ROOMS`). Ancak üç nokta CV'ye özgüydü: projeksiyon içeriği (`projectionFor` yalnız CV döndürüyordu), oda metinleri (giriş duyurusu ve metin alternatifi `ROOM_TEXT` içinde "CV" diyordu) ve projeksiyonun tek biçimi (her şeyi bir kerede sığdıran 2:1 belge). Paylaşımlar bu biçime uymaz: yazılar çoğaldıkça bir akış duvara sığmaz, kaydırılmalıdır. Ayrıca yazılar sunucuda diskten (MDX) okunur, oysa sahne istemcinin tembel chunk'ındadır. İletişim formu ise etkileşimlidir; 3D bir resmin içine konamaz.

## Karar 1: Dört evin dördü de odalı

- `INTERIOR_ROOMS` artık `about`, `cv`, `posts` ve `contact` girişlerini içerir. Giriş, doğma, çıkış ve kapı bütün odalarda aynıdır (`ENTRY`, `SPAWN_AT`, `EXIT`, `DOOR`). Doğma noktasının bakışı perdenin ortasına doğrudur ve sabit bir sayı yazılmak yerine hesaplanır (`faceBackWall`).
- Her oda kendi preset'inden kurulur. `removeItems` arka duvarın sol yarısını boşaltır (soluk resimler ve sancak kalkar), `extraItems` tavana asılı projektörü ekler (`ceilingProjector`). Çevrimdışı oda görselleri değişmez.
- Oda başına metinler `WalkableRoom.text` alanındadır: giriş duyurusu (`entered`), ekran okuyucu için metin alternatifi (`textAlternative`) ve perde düğmesinin etiketi (`goToScreen`: "Projeksiyona git", Paylaşımlar'da "Akışa git"). `ROOM_TEXT` yalnız ortak metinleri tutar.
- Doğrudan ziyaret, yenileme ve tarayıcı geçmişiyle gelinen sayfa yine **sayfa görünümüdür**; "Odayı gez" her evde sunulur. Kapıdan girildiğinde artık her ev odayla açılır.

## Karar 2: Projeksiyonun iki biçimi

- `lib/projection.ts` tipleri tanımlar: `DocumentProjection` (ad, alt satır, iletişim satırları, bölümler, `columns`, `maxScale`) ve `FeedProjection` (başlık, alt başlık, yazılar). Bu ikisi `RoomProjection` birleşik tipinde toplanır. Perdenin biçimi `ProjectionScreen.kind` alanında durur (`"document"` | `"feed"`).
- **Belge** (CV, Hakkımda, İletişim): `screenLayout` olduğu gibi çalışır; sütun sayısı artık projeksiyondan gelir (`ROOM_SCREEN.columns`). Kısa sayfalar CV'nin boyutunda küçük kalmasın diye düzen `maxScale`'den başlar (Hakkımda ve İletişim 1,9; CV 1) ve sığana kadar adım adım küçülür. İçerik saf fonksiyonlardan gelir: `aboutProjection` ("Daha Fazla" yer tutucuysa duvara yazılmaz) ve `contactProjection` (e-posta ve telefon **yoktur**; bunlar yalnız CV sayfasında ve CV duvarındadır).
- **Akış** (Paylaşımlar): dikey bir perde (`ROOM_FEED.aspect` 0,7; duvarda yaklaşık 1,68 × 2,4 m). Her yazı bir karttır: kapak (16:9), başlık (en çok 2 satır), tarih ve özet (en çok 4 satır, sonu "…"). Seçili yazının çevresinde altın bir çerçeve vardır. Örnek metin taşıyan bir yazının (`placeholder`) kapağında, sayfadaki kartla aynı "Yer tutucu" etiketi durur; duvardaki resim de bunu söylemelidir.

## Karar 3: Akış nasıl çizilir ve kaydırılır

- `feedLayout` (saf, birim testli) akışı bir kez, tek uzun bir sütun olarak dizer. Perde bu sütuna açılan bir penceredir. `feedPaint` yalnız pencereye düşen işlemleri, kaydırma kadar yukarı kaydırarak çizer.
- Doku perdenin boyundadır (genişlik kalite katmanından gelir: düşükte 768, orta ve yüksekte 1024 piksel). Yazı sayısı ne olursa olsun GPU doku sınırına takılmaz. Yeniden çizim yalnız kaydırma, seçim ya da bir kapak değiştiğinde yapılır, en çok kare başına bir kez; akış dururken hiç çizilmez. Kaydırma sürerken her karede doku yeniden yüklenir; bu bedel kabul edildi (yalnız hareket boyunca).
- Kaydırma durumu `feedScroll` içindedir (saf). Bütün uzunluklar "akış genişliği" birimindedir, yani doku boyutundan bağımsızdır. `selectItem` bir yazıyı seçer ve onun üst kenarını perdenin tepesinin hemen altına getirir. `scrollBy` serbest kaydırmadır. Seçili yazı resimde bütünüyle göründükçe seçili kalır, yani bir adımdan sonraki küçük bir kaydırma seçimi değiştirmez. Aksi hâlde ve akışın iki ucunda seçim, tepeden dibe kayan bir odak çizgisinin altındaki yazıya geçer; böylece ilk ve son yazı da seçilebilir. Akış yeniden dizilince (fontlar geldi, yazılar değişti) seçim slug ile korunur. `easeOffset` yumuşak yaklaşımı yapar; hareketi azalt açıkken anında atlar.
- Kapaklar aynı origin'den (`/images/posts/`) `new Image()` ile yüklenir. Canvas kirlenmez ve CSP değişmez. Yüklenmemiş kapağın yerinde sakin bir blok durur.

## Karar 4: Akışın girdileri

- **Tekerlek:** yalnız imleç perdenin üstündeyken akışı kaydırır (piksel, satır ve sayfa kipleri desteklenir). Oda başka yerde tekerleği kullanmaz.
- **Sürükleme:** perdenin üstünde başlayan bir sürükleme bakışı döndürmez, akışı kaydırır. Parmağın ya da imlecin altındaki nokta ona yapışık kalır (`roomPick.screenHit` perde üzerindeki `u, v` noktasını verir). Sürükleme beklemeden uygulanır (yumuşatma yok). İmleç perdeden çıkarsa sabit bir oranla kaydırmaya devam edilir; perdeye dönünce yeniden tutturulur, böylece içerik zıplamaz.
- **Tık ya da dokunuş:** bir yazının kartına yapılırsa oda makinesine `POST_OPEN_REQUESTED` gider ve sayfa `router.push(postHref(slug))` çağırır. Yazı 2D sayfasında açılır. Bir oda yalnız kendi evinin **kendi sayfasına** aittir (`housePageOf`: `/paylasimlar` evet, `/paylasimlar/<yazı>` hayır); bu yüzden yol değişince oda kapanır ve yazı sayfası hiç oda sunmaz (`InteriorPage subpage`). Araç çubuğu yalnız kendisi açıkken yapılmış bir açma isteğini uygular; store'da kalmış eski bir istek yeniden açılmaz. Başlık kısmına yapılan tık eskisi gibi okuma noktasına yürütür.
- **Klavye:** Page Up ve Page Down önceki ve sonraki yazıyı seçer (`FeedKeyboardInput`). Ok tuşları yürümeye ve dönmeye devam eder. Metin alanında, değiştirici tuş basılıyken ve sahne dinlenirken tuşlar yok sayılır.
- **Araç çubuğu:** "Önceki yazı", "Sonraki yazı" ve gerçek bir bağlantı olan "Yazıyı aç: {başlık}". Klavye ve ekran okuyucu bu yoldan akışı eksiksiz kullanır. Oda makinesi `feed` (seçili yazı ve sayı, 3D taraf bildirir), `feedRequest` ve `openRequest` alanlarını tutar; istek kimlikleri yürüme istekleriyle aynı sayaçtan gelir.

## Karar 5: Yazıların istemciye taşınması

`/paylasimlar` sayfası `postsFeed(getAllPosts())` ile hafif bir liste üretir (slug, başlık, biçimli tarih, özet, kapak yolu; gövde yok) ve onu `InteriorPage` → `InteriorStage` yoluyla `store/roomContent`'e yazar. Sahne listeyi bu store'dan okur (`useRoomProjection`); liste gelmeden akış çizilmez. Ağ isteği ve yeni bağımlılık eklenmedi. Modül sınırı korunur: store'u iki taraf da import edebilir.

## Karar 6: İletişim formu odanın üstünde bir pencere

- İletişim odasının araç çubuğunda "Mesaj yaz" düğmesi vardır (`WalkableRoom.panel`). Bu düğme sayfanın **kendi içeriğini** (sunucuda üretilen aynı düğümleri, kopya olmadan) odanın üstünde modal bir diyalog olarak gösterir. Bu, ADR-0013'ün panel yapısının sadeleşmiş bir dönüşüdür.
- Diyalog `role="dialog"` ve `aria-modal` taşır ve sayfanın adıyla adlandırılır. Odak içine girer ve orada kalır (`lib/focusTrap`). Escape ve "Formu kapat" diyaloğu kapatır, odak "Mesaj yaz" düğmesine döner. Menü, ayarlar düğmesi ve odanın araç çubuğu `inert` olur (`data-modal-inert` işaretleri geri geldi), sahne dinlenir (`paused`). Diyalog kendi içinde kayar.
- Diyalog açıkken oda makinesi yürüme, akış, yazı açma ve çıkış isteklerini reddeder. Odanın `h1`'i çekilir; sayfanın başlığı geri gelir, yani her an tek bir `h1` vardır.
- CV, Hakkımda ve Paylaşımlar odalarında pencere yoktur (`panel: null`).

## Karar 7: Erişilebilirlik

- Tuval süs olmaya devam eder. Her odanın metin alternatifi o odanın duvarını anlatır. Giriş duyurusu oda başına yazılmıştır ve Paylaşımlar'da akışın klavye yolunu söyler.
- Duyurular: akış ilk dizildiğinde bir şey söylenmez (giriş duyurusunun parçasıdır). Sonraki her seçimde "Yazı 2/6: {başlık}" okunur. Pencere açılınca ve kapanınca birer duyuru yapılır.
- Akış renkleri kart ve arka plan üzerinde AA kontrastındadır (`feedLayout.test`).

## Sonuçlar

- Bütçe: akış dokusu yüksek katmanda yaklaşık 7,6 MB'tır (1024 × 1463, mipmap dahil). `estimateRoomTextureMegabytes(tier, "feed")` testle `BUDGET.room.textureMegabytes` (40 MB) içinde tutulur. Kapaklar sayfanın belleğinde çözülür, GPU belleğinde değil.
- `scripts/find-three-chunks.mjs` değişmedi: doğrudan açılan hiçbir iç sayfa three chunk'ına referans vermez.
- Kapıdan girişte her ev artık odayla açıldığı için 2D içeriği bekleyen e2e testleri oda görünümüne göre güncellendi.
- 2D `/paylasimlar` ızgarası değişmedi (istek odadaki projeksiyonla ilgiliydi).

## Açık kalanlar

- Akışta bir yazının içini duvarda okumak (şimdilik yazı 2D sayfasında açılır).
- Kaydırma sırasındaki doku yüklemesini azaltmak (ör. daha uzun bir şerit dokusu ve UV kaydırma).
- "Önce oda" yüklemesi, çok odalı ev (`portals`) ve dokunmatikte sanal joystick (ADR-0013 ve ADR-0014'ten devam ediyor).
