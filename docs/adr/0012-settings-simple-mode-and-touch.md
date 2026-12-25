# ADR-0012: Ayarlar, basit mod, kadraj ve dokunma

- **Durum:** Kabul edildi (Aşama 9)

> Aşama 9 kararları: ayar kalıcılığı, hareket tercihi, kalite kilidi, basit mod, panel ve yerleşim, kadraj ve dokunma. Çıkış kuyruğu ADR-0010/0003'te.

## Bağlam

Aşama 9, meydanı telefonda, tablette ve klavyeyle kullanılabilir kılar, ziyaretçiye kontrol verir (Ayarlar, basit mod) ve Aşama 8'den devreden iki işi kapatır: çıkış kuyruğunda düşen yürüme tıklamaları ve dar ekran kadrajı. Kararlar dört başlıkta toplanır; kadraj ve dokunma ayrıntıları aşağıdaki kendi bölümündedir.

## Ayar kalıcılığı

- Ayarlar `localStorage` anahtarı `berkan-portfolio:settings` altında tek bir JSON'dur; anahtar sabittir, **sürüm** yalnız yükte (`{ version, settings }`) tutulur (`config/settings.ts` `SETTINGS_STORAGE`); sürümü uyuşmayan yük yok sayılır ve varsayılanlar geçerli olur. Okuma **Zod ile alan alan** doğrulanır (`lib/settingsStorage.ts`): geçersiz ya da eski bir alan yalnız kendi varsayılanına düşer, diğerleri korunur. Okuma ve yazma `try/catch` içindedir (gizli mod, kapalı depolama, `window.localStorage`'ın kendisinin hata atması); depolama yoksa ayarlar oturum boyunca bellekte yaşar.
- Alanlar: `quality` (`auto|low|medium|high`), `motion` (`system|reduce`), `mode` (`auto|simple|3d`), `hints`. Ses seçeneği yoktur: sitede ses yok (ADR-0018 ile değişti: arka plan müziği, `music` ve `musicVolume` ayarları). Kişisel veri saklanmaz; panel bunu söyler.
- **Hydration:** ilk render her zaman varsayılanlarla yapılır; `SettingsProvider` ayarları bir efektte yükler (`store/settings.ts` `hydrate()`, tek seferlik). Sonuç: kaydedilmiş "hareketi azalt" ilk karede bir an gecikebilir. Satır içi betik bunu giderirdi ama bekleyen CSP işiyle (Aşama 10) çakışır; bilinçli olarak yapılmadı. Olay işleyicileri ve efektler hydrate öncesi gerçek değeri `currentSettings()` ile okur.

## Hareketi azalt: tek kaynak

`lib/motionPreference.ts` (`resolveReducedMotion({os, setting})`) işletim sistemi tercihi ile ayarı birleştirir; `useMotionPreference()` bunu React'e verir. Tüketiciler: `PageFade`, `LoadingOverlay`, `MotionConfig` (`SettingsProvider`), `lib/reducedMotion.ts` (`prefersReducedMotion()` imzası aynı, ayarı da hesaba katar) ve 3D tarafı (`three/core/useReducedMotion.ts` artık yalnız bu hook'un yeniden dışa aktarımıdır; `src/three` içinde medya sorgusunu doğrudan okuyan yer kalmadığını bir test denetler). CSS için `<html data-motion="reduce">` işaretlenir ve `globals.css`'teki `prefers-reduced-motion` bloğu bu öznitelik için yansıtılır (bir test iki bloğun aynı kaldığını denetler).

## Kalite: elle seçim ve kilit

Saf `qualityPlan({setting, override, touch})` (`config/quality.ts`) başlangıç katmanını ve kuralları verir. Öncelik: **`?quality=` URL parametresi > elle ayar > cihaz varsayılanı** (dokunmatik: düşük, diğerleri: orta).

