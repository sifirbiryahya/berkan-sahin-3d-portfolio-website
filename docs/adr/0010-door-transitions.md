# ADR-0010: Kapı geçişleri (3D ↔ 2D), rota senkronu ve önceden getirme

- **Durum:** Kabul edildi (Aşama 7, 2026-11-05). Kod: `src/store/{navigation,sequence}.ts`, `src/config/transition.ts`, `src/components/scene/{TransitionDirector,transitionRunner,NavigationSync,linkIntercept,WalkStatus}.tsx`, `src/components/interior/BackToSquareLink.tsx`, `src/three/transition/*`, `src/three/camera/rigMath.ts` (dolly), `src/three/interaction/{NavigationBridge,walkPlan,spawn}.ts(x)`.

## Bağlam

Aşama 6'da karakter eve yürüyüp kapıyı açıyordu, ama sayfaya geçiş geçici bir diyalogdaki "Sayfaya git" bağlantısıydı. Bu aşama onu gerçek geçişe çevirir ve en çok yarış riski taşıyan yeri düzeltir: sayfa değişirken kullanıcı geri/ileri tuşuna basabilir, yenileyebilir, çift tıklayabilir; doğrudan açılan bir iç sayfadan meydana dönülürken 3D hiç yüklenmemiş olabilir.

## Karar

### Tek doğruluk kaynağı: durum makinesi

`phase` altı değerde kalır (`idle · moving · approachingDoor · entering · inside · exiting`, ADR-0003); yeni alan `sequence` çalışan geçişi tanımlar: `{ seqId, kind: enter|exit, stage, reduced, startedAtMs, committedAtMs, revealAtMs }`. Her olay `atMs` (`performance.now()`) taşır; zamanlayıcı olayları `seqId` taşır ve yalnız vadesi geldiğinde kabul edilir (`isDue`, ±4 ms). Uymayan olay durumu değiştirmez: aynı nesne döner, abonelere bildirim gitmez. Her şey (perde, kamera, karakter) `(sequence, nowMs)`'in saf fonksiyonudur (`store/sequence.ts`), böylece geç gelen kare ya da gizli sekme tam olarak yakalar.

