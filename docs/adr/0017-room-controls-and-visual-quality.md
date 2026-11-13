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