- `auto`: Aşama 8'deki davranış (PerformanceMonitor adım yukarı/aşağı, `onFallback`). URL parametresi yalnız adım yukarıyı kapatır.
- Elle katman (`low|medium|high`): sahne **kilitlenir**; `QualityGuard` hiç bağlanmaz (adım yukarı, aşağı ve geri dönüş yok). Elle seçim `canReachHighTier` denetimini atlar (ziyaretçinin kendi kararı, URL parametresi gibi).
- Sahne çalışırken değişiklik canlı uygulanır ve oturum için `?quality=`'ın yerini alır (aksi halde panel işe yaramıyormuş gibi görünürdü). `auto`'ya dönmek mevcut katmanı korur ve kontrolü kare hızına geri verir.
- **Kuruluma bağlı parçalar** (yaprak payı, normal map dosyaları, bulut sayısı, anisotropy): kilitli katman değişince dünya, **yeni katmanın anahtarıyla arka planda aşamalı kurulur** (`useResourceTier`, `useDeferredValue`); React eski dünyayı yeni hazır olana dek gösterir ve tek karede değiştirir. Yükleme ekranı çıkmaz ve `status` "ready" kalır (yeniden "loading"e dönmek `ReadySignal`'i, etiketleri, `WalkStatus`'u ve post-FX ömrünü bozardı). Dokular referans sayımlıdır: eski kurulum serbest kalırken yeni kurulumun kullandığı doku silinmez. `auto` ve URL parametresi hiç yeniden kurulum yapmaz, bu yüzden kare hızı dalgalanması dünyayı yerinden oynatmaz.
- **Kenar yumuşatma** (antialias) mevcut bağlamda değişemez: yalnız bağlam oluşurken seçilir. Düşük katmanda açılıp sonra "Orta" seçilirse MSAA bir sonraki yüklemeye kalır; `high` katman kendi composer çoklu örneklemesini kullanır. Panel bunu `QUALITY_NEXT_LOAD_NOTE` ile söyler.
- **Deniz:** `low` katman daha ucuz bir fragment kullanır (`SEA_VARIANT_BY_TIER`: gürültülü köpük döngüleri yerine tek düz kıyı bandı; palet, Fresnel, güneş parıltısı ve ufuk koyulaşması aynı). Bu varyant canlı katmanı izler; otomatik adım aşağıda da devreye girer (bir ek program derlemesi). Bu GPU'da fark ölçü gürültüsü içinde kaldı; kazanç zayıf GPU'lar için beklenir.

## Basit mod

