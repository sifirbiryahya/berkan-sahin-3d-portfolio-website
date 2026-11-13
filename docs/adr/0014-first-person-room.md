# ADR-0014: Birinci şahıs oda ve duvara yansıyan tam CV

- **Durum:** Kabul edildi (Aşama 10 revizyonu, 10D); Karar 4'ün "panel yok" kuralı İletişim odası için ADR-0015 ile değişti (form penceresi); Karar 2'deki "pointer lock yok" ve fareyle tıklayıp yürüme ADR-0017 ile değişti (fare kilitlenip oyundaki gibi bakar, fare yürütmez)
- **Değiştirdiği:** ADR-0013'ün 4. (kabuk), 5. (kamera, hareket, girdi), 6. (perde ve panel), 7. (erişilebilirlik) ve 8. (perdede iletişim yok) kararlarının ilgili kısımları. ADR-0013'ün geri kalanı (aynı tuval, oda makinesi, URL, yedekler, önbellek, ışık) geçerlidir.

> Sahibin isteği: CV odası yukarıdan bakan bir oyuncak ev değil, birinci şahıs görünümde gezilen bir oda olsun; WASD ile yürünsün; projektör CV'yi duvara yansıtsın ve CV tıklamadan, kaydırmadan, bütünüyle duvarda okunsun.

## Bağlam

Aşama 10'da oda, ön tarafı açık ve tavansız bir kutuydu. Kamera yukarıdan bakıyor, hareket tıkla-yürü ile yapılıyordu. Duvardaki perde yalnız üç satırlık bir özet gösteriyordu. Tam CV, perdenin önünde açılan 2D bir modal panelde okunuyordu. Bu revizyonda sahibin verdiği kararlar şunlardır: bakış sürükleyerek değiştirilir (pointer lock yok); dokunmatikte sürükleyerek bakılır ve dokunarak yürünür; iletişim bilgileri projeksiyonda yer alır; panel kaldırılır.

## Karar 1: Kapalı oda

- Gezilebilir odanın kabuğu artık tavanı ve kirişleri içerir; ayrıca kapalı ahşap bir kapısı olan bir **ön duvar** eklenir (`ShellOptions.front`, `walkShell`). Ön duvar, preset duvarlarından biri değildir (`Wall` tipine "front" eklenmedi): çevrimdışı oda görselleri o duvarın yerinden içeri baktığı için onu hiç kurmaz, görseller değişmez.
- Projeksiyonun düştüğü arka duvar aralığında lambri ve dikme kurulmaz (`ShellOptions.plainSpans`): resim düz sıvaya düşer, süpürgelik ise devam eder.
- Projektör tavana asılır (`projector.mount: "ceiling"`). Bu hâliyle zeminde engel sayılmaz (`isStanding`). Aşama 10'daki "alçak projektör" sapmasının gerekçesi (yukarıdan bakan kamerayı kapatması) ortadan kalktı.
- Yürüme alanı ön duvardan da diğer duvarlar kadar içeride biter. Çıkış bölgesi kapının önüdür.

## Karar 2: Birinci şahıs kamera ve girdi

- **Kamera ziyaretçinin gözüdür** (`RoomFpsCameraRig`). Karakter yerinde kalır ama gizlidir: konum, yol yürüyüşü, bölgeler ve ızgara aynı `PlayerSim` üzerinden çalışmaya devam eder. Göz yüksekliği, FOV ve near `ROOM_FPS`'te tanımlıdır. Oda kapanınca kamera meydanın değerlerine döner. Menünün örtmediği alana ortalama (view offset) aynen korunur.
- **Klavye** (`RoomKeyboardInput`): W A S D ile ↑ ↓ yürütür, ← → döndürür. Tuşlar `KeyboardEvent.code` ile, yani klavyedeki yerleriyle okunur; Türkçe ve diğer düzenler aynı çalışır. Tuşlar şu durumlarda yok sayılır: metin alanında, Ctrl/Alt/Meta basılıyken, sahne dinlenirken (ayarlar penceresi açıkken) ve oda komut almıyorken. Yürüme hızlanıp yavaşlar ve ızgaranın duvarları ve eşyaları boyunca eksen eksen kayar (`stepFloorWalk`, saf ve birim testli). Klavyeyle yürümeye başlamak, süren bir yol yürüyüşünü durdurur.
- **İşaretçi** (`RoomPointerInput`): basılı tutup sürüklemek bakışı döndürür (fare ve parmak için ayrı hassasiyet; eğim sınırlıdır). Sürüklemeden yapılan tık ya da dokunuş yine yol bulup oraya yürütür; projeksiyona yapılan tık okuma noktasına götürür. Pointer lock kullanılmadı: imleç serbest kalır, araç çubuğu ve menü her an tıklanabilir. Tutam (pinch) yakınlaştırma odada yoktur.
- Bakış, bir yol yürüyüşünde (dokunuş, araç çubuğu) yürüme yönüne yumuşakça döner. Yürüyüşün sonunda hedefin yönüne döner ve bu dönüşü tamamlar. Ziyaretçi sürüklediği ya da bir tuşa bastığı anda bakış yeniden onundur. Odaya girişin sonunda bakış projeksiyona döner: CV, oda açılır açılmaz ekrandadır.
- Probe bakış yönünü yayımlar (`roomLook`).