| Durum      | Aşama       | Girer                                                      | Çıkar                                                                                                                                               |
| ---------- | ----------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entering` | `run`       | `DOOR_OPENED` (kapı açık, karakter kapıda)                 | `SEQUENCE_COMMIT` (perde opak)                                                                                                                      |
| `entering` | `committed` | commit                                                     | `ROUTE_CHANGED(ev)` → `inside/reveal`; `ROUTE_CHANGED("/")` (geri tuşu push'u iptal etti) → `exiting/waiting`; `NAV_TIMEOUT` → `idle`               |
| `inside`   | `reveal`    | sayfa geldi (`revealAtMs: null`: ışık ilk boyamayı bekler) | `PAGE_PAINTED` (sayfa mount'tan 2 kare sonra; yedek: push'tan 1,5 sn sonra) ışığı kaldırmaya başlatır; sonra `SEQUENCE_DONE` → `inside` (sekanssız) |
| `exiting`  | `cover`     | `BACK` ("Meydana Dön")                                     | `SEQUENCE_COMMIT`                                                                                                                                   |
| `exiting`  | `committed` | commit                                                     | `ROUTE_CHANGED("/")` → `waiting`; `NAV_TIMEOUT` → `inside`                                                                                          |
| `exiting`  | `waiting`   | rota "/" (sahne henüz çizmiyor)                            | `SCENE_READY` → `reveal`; `SCENE_FAILED` → `idle`                                                                                                   |
| `exiting`  | `reveal`    | sahne en az 2 gerçek kare çizdi                            | `SEQUENCE_DONE` → `idle`                                                                                                                            |

**İlk boyama kapısı.** Tam ekran fotoğraf içeren iç sayfanın ilk boyaması gerçek GPU'da 200–320 ms takılabiliyor (denetimde 9 girişin 4'ünde): ışığın 450 ms'lik solması bu takılmanın içinde kaybolurdu. Bu yüzden `ROUTE_CHANGED(ev)` ışığı hâlâ tam opak bırakır (`revealAtMs: null`, `veilAt = 1`); `NavigationSync` sayfa mount olduktan iki animasyon karesi sonra `PAGE_PAINTED` yollar (ikinci kare, ilkinin boyaması bitmeden gelmez) ve solma o andan başlar. Yedek olarak `sequence.ts` `paintFallbackMs` sonra aynı olayı zamanlar; hiçbir koşulda ışık takılı kalmaz.

Kurallar: `CANCEL` yalnız `moving` ve `approachingDoor`'da (Vazgeç düğmesi ve Esc; `DOOR_OPENED` sonrası sekans sona kadar oynar). `NAV_CLICKED/GO_HOME/CLICK_GROUND` yalnız `idle/moving/approachingDoor`'da; aynı eve ikinci tıklama no-op. `BACK` yalnız `inside` ve sekanssızken (giriş açılışı sürerken yutulur). `ROUTE_CHANGED(ev)` her durumdan `inside` olur (sekans temizlenir, yürüyüş durur, kapılar kapanır, perde anında 0): ileri tuşu, tarih atlaması, doğrudan ziyaret. İstisna: açılış sürerken (`inside/reveal`) sayfa içi bir bağlantıyla başka bir iç sayfaya geçilirse sekans korunur ve ışık kesintisiz sürer (yoksa tam opak ışık tek karede kaybolurdu). `ROUTE_CHANGED("/")`: `inside`'dan (tarayıcı geri tuşu) `exiting/waiting` ve perde anında opak; sahne ölüyse (`failed/unsupported`) doğrudan `idle` (2D menü). `RESYNC(pathname, scene)` bfcache `pageshow(persisted)` sonrası kanonik duruma döner. Doğrulama: tohumlu rastgele olay akışlarında değişmezler (sekans ⇔ entering/exiting/inside-reveal, sayaçlar monoton, reddedilen olay aynı nesne) ve "zaman ilerleyip dünya cevap verince her durum `idle`/`inside`'a oturur".

### Zaman, perde, itme

Süre/eğri/renk `src/config/transition.ts`'te. Giriş (kapı açıldıktan sonra): dolly 1000 ms, perde 500–1000 ms, `commit` 1000 ms (kapı açılışıyla ≈1,4 sn), perde açılışı 450 ms; karakter kapıya takipçinin hızıyla yürür (2,55 m ≈ 0,9 sn, saat değil takipçi belirler). Çıkış: örtü 450 ms; sahne hazır olunca perde 500 ms, karakter 150 ms sonra eşikten çıkar (yürüyüş ≈ 0,9 sn), kamera 1000 ms'de geri açılır, en erken bitiş 1500 ms. Dolly ve geri açılma `easeInOutSine`'dir: kamera 15–40 m yol aldığı için kübik eğri ortalamanın 3 katı hızla (> 100 m/s) süpürürdü; sinüs 1,57 kat. Kontrol noktası 7 m yüksekte olduğundan `about` kapısının ekseninde duran çeşmenin üstünden geçer (3,4 m sütun; en yakın zoom'da bile ≥ 4 m açıklık). `commitMs ≥ veilStartMs + veilMs`, `dollyMs ≤ commitMs` ve "kapıdan çıkış + yürüyüş ≤ doneMs" testle zorunlu. Çıkışta sahne beklenirken kapılar anında bırakılır (hedef kapı açık, diğerleri kapalı, `exitDoorSnap`): kapak, geri açılmanın ilk anında lensin içinden geçmesin.

`TransitionDirector` (kök layout, `useRouter`) tek zaman sahibidir: `setTimeout` ile vadesi gelen olayı yükseltir (rAF değil: gizli sekme durdurur), perdeyi rAF ile boyar. `router.push` yalnız `committed` aşamasına geçişte, mikrogörevde durumu yeniden doğrulayarak, `seqId` başına bir kez ve **push'tan hemen önce perde opaklığı eşzamanlı 1'e yazılarak** çağrılır; geri tuşu commit ile push arasına girerse push düşer. Perde `sequence !== null` olduğu sürece `pointer-events:auto`'dur (çift tıklama koruması). `visibilitychange/pageshow/popstate/focus` olayları saati yeniden okutur; watchdog (9 sn) yalnız commit sonrası ve sekme görünürken sayar, görünür dönüşte 2,5 sn ek süre tanır. `NavigationSync` `useLayoutEffect` kullanır (popstate'te perdesiz kare olmasın) ve `ROUTE_CHANGED`'e sahne durumunu (`ready|pending|dead`) ekler.

**Sayfa ışığın altında `inert`'tir.** Kök layout sayfa içeriğini `display: contents` bir sarmalayıcıya (`#sayfa-icerigi`) alır; çalıştırıcı, sekans `reveal` aşamasına gelene dek sarmalayıcıyı `inert` yapar (klavye ışığın altındaki bağlantılara gidemez, ekran okuyucu görmez); `reveal` başlarken önce `inert` kalkar, sonra odak `main#icerik`'e taşınır (çıkışta da `reveal` başında; boşluk kalmaz). Çalıştırıcı durursa `inert` mutlaka kalkar.