- Saf `shouldStartSimple`/`simpleModeReason` (`lib/simpleMode.ts`), karar sırası: `mode = "simple"` her zaman basit; `mode = "3d"` buluşsal kuralları ezer ama **WebGL2 yoksa** sahne çalışamayacağı için yine "unsupported"; `auto`: WebGL2 yok → "unsupported", `navigator.deviceMemory ≤ 2` ya da `navigator.connection.saveData` → "device".
- Basit mod `SceneStatus "unsupported"` yolunu **yeniden kullanır** (`store/scene.ts` `simpleReason: "unsupported" | "setting" | "device" | null`, `setSimple`, `leaveSimple`): tuval hiç bağlanmaz ve three chunk'ı hiç istenmez (`e2e/settings.spec.ts` doğrular). "Meydana Dön" basit modda düz bağlantıdır ve three'yi önceden yüklemez (`currentSceneLife`, `preloadScene`). Karar `components/scene/simpleDecision.ts` içindedir.
- **Çalışan sahnede basit mod açılırsa tuval silinmez.** Silinen bir tuval WebGL bağlamını serbest bırakamaz (three r182'nin modül düzeyindeki `DFG_LUT` dokusu her çizicinin bağlamını `dispose` dinleyicisinde tutar): her açıp kapama bir bağlam sızdırırdı. Bu yüzden `store/scene.ts` `setSimple` sahne "ready" iken `retained` işaretler; `SceneHost` tuvali aynı durumda tutar (iç sayfalardaki gibi: `frameloop` "never", görünmez, `inert`, `aria-hidden`; `active` yerine `sceneActive = active && !simple`), PostFX kompozitörü `active` düşünce kalkar. `leaveSimple` tuvali "ready"ye geri alır: yeni bağlam, yeni yükleme yok. Oturum basit modda **başlarsa** tuval hiç kurulmaz ve three chunk'ı hiç istenmez; yüklenmekte olan bir sahnede basit mod açılırsa eskisi gibi tuval kaldırılır (kalan sınır: o durumda bağlam sızabilir). Devam eden yürüyüş iptal edilir. `e2e/settings-scene.spec.ts` dört turda tuval ve bağlam sayısının sabit kaldığını doğrular.
- **Doku önyüklemesi** sunucu HTML'inde değil, karar 3D olunca istemciden yapılır (`preloadTextures.ts`): basit mod ziyaretçisi 5 dokuyu boşuna indirmez.
- Metin: `unsupported` "3D meydan açılamadı" (gerçek başarısızlık), `setting` ve `device` nötr bir basit mod metni gösterir. `SimpleMenu` beş düz `<Link>` kartıdır (dört ev + Ana Sayfa) ve görünür bir "3D'yi aç" düğmesi içerir; düğme `mode: "3d"` yazar ve sahneyi yükler. Ayarlar'daki "Basit mod" anahtarı cihazın otomatik seçtiği durumu da açık gösterir; kapatmak `auto` yazar (auto yine basit seçecekse `3d`).

## Ayarlar paneli ve yerleşim

- ⚙ düğmesi `aria-pressed` ve `aria-haspopup="dialog"` taşır. Meydanda sağ üstte sabit 44 px dairedir (`top-4 right-4`, `sm`'den itibaren `top-6 right-6`, safe-area payıyla); iç sayfa kabuğunda da sağ üsttedir. Başlık paneli dar ekranda ⚙'nin altına girmez; "Vazgeç" düğmesi her genişlikte ⚙'nin altındadır.
- Panel `role="dialog"` `aria-modal`, taşınmış (portal), odak tuzaklı (`lib/focusTrap.ts`), Esc/Kapat/arka plan ile kapanır, kapanınca odak ⚙'ye döner; açıkken arka sayfa `inert`'tir. Esc `stopPropagation` yapar: açık panel bir yürüyüşü iptal etmez.
- **Yükleme ekranı ilk boyama:** `SceneHost` `/` için yükleme ekranını sunucuda çizer (durum "unloaded"); sayfa içeriği JavaScript `inert` koyana dek yalnız CSS ile gizlenir (`body:has([data-loading-overlay][data-shown="true"]) [data-page-content]`); JavaScript kapalıysa `<noscript><style>` ikisini de kapatır. Bedel: basit mod ya da WebGL'siz ziyaretçi yükleme ekranını kısa süre görür ve o solarak kapanır.
- **Panel açıkken sahne durur:** `SettingsPanel` `store/scene` `paused` bayrağını koyar; `SceneRoot` `frameloop`u "never" yapar (`QualityGuard` da kalkar, duraklama düşük kare sayılmaz), sahne kabı `inert` olur. Kapanınca devam eder. Kare sayaçları (üçgen sayısı vb.) yalnız kare başına yazıldığı için panel açıkken güncellenmez. Panel, yükleme ekranı sayfayı tutarken kapanırsa odağı ⚙'ye hemen veremez; `pageInert.focusWhenPageFree` sayfa serbest kalınca (odak hâlâ `<body>`'de ise) verir.
- **Yükleme ekranı başarısızlık yolu:** betik parçaları hiç gelmezse (engellenmiş ya da hatalı) ekran sonsuza dek kalmasın diye yalnız CSS'ten bir zamanlayıcı vardır (`--loading-give-up`, `config/scene.ts` `LOADING_GIVE_UP_S` = 30 s, `<html>` üzerinde): süre dolunca ekran gizlenir, sayfa içeriği görünür olur. `LoadingOverlay` hidrasyonda `data-js` koyar; kurallar `:not([data-js])` ile yalnız hidrasyon öncesine uygulanır. ⚙ yalnız betikle çalışır: `data-js-only` ile hidrasyon öncesi ve `<noscript>`'te gizlenir.
- **Skip link'ler:** `/` üzerinde ikinci durak "3D meydanı atla → menüye geç" (`SQUARE_MENU_ID = "meydan-menusu"`, hem `SquareMenu` hem `SimpleMenu` `<nav>`'ında); etiketli "Meydan" bölgesi (`SQUARE_REGION_ID`) `sr-only` metin karşılığı taşır, tuval `aria-hidden` kalır.
- **Yerleşim:** `--breakpoint-md: 48rem` (tablet); mobil alt tab bar ve tek kolon, `md`–`lg` iki kolonlu paneller (`/cv`) ve alt bar, `lg` ve üstü kenar çubuğu. `viewport-fit: cover` (kullanıcı yakınlaştırması kilitlenmez), `env(safe-area-inset-*)`, içerik `min-h-svh`, sabit katmanlar `dvh`. İç sayfa arka planı dikey ekranda her odanın ışıklı penceresine ortalanır (`INTERIOR_BACKDROP_FOCUS_PERCENT`), `sizes="(orientation: portrait) 178vh, 100vw"`.
- Bilinen davranış: uygulama içi (client) gezinmeden sonra tarayıcı eski sayfadaki yerini korur; bir sonraki Tab içerikte devam eder, atla bağlantısı bir Shift+Tab uzaklıktadır. Kapı geçişi ve basit modun "3D'yi aç" yolu ise odağı açıkça `<main>`'e taşır.