## Karar 3: Duvara yansıyan tam CV

- `lib/cvProjection` (saf) doğrulanmış CV'nin **tamamını** verir: ad, unvan ve konum, iletişim, profil, eğitim, deneyim (maddeleriyle), yetenekler (nitelemeleriyle) ve ilgi alanları.
- `screenLayout` bu içeriği sözcük sözcük kaydırarak dizer. Ölçüm dışarıdan verilir (painter'da canvas, testte sahte ölçer). Bölümler üç sütuna akar. Sığmazsa her şey adım adım küçültülür (`fitStep`, en çok `minScale`'e kadar); kaydırma yoktur ve CV `minScale`'de sığdığı sürece hiçbir şey kesilmez (bir test gerçek CV'nin bunun epey üstünde sığdığını denetler). Kenarlar saydamlaşarak duvara karışır ve resim duvara düşen ışık gibi görünür.
- Resim 2:1 oranındadır, duvarda yaklaşık 3,9 × 1,95 m yer kaplar. Doku genişliği düşük katmanda 1536, orta ve yüksek katmanda 2048 pikseldir ve GPU sınırına kırpılır. Sitenin fontları ilk çizimde hazır değilse yüklenince düzen bir kez yeniden kurulur, çünkü satır kaydırma font genişliğine bağlıdır.
- Kasalı perde (`screenCase`) CV odasından kalktı.

## Karar 4: Panel yok; metin hâli sayfa görünümünde

- Modal panel ile "CV'yi aç", "Odaya dön", "Paneli kapat" ve Esc ile geri çekilme kaldırıldı. Oda makinesinde `panelOpen` ve `PANEL_*` olayları yoktur; tek bölge çıkıştır.
- Araç çubuğundaki düğmeler: "Projeksiyona git" (okuma noktasına yürür), "Dışarı çık" ve "Sayfa görünümü". Enter yalnız kapının önünde dışarı çıkarır.

## Karar 5: Erişilebilirlik

- Tuval süs olmaya devam eder (`aria-hidden`). Duvardaki CV bir resimdir. Metin hâli her zaman "Sayfa görünümü"ndedir ve bu, ekran okuyucuya iki yerden söylenir: odanın gizli metni (`textAlternative`) ve giriş duyurusu.
- Klavyeyle tam kullanım: WASD/ok tuşları yürütür, araç çubuğu düğmeleri Tab ile ulaşılabilirdir, kapıda Enter çıkar.
- Tek harfli kısayollar (WCAG 2.1.4): W A S D, bir düğme ya da bağlantı odaktayken çalışmaz (sesle yazma, kazara tuş). Ok tuşları her yerde yürütür ve döndürür. Kısayolları kapatma ya da değiştirme ayarı yok; ok tuşları ve "Sayfa görünümü" alternatiftir.
- Oda hazır olduğunda odak hiçbir yerde değilse (odayı açan düğme kaybolmuşsa) odanın başlığına (`h1`, `tabIndex=-1`) taşınır; Tab oradan araç çubuğuna gider (WCAG 2.4.3).
- Hareketi azalt: yürümeyi ziyaretçi kendisi başlattığı için klavye ve sürükleme serbesttir. Otomatik olanlar (girişteki yürüyüş, araç çubuğu ve dokunuş yürüyüşleri, bakışın yönelmesi) yerleştirmeye ve anında dönüşe çevrilir.

## Karar 6: İletişim bilgisi projeksiyonda

- E-posta ve telefon, sahibinin kararıyla projeksiyon dokusuna da çizilir. ADR-0013'ün 6. ve 8. kararlarındaki "perdede iletişim yok" kuralı kalktı. Meta ve OG verisinde iletişim hâlâ yoktur. Veri zaten `/cv`'de açık ve sahnenin tembel chunk'ında bulunduğu için yeni bir açık doğmaz. Testler artık iletişimin projeksiyonda **olduğunu** doğruluyor.

## Sonuçlar

- Oda çizim çağrısı ve üçgen bütçesi içinde kalır (tavan, ön duvar ve kapı aynı malzeme kümelerine girer). Projeksiyon dokusu orta ve yüksek katmanda yaklaşık 11 MB yer tutar (2048×1024, mipmap dahil). Oda görünümünün doku belleği (meydanın yerinde kalan dokuları, projeksiyon ve odanın gölge haritası) ayrı bütçelenir: `BUDGET.room.textureMegabytes` 40 MB, `estimateRoomTextureMegabytes` ile testte denetlenir (yüksek katmanda yaklaşık 37 MB). Resim ile hüzmenin çizim sırası sabittir; odada kamera `far` değeri 40 metredir (derinlik hassasiyeti).
- Telefonun dik ekranında 4 m'lik CV yatay görüş alanına bütünüyle sığmaz; ziyaretçi bakışını çevirir. Tam metin sayfa görünümündedir.
- Kapı görseldir, açılmaz; çıkış kapının önünde Enter ya da düğmeyle yapılır.

## Açık kalanlar

- Dokunmatikte sanal joystick (şimdilik sürükleyerek bakma ve dokunarak yürüme var).
- Ön duvarın ve kapının ışığı: kapı tarafı loş kalıyor; bir lamba eklenebilir.
- Diğer üç evin odaları ve çok odalı ev (ADR-0013'ten devam ediyor).