Duyurular kök layout'taki kalıcı bir `aria-live="polite"` bölgesindedir (`TransitionAnnouncer`; `role=status` değil, o rolü yükleme ekranı taşır): "CV: Eve giriliyor." → "Sayfa açıldı."; "Meydana dönülüyor." → (yükleme ekranı kendi metnini söyler, tekrar yok) → "Meydandasınız.". Yürüme duyuruları (`WalkStatus`) ayrı bölgededir ve `moving/approachingDoor` içindir (Aşama 9'dan beri bir de çıkışta bekleyen istek için "Hedef kaydedildi…"). Vazgeç düğmesi cam zeminli (kontrast), dokunma boyutunda (44 px), telefonda marka panelinin altında durur; Esc ya da tıkla kalkınca odak `main#icerik`'e geçer.

Linkler dört durumludur (`linkIntercept.ts`): **walk**, **queue** (çıkış sürerken istek makinede bekler, Aşama 9: aşağıdaki "Ek (Aşama 9)"), **swallow** (giriş sürerken ya da iç sayfada `preventDefault`, olay yok; yoksa Next'in yerel push'u makinenin push'unu ezerdi), **follow** (değiştirici tuş, orta tık, WebGL yok, sahne `failed`). "Meydana Dön" (`BackToSquareLink`) aynı kararı verir; WebGL2 yoksa düz bağlantıdır, perde hiç çıkmaz.

### Canvas ve kamera

Canvas'a ek bayrak yok: rota "/" dışına çıkınca (perde opakken) mevcut `active` mantığıyla durur, "/"'a dönünce devam eder. (Spesifikasyon "iç sayfa tamamen görününce dursun" diyordu; perde zaten her şeyi kapattığı ve açılışın GPU yüküyle takılmaması için rota değişiminde durması seçildi: görünür fark yok.) `SceneHost`'un yükleme zaman aşımı artık `active`'e de bağlıdır (eskiden "/" terk edilince yükleme `failed` olabiliyordu). `LoadingOverlay` hazır olunca kesilmez, 400 ms'de solar; çıkış sırasında (`phase = exiting`) zemini şeffaf, metni koyudur: sıcak ışık görünür kalır, ekran lacivert'e savrulup geri dönmez. Görünürken tıklamaları da keser (altındaki menü kullanılamaz). Yükleme sürerken perdenin kendi ilerleme işareti gizlenir (iki gösterge olmasın).

Dolly: kuadratik eğri (`applyDolly`): takip kamerasından kapıya, son kısım kapı normali boyunca (`approachM`, `controlHeightM` ile) ve 1,7 m önünde göz hizasında biter; FOV değişmez. `TransitionDriver` (`FRAME_PRIORITY.transition = -1.5`) dolly'yi saatten yazar, `CameraRig` kameradan hemen önce okur, etiketler (−0,5) son pozu izdüşürür. Karakter kapı düzlemine ızgarasız düz yolla (`walkStraight`: kapı ızgarada duvardır) yürür ve eşikte gizlenir (`PlayerSim.hidden`); çıkışta eşikte gizli doğar, kapı ≥%96 açılınca belirip kapı önüne yürür. Kapı aralığı düz bir turuncu levha değil, ışıklı bir oda gibi okunur: parlama dörtgeni 4×6 hücreye bölünüp köşe renkleriyle gölgelenir (zeminde ortada en parlak, çerçeveye doğru `edgeBrightness`'e düşer; `doorGlowIntensity`). Sahne hazır sinyali düzey-tetiklemelidir: `exiting/waiting` iken sahne `ready` ve en az `readyFrames` (2) kare çizildi ise `SCENE_READY` (bayat kareye açılmaz).