## Çıkış kuyruğu

Durum makinesi değişikliği ADR-0010 "Ek (Aşama 9): çıkış kuyruğu" ve ADR-0003'te kayıtlıdır (`queued` alanı, `QUEUE_REQUEST`, `SEQUENCE_DONE`'da devir; faz ve kapı koreografisi değişmez).

## Kadraj ve dokunma

### Sorun

Sabit dikey görüş açısı (48°) dar/dikey ekranda yanları keser: 390×844'te CV ve İletişim evleri kadraj dışındaydı (eski çözüm: mesafeyi en çok 3,1 katına çıkaran `portraitScaleMax`, 390×844'te yetmiyordu). Karakter küçük ekranda birkaç on pikseldi. Etiketler birbirine ve alt çubuğa/başlık panelinin altına girebiliyordu. Dokunmada `touch-action` yoktu, ikinci parmağın kalkışı ilk dokunuşun kaydını siliyor, uzun basış hiçbir şey yapmıyor, sıkıştırma yakınlaştırması yoktu.

### Kadraj: dört ev her ekranda

Basit bir kapalı form (`s = (xHalf + pad) / (tan(fov/2)·aspect·zoom)`) denendi ve bırakıldı: evler kameraya 25–45 m uzaklıktadır, yörünge mesafesi ise karakterin ayağına ölçülür; düz bir görüş modeli geniş ekranda gereksiz uzaklaşır, ayrıca bakış noktasının doğuya kayması (`lookAtOffset.x`) simetriyi bozar. Bunun yerine `camera/framing.ts`:

- Dört evin kutusu (ayak izi köşeleri yerde ve çatı yüksekliğinde + bayrak/etiket payı `CAMERA.fit.roofHeadroomM`) **gerçek kamera duruşuyla** (`writeRigPose` + `lookAt`) izdüşürülür; bütün noktalar `|x| ≤ 1 − marginX`, `−1 + marginBottom ≤ y ≤ 1 − marginTop` içinde olmalıdır (`framesHouses`).
- Kamera mesafesi `zoom × fitScale(aspect)`; `fitScale`, varsayılan zoom için bu koşulu sağlayan **en küçük** katsayıdır, `CAMERA.fit.minScale`..`maxScale` arasında, ikili aramayla bulunur (`solveFitScale`, 22 yineleme). Kamera doğuş noktasındaki (`SPAWN_POINT`) karakteri izler; çözüm o nokta için yapılır (karakter yürüyünce kamera onu izler, evler kadrajdan çıkıp girebilir; bu bir takip kamerasının doğasıdır).
- Çözüm aspect değiştikçe bir kez hesaplanır, aynı aspect'te önbellekten gelir (`fitScaleForAspect`, `CAMERA.fit.aspectEpsilon`). Kare başına tahsis yoktur.
- Kullanıcı zoom'u (tekerlek/sıkıştırma) bu katsayıyla **çarpılan** `CAMERA.distance` içindeki değerdir: `probe.zoom` her zaman `[min, max]` içindedir, dar ekranda gerçek mesafe `zoom × fitScale`'dir. Yükseklik açısı yalnız zoom'a (ve dikey karışıma) bağlıdır, mesafe katsayısına değil. Portrede sığdırmanın altına inme ayrıca engellenmedi: ziyaretçi yakınlaştırırsa kenardaki evlerin kesilmesi bilinçli seçimdir (yakınlaştırmanın amacı karakteri büyütmektir).
- Dikey ↔ yatay dönüş: ham `size.width/size.height` yerine `CAMERA.smoothing.aspect` ile sönümlenen aspect kullanılır (kare hızından bağımsız `damp`); reduced-motion'da ve ilk karede anında. Elevasyon karışımı, ileri bakış ve doğuya kayma da aynı yumuşatılmış aspect'i kullandığı için tüm duruş birlikte kayar.
- Değerler: `distance.default` 24 → **23,5** (16:9'da dört evin sığdığı mesafe; `fitScale(16:9) ≈ 1`), `min` 14 → 12, `lookAtOffset.x` 7 → **4** (yatay kapsamı dengeler: 7 m'de CV 1440×900'de kesiliyordu), `fit.marginX 0.02 / marginTop 0.05 / marginBottom 0.1`, `portraitScaleMax` kaldırıldı.
- Ölçülen `fitScale` (varsayılan zoom 23,5): 360×800 → 5,1; 390×844 → 5,0; 393×727 → 4,3; 768×1024 → 3,1; 1024×768 → 1,7; 1440×900 → 1,14; 1280×720 / 1440×810 / 1920×1080 → ≈ 1,0; 2560×1080 → 0,8 (alt sınır).
- **Karakter oranı.** Dört evin tümü kadrajda kalırken karakter ekran yüksekliğinin 16:9'da ≈ %11,1'i, 1440×900'de (16:10) ≈ %9,7'sidir. İstenen %12–13'e **ulaşılamaz**: en kısıtlı iki ev (İletişim sağda kameraya en yakın ve karakterle aynı derinlikte; CV solda) yatay kapsamı belirler, derinlikte ayrım yoktur; kameranın yüksekliği, ileri bakışı, görüş açısı ya da yanal kaydırması bu oranı ≤ ~%0,5 oynatır (yatayda gereken genişlik `tan(fov/2)·aspect·derinlik` çarpımıdır, görüş açısı bu çarpımı değiştirmez). Daha büyük bir karakter için ya evlerin biraz kırpılmasına izin verilmeli (`fit.marginX` negatif) ya da yerleşim (İletişim evinin x'i) değişmeli; bu aşamanın kapsamı dışında. Portrede karakter 390×844'te yaklaşık 22 px'tir (%2,6): işaretçi bunun içindir.

