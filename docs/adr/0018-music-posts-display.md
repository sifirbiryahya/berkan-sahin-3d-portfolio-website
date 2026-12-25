# ADR-0018: Arka plan müziği, Paylaşımlar duvar ekranı, video paylaşımlar, CV indirme

- **Durum:** Kabul edildi (Aşama 11 revizyonu, 11N–11R).
- **Değiştirdiği kararlar:**
  - ADR-0012 ve PLAN.md §6'daki "sitede ses yok" kararı.
  - ADR-0015'te Paylaşımlar odası için verilen iki karar: araç çubuğundaki akış düğmeleri ve projeksiyonla gösterilen dikey akış.

> Sahibin isteği:
>
> - CV'yi indir çalışmıyor; elimdeki CV'yi indirsin.
> - Paylaşımlar'da "Akışa git", "Önceki/Sonraki yazı" ve "Yazıyı aç" olmasın, "Dışarı çık" kalsın.
> - Akış ev içiyle alakasız renklerde. Alan daha geniş olsun. Reels ya da gönderiler gibi alt alta aksın ve kapak fotoğrafı olsun; video paylaşırsam ilk kare ya da seçtiğim kapak görünsün.
> - Siteye müzik lazım. Açılınca `Sirens.mp3` çalsın; ayarlardan sesi kısılsın ya da kapatılsın.

## Karar 1: CV indirme

- `public/cv/berkan-sahin-cv.pdf` aslında 665 baytlık bir yer tutucuydu. Yerine sahibin gerçek CV'si (91 KB) aynı adla konuldu.
- `schema.test.ts` ve `e2e/room.spec.ts`, dosyanın 10 KB'tan büyük gerçek bir PDF olduğunu doğrular.
- Gezilebilir CV odası sayfanın içeriğini gizler. Bu yüzden odanın araç çubuğu PDF'i kendisi sunar:
  - `WalkableRoom.download` alanı, düz bir `<a download>` olarak gösterilir;
  - yalnızca CV odasında doludur.

## Karar 2: Paylaşımlar odasının araç çubuğu

- Odada yalnızca **Dışarı çık** ve **Sayfa görünümü** düğmeleri kalır.
- Sayfa görünümü, duvardaki resmin ekran okuyucu için metin karşılığıdır (WCAG 1.1.1). Bu yüzden kaldırılmadı.
- Akış düğmesiz kullanılır:
  - tekerlek ya da sürükleme ile kaydırılır;
  - Page Up / Page Down ile paylaşımlar arasında gezilir;
  - paylaşım tıklanınca ya da **Enter** ile açılır.
- Enter'ın davranışı nerede olunduğuna bağlıdır:
  - Kapının önünde çıkış yapar.
  - Odada başka bir yerde seçili paylaşımı açar.
  - Odak bir kontroldeyken hiçbir şey yapmaz.
- Seçim değiştikçe duyurulur (`feedItem`).
- Bir paylaşıma yürüme gerekmez: `goToScreen` değeri `null`'dır.

## Karar 3: Modern duvar ekranı ve gönderi tarzı akış

**Ekran**

- Paylaşımlar odasında projektör yoktur. Akış, ince siyah çerçeveli büyük bir ekranda gösterilir (`WallDisplay`, `ROOM_DISPLAY`).
- Ekranın konumu ve ölçüsü: arka duvarın sol yarısında, 4,0 × 2,28 m.
- Ekran görüntüsü ışıktan etkilenmez, opaktır ve hafifçe kısıktır (`brightness`).
- Ekran tanımı yeni bir alan alır: `look: "projection" | "display"`.
- Sol arka köşedeki saksı ekranın önüne düştüğü için bu odada konmaz.

**Kartlar**

- Akışın en-boy oranı 1,75'tir.
- Her paylaşım, görüntü yüksekliğinin %76'sı kadar yüksek bir karttır:
  - solda kartın yüksekliğini dolduran 4:3 kapak (kırpılarak);
  - sağda başlık, tarih ve özet.
- Başlıkla ilk kart en üstte birlikte tam sığar. Aşağıda bir sonraki kartın kenarı görünür.

**Kaydırma**

- Serbest kaydırma (tekerlek ya da sürükleme) 0,18 sn durunca en yakın durağa yumuşakça oturur (`snapScroll`, `settleFeedView`). Duraklar akışın tepesi ve her kartın kendisidir.
- Sürükleme sürerken oturma beklenir.
- Hareketi azalt açıkken yumuşatma olmaz.

**Renkler**

- Odanın sıcak tonları kullanılır: krem, ceviz, terakota.
- Her metin rengi AA kontrast testinden geçer.
- Ekran net kenarlıdır; kenarlar soluklaşmaz (`edgeFade: 0`).

## Karar 4: Video paylaşımlar

**İçerik modeli**

- Frontmatter'a isteğe bağlı `video: { src, label, captions? }` alanı eklendi; `cover` artık isteğe bağlıdır.
- İkisinden en az biri bulunmalıdır.
- Video `/videos/posts/` altında `.mp4` ya da `.webm` olur; altyazı aynı klasörde `.vtt` olur.
- Yükleyici her dosyanın `public/` altında var olduğunu denetler.