### reduced-motion (Aşama 6 notundaki boşluk kapandı)

Hiçbir yürüme komutu yürütülmez: ev ve ana sayfa istekleri zaten anında yerleşiyordu; **zemin tıklaması ve dokunma da artık anında yerleşir** (`moveOrPlace`: rota hedefine `placePlayer`, karakter yürüyüş yönüne bakar, hedef halkası yalnız solar). Gerekçe: kamera reduced-motion'da sert takip ettiği için yürüyüş tüm dünyayı hızla kaydırır; anında yerleşim tutarlıdır ve daha az vestibüler tetikleyicidir (WCAG 2.3.3). Giriş/çıkış sekansı: dolly ve yürüme yok, kapı anında açık, yalnız ≈150 ms'lik perde çapraz solması. Tercih sekans başlarken okunur ve sekansa yazılır (ortasında değişse sekans bozulmaz).

### Önceden getirme (Ek 2): kararın ölçümü

`scripts/measure-prefetch.mjs` (Node + Playwright/CDP; üretim derlemesi, yazılım GL'li başsız Chromium, her hücre 2 koşunun medyanı):

| ağ       | iç sayfa ilk yükü | JS                 | three? |
| -------- | ----------------- | ------------------ | ------ |
| sınırsız | 0,15–0,39 sn      | 12 dosya, 229,2 KB | yok    |
| hızlı 4G | 0,60–0,86 sn      | 12 dosya, 229,2 KB | yok    |
| yavaş 4G | 2,49–2,50 sn      | 12 dosya, 229,2 KB | yok    |

`/hakkimda` doğrudan açıldı, sonra "Meydana Dön" (tıklamadan sahne hazır olana, ve çıkışın bitişine):

| ağ       | varyant          | tıklama → sahne hazır | tıklama → çıkış bitti | chunk önbellekten |
| -------- | ---------------- | --------------------- | --------------------- | ----------------- |
| sınırsız | tıklamada (ürün) | 4,60 sn               | 6,10 sn               | 0/2               |
| sınırsız | boşta (simüle)   | 4,52 sn               | 6,05 sn               | 2/2               |
| hızlı 4G | tıklamada        | 4,85 sn               | 6,32 sn               | 0/2               |
| hızlı 4G | boşta            | 4,93 sn               | 6,41 sn               | 2/2               |
| yavaş 4G | tıklamada        | 8,02 sn               | 9,44 sn               | 0/2               |
| yavaş 4G | boşta            | 8,05 sn               | 9,52 sn               | 2/2               |

Okuma: boşta önceden getirme çalışıyor (chunk 2/2 önbellekten geliyor) ama **süreyi kısaltmıyor** (en çok −0,08 sn, yavaş 4G'de +0,03 sn, ölçüm gürültüsü içinde). Darboğaz 261 KB'lık chunk'ın inmesi değil; dokular ve sahne kurulumu + shader derlemesidir (yavaş 4G'de 8 sn'nin çoğu dokular). **Karar: boşta (idle) önceden getirme yok.** Maliyeti iç sayfayı gören herkese 261 KB gzip (mobil veride dahil) ve izolasyon sözleşmesinin gevşemesi (`three-isolation.spec` iç sayfada yük/hover/scroll sonrası chunk'ın istenmediğini doğrular); kazancı ölçülebilir değil. Bunun yerine `preloadScene()` yalnız "Meydana Dön" **tıklamasında** çağrılır (bedava: örtünün 450 ms'si indirmeyi örter; sahne zaten isteneceği için ek yük yok). hover/focus/pointerdown'da değil: `three-isolation.spec` tüm nav linklerine hover yapıp chunk istenmediğini doğrular, pointerdown dokunmatikte kaydırmayı da yakalar. İç sayfaların ilk yükü değişmedi (three yok; `check:three-chunks` ve `three-isolation` yeşil). Gerçek kazanç dokuların önceden ısıtılmasındadır (Aşama 10).

## Sonuçlar

- `EnteringOverlay` ("Sayfaya git") kaldırıldı; Vazgeç düğmesi ve Esc yürürken ve kapı açılırken çalışır (`WalkStatus`), sekans başladıktan sonra yok sayılır.
- Yeni bağımlılık yok.
- Sınırlama: `ROUTE_CHANGED("/")` ile tarih atlaması aynı yola düşerse (`/` → `/`) rota değişmez, olay gelmez; watchdog bunu 9 sn sonra kurtarır.
- Perde `z-(--z-overlay)`'dedir; `LoadingOverlay` onun üstündedir (`z-modal`), böylece doğrudan açılmış sayfadan dönüşte "örtü → yükleme ekranı (solarak kapanır) → açılış" sırası görülür.

## Ek (Aşama 8): kapıyı karakter kapatır

Durum makinesi (`phase`, olaylar, geçişler) değişmedi; yalnız 3D tarafının koreografisi uzadı. Kapı artık saatle değil karakterle kapanır:

- **Çıkış:** karakter eşikten çıkıp `doorExitPose`'ta durunca (`walking === false`) `turnToDoor` (açık kanadın serbest ucuna doğru yerinde dönüş, `spawn.ts` `doorCloseYawDeg`) başlar. `turnToDoorMs` (300 ms, duvar saati) dönüşe tanınan **en az** süredir; itme jesti dönüşün gerçekten bitmesini de bekler (`characterAction`'ın `turning` bağımsız değişkeni). Ardından `closeDoor` (itme jesti, `closeDoorMs` = 600 ms) gelir ve jest bitince `done` olur. `SEQUENCE_DONE` hâlâ `doneMs` (en erken bitiş) ile jestin bitişinden **sonrakinin** geç olanıdır; ölçülen toplam (gerçek GPU, tıklamadan `SEQUENCE_DONE`'a) ≈ 2,6 sn. Kapı, jestin `pushAt` (0,45) kesrinden itibaren `closeEaseRate` (7/sn) ile kapanır ve jest bitene dek ≈ kapanmıştır; jest sonrası da `pushedShut` kalıcıdır (kapı sekans bitmeden yeniden açılmaz). `done` anında karakter plazaya döner (sekans bitmiş olsa da `stepTurn` sürer; yürüme başlarsa dönüş bırakılır).
- **Giriş:** karakter kapı düzlemini geçtiği (ya da reduced-motion'da gizlendiği) anda `wantsDoorOpen(…, passedDoor)` yanlış olur ve kapı arkasından kapanır; perde, dolly ve `commit` zamanlaması aynıdır (kapanma onlarla örtüşür). Sayfa gelip tuval durduğunda kapı kapanmanın bir noktasında donmuş olabilir; çıkışta `exitDoorSnap` zaten tüm kapıları doğru duruma getirir. e2e `expectEntered` bu yüzden "kapı açık kaldı" denetimini bırakır.
- **reduced-motion:** itme jesti oynanmaz (`placeOut` → `done` aynı kalır); kapı sekans bitince (ya da giriş gizlenince) `easeOpening`'in anlık yerleşimiyle kapanır.
- **İptal / geri / yenileme / çift tık:** kapı kapanmasının tek kaynağı `wantsDoorOpen`'dır ve `idle`/`inside`'da her zaman yanlıştır; `CANCEL`, `BACK`, `ROUTE_CHANGED`, yenileme (taze makine) ve ikinci tıklama için testler (`doorMotion.test.ts`, `choreography.test.ts`) kapının takılı kalmadığını doğrular. `placePlayer` (çıkışta `waiting`'e girerken) süren jest ve dönüşü sıfırlar.

- **Çıkışta girdi kilidi:** perde artık sekans bitene dek değil, kalkarken opaklığı `TRANSITION.veil.releaseOpacity` (0,25) altına inince tıklamayı bırakır (`VeilPaint.blocking`, `data-blocking`); tıklamadan ≈ 0,84 sn sonra sayfa tıklanabilir (klavye ve kaydırma zaten sekans başında serbest). Sınırlama (Aşama 9'da çözüldü, aşağıdaki "Ek (Aşama 9): çıkış kuyruğu"): durum makinesi `SEQUENCE_DONE`'a kadar `exiting` fazında kaldığından, perde kalktıktan sonraki ≈ 1,8 sn boyunca meydandaki yürüme tıklamaları sessizce düşüyordu.

Değişmezler: `commitMs ≥ veilStartMs + veilMs`, `dollyMs ≤ commitMs`, "kapıdan çıkış + yürüyüş ≤ doneMs" aynen geçerli. Değişen tek test niyeti: `choreography.test.ts` "is done only when it has stopped walking…" artık kapının kapatıldığını da (jest bayrakları) ister.

## Ek (Aşama 9): çıkış kuyruğu

**Sorun.** Perde kalkınca (≈ 0,84 sn) sayfa tıklanabilir, ama makine `SEQUENCE_DONE`'a (≈ 2,6 sn) kadar `exiting`'de kalır ve `canWalk(exiting)` yanlıştır: o aralıktaki zemin tıklaması `decideCommand`'da, çubuk/etiket tıklaması `houseLinkAction`'da sessizce düşüyordu. Ziyaretçi için tıklamanın "yutulması" kırık bir arayüz gibi okunur. **Bu, ADR-0003/ADR-0010'daki "yürüme komutları yalnız `idle/moving/approachingDoor`'da" kuralının kasıtlı bir değişikliğidir**; çıkış sekansının kendisi (kapı jesti, kamera geri çekilişi, perde, süreler) değişmedi.

**Karar: istek makinede sıraya alınır.** `NavigationState.queued: QueuedRequest | null`, `QueuedRequest = {kind:"ground", x, z} | {kind:"house", houseId} | {kind:"home"}`. Yeni olay `QUEUE_REQUEST(request)`:

| Olay / durum                                                                                   | Etki                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `QUEUE_REQUEST`, `exiting` (cover, committed, waiting, reveal)                                 | `queued = request`; faz, `sequence`, kapı, kamera ve perde dokunulmaz. Son istek kazanır (tek yuva). Aynı istek tekrarı reddedilir: aynı nesne döner, abonelere bildirim gitmez. |
| `QUEUE_REQUEST`, başka her faz                                                                 | Reddedilir (aynı nesne).                                                                                                                                                         |
| kabul edilen `SEQUENCE_DONE`, `exiting`                                                        | `idle`'a geçilir, `queued` varsa uygulanır, sonra temizlenir: `ground` → `moving` (`destination: "ground"`); `house` → `NAV_CLICKED` etkisi; `home` → `GO_HOME` etkisi.          |
| `CANCEL`, `exiting`                                                                            | Yalnız `queued` temizlenir (Esc). Çıkış oynamaya devam eder; kuyruk boşsa aynı nesne döner.                                                                                      |
| `ROUTE_CHANGED(ev)`, `NAV_TIMEOUT`, `SCENE_FAILED`, `RESYNC`, ölü sahnede `ROUTE_CHANGED("/")` | `queued` temizlenir (çıkış terk edildi ya da bitti; eski bir istek yeni bir sayfada sürpriz yürüyüş olmasın).                                                                    |

`NAV_CLICKED`, `GO_HOME` ve `CLICK_GROUND` `exiting`'de eskisi gibi reddedilir; kuyruğa yalnız `QUEUE_REQUEST` ile girilir. Değişmez: `queued ≠ null` ⇒ `phase = "exiting"` (`idle`/`inside`'a giden her yol `toIdle`/`toInside` ile kuyruğu temizler ya da uygular); "sequence yalnız entering/exiting/inside-reveal'da vardır", "reddedilen olay aynı nesneyi döndürür" ve süre değişmezleri (`commitMs ≥ veilStartMs + veilMs`, `dollyMs ≤ commitMs`, çıkış yürüyüşü ≤ `doneMs`) aynen geçerli. Tohumlu rastgele akış ve `settle()` testleri `QUEUE_REQUEST` ile genişletildi; `settle()` çıkış sırasında üç türden birini kuyruğa alıp devri de oynar.

**Girdi katmanları.** `decideCommand` `exiting`'de `queue` komutu döndürür (zemin: sağ tık ya da dokunma; ev gövdesi: sol tık, istek `house`); `PointerInput` bunu `QUEUE_REQUEST` olarak yollar. Alt çubuk ve Ana Sayfa (`houseLinkAction` → yeni `"queue"` sonucu, `useHouseLink`) artık "swallow" değil kuyruğa alır; tarayıcı yine bağlantıyı izlemez (Next'in yerel push'u makinenin push'unu ezerdi). `entering` ve `inside`'da "swallow" sürer. Etiketler çıkışta gizli kalır (`covered`), yani kuyruk yalnız çubuktan, 3D gövdeden ve zeminden beslenir.

**Devir (zemin).** Zemin isteğinin noktası `queued`'da durur ve `SEQUENCE_DONE` ile silinir; `NavigationBridge`, `exiting → moving` geçişini abonelikte görür (`handedOverGroundPoint(state, previous)`: önceki durumun `queued` noktası) ve rotayı bu anda `moveOrPlace` ile planlar; yani tıklama o an yapılmış gibi (reduced-motion'da anında yerleşir). Rota yoksa `PATH_FAILED` yollanır (`idle`). Ev ve Ana Sayfa istekleri mevcut `requestId` yolundan gider (`planWalk`). Karakter eşikte yürümeye başlar; bekleyen dönüş (`turnTo`) yürüme başlayınca zaten bırakılır.

**Geri bildirim.** `QueuedMarker` (`src/three/character/`): kuyruktaki zemin noktasında soluk, yavaş "nefes alan" halka (değerler `INTERACTION.queuedMarker`; reduced-motion'da sabit, `markerPulse.ts`); yürüyüş başlayınca normal `TargetMarker` kendi yerine halkayı çalar, kuyruk silinince halka kalkar. `WalkStatus` canlı bölgesi "Hedef kaydedildi; yürüyüş birazdan başlayacak." der (`INTERACTION_TEXT.statusQueued`) ve yürüyüş başlayınca ya da kuyruk iptal edilince boşalır/yürüme metnine geçer; kuyrukta Esc geçerlidir, Vazgeç düğmesi yoktur (bir sonraki tıklama isteği zaten değiştirir). Test probu `queued` türünü yayımlar.

**Doğrulama.** Birim: makine (kabul/ret, son istek kazanır, her temizleme tetikleyicisi, üç türde devir, aynı-nesne kuralı, rastgele akış), `command`, `linkIntercept`, `useHouseLink`, `walkPlan.handedOverGroundPoint`, `WalkStatus`, `HouseLabels`, `markerPulse`. e2e (`e2e/transition.spec.ts`): çıkış kuyruğunda zemine sağ tık → bekleme sırasında yürüme yok, çıkış bitince tek planlı yürüyüş hedefe varır; çubuk bağlantısı → kuyruk, geçmiş girdisi eklenmez, o eve yürünüp girilir; Esc → kuyruk düşer, çıkış biter, karakter yerinde kalır.

**Sınırlama.** Dokunmatik kullanıcı için kuyruğu iptal eden bir düğme yok (Esc yalnız klavyede); başka bir yere dokunmak isteği değiştirir. Pencere yaklaşık 1 sn'dir (kamera geri çekilişi bitip kapı kapanana kadar); daha erken tıklamalar da kabul edilir, ama kamera hâlâ kapıya yakınken ışının vurduğu yer beklenenden farklı olabilir.
