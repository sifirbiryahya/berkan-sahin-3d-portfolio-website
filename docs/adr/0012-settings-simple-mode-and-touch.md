# ADR-0012: Ayarlar, basit mod, kadraj ve dokunma

- **Durum:** Kabul edildi (Aşama 9)

> Bu belge Aşama 9'un birkaç paketinin kararlarını toplar. Ayar kalıcılığı, kalite kilidi, basit mod ölçütleri ve çıkış kuyruğu bölümlerini ilgili paketlerin sahipleri tamamlar. Aşağıdaki "Kadraj ve dokunma" bölümü P2 (kadraj) ve P3 (dokunma) paketlerine aittir.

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