**Kapak ya da ilk kare**

- Kapak varsa her yerde o görünür. Yoksa videonun ilk karesi gösterilir:
  - Duvardaki akış: `captureVideoFrame` videoyu sessizce yükler, `firstFrameS` anına gider, kareyi bir canvas'a kopyalar ve videoyu bırakır. Hata, zaman aşımı ya da iptal durumunda düz blok kalır.
  - Sayfadaki kart: `#t=0.1` medya parçasıyla sessiz bir `<video>` (`aria-hidden`, sekme sırasında yok).
- Video paylaşımlarda ▶ işareti ve "Video" etiketi bulunur.

**Yazı sayfası**

- Tarayıcının kendi oynatıcısı kullanılır: `controls`, `preload="metadata"`, kendiliğinden başlamaz, `aria-label` ile adlandırılır.
- Altyazı verilmişse Türkçe `<track kind="captions">` eklenir. Altyazı içerikte isteğe bağlıdır; README önerir. jsx-a11y kuralı bu nedenle tek satırda kapatıldı.

## Karar 5: Arka plan müziği

- **Kaynak:** `MUSIC.src = /audio/song.mp3`, döngüde. Çalar (`MusicPlayer`) kök layout'ta durur; sayfa ve meydan geçişlerinde kesilmez.
- **Yükleme:** Ses nesnesi ancak çalması gerektiğinde oluşturulur (`preload="none"`). İlk HTML'e ve LCP'ye yük bindirmez.
- **Otomatik oynatma:** Tarayıcılar, kullanıcı sayfaya dokunmadan sesli oynatmaya izin vermez. Bu kural aşılmaz:
  1. İlk `play()` reddedilirse çalar ilk `pointerdown`, `keydown` ya da `touchend` olayını bekler.
  2. O olayda yeniden dener.
  3. Ses 1,5 sn'de açılır, 0,4 sn'de kapanır.
- **Hata:** Dosya çalınamazsa (`error`) site sessiz kalır ve yeniden denemez.
- **Ayarlar:**
  - `music: boolean` (varsayılan açık) ve `musicVolume: 0–100` (varsayılan 40) eklendi.
  - Zod ile alan alan doğrulanır. Sürüm değişmez: eski yük yeni alanların varsayılanlarını alır.
  - Kaydedilmiş ayar okunmadan müzik başlamaz. Böylece müziği kapatmış biri onun başladığını hiç duymaz.
- **Denetim (WCAG 1.4.2):**
  - Kendiliğinden başlayan ses hemen durdurulabilmelidir. Dişlinin yanında hızlı bir **Müziği kapat / Müziği aç** düğmesi vardır; adı basınca ne olacağını söyler.
  - Ayarlar panelinde "Müzik" anahtarı ve "Müzik sesi" kaydırıcısı bulunur (yerel `range`, `aria-valuetext="%40"`).
- **Müziğin sustuğu durumlar:**
  - Bir yazının videosu oynarken (`useMusicStore.duck`).
  - Sekme gizliyken.
- **Testler:** e2e `--mute-audio` ile çalışır.
- **Lisans:** Parça Ludwig Göransson'un "Sirens" adlı eseridir (The Odyssey film müziği). Telifli bir eserdir ve kullanım izni doğrulanmadı.
  - Dosya bu yüzden git'e eklenmez (`.gitignore`); yalnızca yerelde çalar.
  - Yayından önce lisans alınmalı ya da parça telifsiz bir parçayla değiştirilmelidir (`public/audio/LICENSES.md`).
  - Dosya yoksa site sessizdir.
  - **Ek (2026-12-25):** Sahip parçayı değiştirdi; "Sirens" kaldırıldı, dosyanın adı `song.mp3`. Yeni parçanın kaynağı ve lisansı doğrulanana kadar aynı kural geçerlidir. Derleme sırasında dosya yoksa (`next.config.ts`, `MUSIC_MISSING`) müzik düğmesi ve ayarları hiç gösterilmez, dosya da istenmez; dosya eklenip site yeniden derlenince geri gelirler.

## Sonuçlar

- Bağımlılık eklenmedi. Yalnızca yerel `HTMLAudioElement` ve `HTMLVideoElement` kullanıldı.
- Akış dokusu 2048 px genişliğindedir, belge projeksiyonuyla aynı bütçededir. Kapak ve ilk kare görüntüleri GPU'da değil sayfa belleğinde tutulur.
- Ev içlerinin modern eşyalarla yenilenmesi ayrı bir iştir; bu kaydın kapsamı dışındadır.

## Ek (2026-11-15): Sabitlenen paylaşımlar ve paylaşım içi galeri

> Sahibin isteği: yayın duyurusu her zaman en üstte dursun; iki fotoğraflı bir paylaşım yapabileyim.

**Sabitleme**