### Karakter işaretçisi (beacon)

`character/CharacterBeacon.tsx`: karakter ekranda `CHARACTER.beacon.showBelowPx` (64 px) altındaysa, ekran-sabit boyutlu halka (yarıçap 30 px) ve aşağı bakan şevron çizilir; `fadePx` (24) boyunca belirir. Piksel biriminde kurulur, karakterin derinliğindeki `metresPerPixel` ile ölçeklenir ve kameraya bakar; `depthTest` kapalıdır (karakter evin arkasında kalabilir). Reduced-motion'da nabız yoktur (`beaconPulse`). Matematik `character/beaconMath.ts`'te saf ve testli.

### Etiketler

`lib/labelLayout.ts` `placePlaque`: her etiket evinin üstünde başlar; güvenli alana (`env(safe-area-inset-*)` + `labels.edgeMarginPx`), daha önce yerleşen etiketlere ve sayfanın sahneyi örten parçalarına (başlık paneli, ⚙, alt çubuk: `INTERACTION.labels.obstacleSelectors`, yerleşim değişince ölçülür, kare başına DOM okunmaz) `labels.gapPx` boşlukla yerleşir. Boş değilse her engelin kenarları aday koordinat olur (yukarı/aşağı/yan), en yakın boş yer seçilir; hiçbiri yoksa güvenli alana sıkıştırılmış ilk yerde kalır. Tahsissiz (düz `Float64Array`). `LabelProjector` artık ekrana sıkıştırmaz, ham izdüşümü yayımlar.

### Test için kadraja bağımsız koordinatlar

`config/world.ts` `GROUND_SAMPLES` (`plazaEast`, `plazaWest`): adlandırılmış zemin noktaları. Probe `groundScreen`, `houseScreen` (merkez + `left/top/right/bottom` kutusu), `characterScreen` ve `framing` yayımlar. e2e özellikleri sabit piksel yerine bunları kullanır (`helpers.groundPoint`). Birim test (`groundSamples.test.ts`) noktaların engelsiz olduğunu ve belirli ekranlarda alt çubuğun/başlığın dışında kaldığını denetler.

### Dokunma