- Frontmatter'a `pinned: boolean` (varsayılan `false`) eklendi.
- `loadPosts` sıralaması: önce sabitlenenler, sonra tarih (yeniden eskiye), en son slug.
- Paylaşımlar sayfası, duvardaki akış (`postsFeed`) ve önceki/sonraki bağlantıları (`findAdjacentPosts`) bu sırayı olduğu gibi kullanır; ayrı bir değişiklik gerekmedi.
- Kartta "sabit" rozeti yoktur.

**Galeri**

- **Şema:** İsteğe bağlı `gallery: [{ src, alt }]`. Her öğe kapakla aynı kuralları taşır: `/images/posts/` ile başlar, `..` içermez, `alt` boş olamaz. En çok `POST_LIMITS.galleryMax` (8) fotoğraf; boş liste geçersizdir.
- **Dosya denetimi:** `loadPostFile` her galeri dosyasının `public/` altında var olduğunu kapak ve video gibi denetler. Eksik dosya, dosya adı ve alanla (`gallery[1].src`) hata verir ve derlemeyi durdurur.
- **Gösterim:** Yeni `PostGallery` bileşeni yazı sayfasında kapağın ya da videonun altında, metnin üstünde etiketli bir `<ul>` içinde `<figure>` ve `next/image` ile fotoğrafları gösterir. Fotoğraflar lazy yüklenir; en büyük içerik yine kapaktır. Boyut ve `sizes` değerleri `src/config/posts.ts` içindedir.
- **Değişmeyenler:** Kart ve duvardaki akış yalnızca kapağı gösterir.
- **Ek kurallar:** Kapak ve galeri fotoğrafı yalnızca `.jpg`, `.jpeg`, `.png`, `.webp` ya da `.avif` olabilir (`POST_IMAGE_EXTENSIONS`). SVG kabul edilmez, çünkü optimize edilmeden sunulur. Aynı fotoğraf bir galeride iki kez yer alamaz. Liste `role="list"` taşır, çünkü Safari madde işareti kaldırılmış `<ul>` öğesini liste olarak okumaz.

**Video içeriği denetimi**

- **Sorun:** İlk gerçek video WebM (VP9 ve Vorbis) olduğu hâlde `.mp4` adıyla gelmişti. Chromium dosyanın içine bakıp oynattığı için testler geçti. Safari ise Vorbis oynatmaz ve bildirilen türe güvenir.
- **Denetim:** `loadPostFile` artık videonun ilk baytlarını okur (`POST_VIDEO_SIGNATURES`): `.mp4` dosyasında 4. bayttan itibaren `ftyp`, `.webm` dosyasında `1A 45 DF A3` olmalıdır. Uyuşmazsa derleme dosya adıyla durur.
- **Dönüştürme:** Video H.264 ve AAC olarak yeniden kodlandı, `+faststart` ile 8.1 MB'a indi (25 sn, 1152×720, 60 fps). Yeni bağımlılık eklenmedi. Sahibin makinesindeki bir ffmpeg kullanıldı; Vorbis sesi Chromium'un WebAudio'suyla çözüldü.
- **Altyazı:** Klipte oyun sesleri ve bir spiker cümlesi vardır. WCAG 1.2.2 (A) gereği Türkçe `.vtt` altyazısı eklendi; ses etiketleri ve spiker cümlesini içerir. Yazının gövdesi videoda olanı kısaca anlatır (1.2.3).
- **Kapak ve yükleme:** Kapak videodan alınmış bir karedir. Kapak varken kart `<video>` yerine resim gösterir. Yazı sayfasındaki video `preload="none"` ile açılır, bu yüzden Oynat'a basılana kadar videodan tek bayt inmez. Ölçüm: kapaksız hâlde `#t=0.1` parçası, `preload="metadata"` olsa bile, kartta ve sayfada yaklaşık 1.1 MB'ı önceden indiriyordu. Kapaksız video paylaşımları için ilk kare davranışı aynen duruyor.
- **Önbellek:** `/videos/:path*` için bir haftalık `Cache-Control` eklendi (`/audio` ile aynı). Bu yüzden değişen bir video yeni bir dosya adıyla yayımlanmalıdır.

## Ek (2026-12-24): Müzik ilk dokunuştan önce indirilmez (Aşama 19)

- **Sorun:** Tarayıcı ilk `play()` çağrısını reddetse de dosyayı (3,8 MB) indirmeye başlıyordu.
- **Karar:** Sayfa henüz etkinleştirilmemişse (`navigator.userActivation.hasBeenActive`) ses nesnesi hiç oluşturulmaz ve istek yapılmaz; ilk tıklama, dokunuş ya da tuş beklenir. API'nin olmadığı tarayıcıda da ilk hareket beklenir. Karar 5'teki "ilk `play()` reddedilirse" yolu yedek olarak durur.
- **Sonuçlar:** Müzik hiçbir tarayıcıda dokunuştan önce başlamaz. Müziği kapatmış biri dosyayı hiç indirmez. Dosyanın eksik olduğu ve ses seviyesinin cihazda sabit olduğu (iOS) da ancak ilk hareketten sonra anlaşılır; düğme o ana kadar görünür.