- Sahne kabında (`SceneHost`) `touch-action: none`, `overscroll-behavior: none`, `user-select: none`, `-webkit-tap-highlight-color: transparent`, `-webkit-touch-callout: none`: yalnız canvas alanı; sayfa metni yakınlaştırması kısıtlanmaz, `maximum-scale` yoktur. Çift dokunma sayfayı büyütmez (`touch-action`). Etiketler (`touch-none`) de aynı şekilde: üstünde başlayan bir sıkıştırma sayfayı büyütmez (kamera yakınlaştırması yalnız canvas üzerinde başlayan temasla çalışır; etiket bir bağlantıdır ve dokunmayı kendisi alır).
- **Yakınlaştırma tek yerde:** `camera/zoomControl.ts` `ZoomControl` (saf): tekerlek (birikimli çentik) ve iki parmak aynı `goal`'ı sürer; sınırlar `CAMERA.distance`. Sıkıştırma: `zoom = başlangıç zoom'u × başlangıç aralığı / aralık`, başlangıç aralığı `CAMERA.pinch.minStartDistancePx` altına inmez. Yalnız dokunma/kalem; fare katılmaz. Ctrl+tekerlek (tarayıcı sayfa yakınlaştırması) serbest kalır.
- **`PointerInput` düzeltmeleri:** `input/tap.ts` `TapTracker` aktif işaretçileri izler. İkinci parmak inince iki dokunuş da bozulur (sıkıştırma) ve bozulma **tüm parmaklar kalkana** dek sürer; eski hata (`pointerup` önce `down = null` yapıyordu, ikinci parmağın kalkışı ilk dokunuşun kaydını siliyordu) böylece kalktı. Uzun basış: yerinde duran (≤ `maxMovePx`) ve ≤ `INTERACTION.tap.longPressMaxMs` (700 ms) süren temas da hedef seçer (`classifyContact`). Tarayıcının uzun-basış menüsü (`contextmenu`) dokunmada hâlâ engelli ve komut tekrarlamaz. Fare davranışı değişmedi (süre sınırsız, ≤ 12 px).

### Ok tuşları

"Meydandaki evler" bölgesinde (`HouseLabels`): ←/→ etiketler arasında batıdan doğuya (CV, Hakkımda, Paylaşımlar, İletişim: ev x konumuna göre; Tab sırası DOM sırası olarak kalır), Home/End uçlara; uçta durur (sarmaz). Alt/Ctrl/Meta/Shift ile birlikte tarayıcıya bırakılır. Enter mevcut davranışla karakteri yürütür, Esc yürüyüşü iptal eder (`WalkStatus`). Yönerge `INTERACTION_TEXT.labelsKeys`, bölgede `sr-only` paragraf ve `aria-describedby`. Dinleyici JSX prop'u değil bölgeye `addEventListener` ile bağlıdır (landmark etkileşimli öğe değildir; jsx-a11y).

### Vazgeç düğmesi

Meydandaki ⚙ (44 px, `top-4`/`sm:top-6`, sağ üst) ile çakışmaması için `WalkStatus`'un "Vazgeç" düğmesi her genişlikte ⚙'nin altındadır: telefonda başlık panelinin altında (`top-28`, ≥ 7 rem), `sm`'den itibaren ⚙'nin hemen altında (≥ 5,25 rem); ikisi de `--safe-top`/`--safe-right` ile.

### Sonuçlar ve sınırlar

- Karakter oranı hedefi (%12–13) dört ev kadrajda kalırken ulaşılamaz (yukarıda); telefonda karakter küçüktür, işaretçi telafi eder.
- Portrede `fitScale` 5'e varır (mesafe ~100 m): gökyüzü ve sis yoğunluğu (`fogExp2` 0,0008) bu mesafede hâlâ ihmal edilebilir (≈ %0,6), `CAMERA.far` 900.
- Tek bir yörünge mesafesi kullanıldığı için ekran şekli değişince kamera hareket eder (yumuşatılır); reduced-motion'da anında.

### Ek: çok dar ve büyük yazılı ekranlar (Aşama 20, 2026-12-25)

- Meydanın alt çubuğu ve yüzen düğmeler, pencere boyunda bir kutuyu ölçen **kapsayıcı sorgularına** bağlıdır (`globals.css`: `bar-*`, `icon-buttons`, `tight`, `low-screen`). Medya sorgusu büyütülmüş yazıyı görmez, kapsayıcı sorgusu `rem` ile görür (WCAG 1.4.4).
- Yer daralınca sırasıyla etiketler küçülür, yalnız simgeler kalır (adları ekran okuyucuya kalır), balon oyununun paneli tek satıra iner ve oyun sırasında ad kartı gizlenir.
- **"Hareketi azalt"** süren bir harekete de hemen uygulanır (`finishMotion`, `stepActivity`): yürüyüş hedefinde biter, oturma ve binme yerinde tamamlanır. Kapı geçişinin perde süreleri geçiş başlarken okunur ve o geçiş için değişmez.
