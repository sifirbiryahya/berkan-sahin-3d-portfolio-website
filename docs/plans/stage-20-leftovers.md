# Aşama 20: Birikmiş kusurların kapatılması

Dal: `stage-20` (`stage-19` üstünden). Onaydan sonra bu plan `docs/plans/stage-20-leftovers.md` olarak kaydedilir.

## Bağlam

Yayın en sona kaldı. Aşama 15–19 raporlarında ise küçük ama göze batan maddeler birikti. Bu aşama onları kapatır ve Aşama 21'deki yeni ağaçlar için çizim bütçesinde yer açar.

Senin kararların (2026-12-25):

- Ağaçlar, dağlar ve çimen **ayrı aşama**: hemen ardından gelen Aşama 21.
- Yiyecek arabalarının yazıları **Türkçe** olacak.
- Odalarda **ışık üçgeni, lamba ve pencere manzarası** düzelecek; oda düzenleri aynı kalacak.
- Basket makinesine dokunulmaz.

## Bölümler

### 20A: Yer açmak (önce)

1. Dik telefonda spor salonu 116 çağrı (sınır 120), masaüstünde lunapark 370 bin üçgen (sınır 400 bin). Hangi parçanın ne kadar tuttuğu ölçülür, en pahalı ve en az görünenler azaltılır (`lowDrop`, `lowTriangles`, `maxTriangles`, `DISTRICT_DETAIL_FLAG`).
2. **Hedef:** spor salonu en çok 110 çağrı, lunapark en çok 340 bin üçgen. `src/config/budget.ts` sınırları değişmez.
3. Bir kez okunan 475 bin üçgenin nedeni aranır: yürürken her kare kaydedilir. İlk şüpheli, iki bölgenin sınırda aynı anda görünmesi. Bulunmazsa böyle yazarım.

### 20B: Lunapark

1. **Yiyecek arabaları:** resimdeki İngilizce yazılar pişirme betiğinin kapatma alanıyla silinir (`src/config/models.manifest.json`, Aşama 19'daki gişe örneği). Yerine `FAIR_SIGNS` listesine PATLAMIŞ MISIR (sığmazsa MISIR), KAHVE ve SOSİSLİ eklenir (`src/config/lunapark/signs.ts`).
2. **İ harfi:** tabelalarda büyük İ hâlâ küçük "i" gibi okunuyor (KORKU EVİ, SİRK). Harf öbürleriyle aynı boyda çizilir, noktası üstte durur (`DOT_FONT`, `src/config/lunapark/decor.ts`).
3. **Telefonda tabelalar:** SİRK ve BİLET büyür; HIZLI TREN, BALON ve ÇARPIŞAN OTO düşük katmanda daha kalın harfle çizilir. Hızlı trenin en alttaki ince destekleri kalınlaşır.
4. **KORKU EVİ levhası** iki kısa direkle yapıya oturur. **KAPMACA** görünsün diye oyuncak kapma makinesi kaydırılır (`places.ts`); basket makinesi yerinde kalır.
5. **Gece:** yolların kenar taşları siyah görünmez; dönme dolabın önündeki iki lamba düz sarı top gibi parlamaz.

### 20C: Spor salonu ve odalar

1. Gece makine salonunun leke leke ışığı eşitlenir (`gymPoolSpots`, `src/config/nightPools.ts`). Yükseltilmiş çiçek yatakları lambanın yanında karanlık kalmaz.
2. Projektörün ışığı kenarlara ve duvara doğru yumuşayarak söner (`ProjectionScreen.tsx`, `beamGeometry`).
3. Ayaklı lamba yenilenir: önce Poly Haven'da CC0 lisanslı, girişsiz inen bir model aranır; uygunu yoksa var olan malzemelerle daha ayrıntılısı kodla yapılır. Yeni model gelirse lisansı `public/models/LICENSES.md` dosyasına yazılır.
4. Pencere manzarası netleşir (`WindowView.tsx`; çözünürlük kaliteye göre config'den). Oda bütçesi ve bellek ölçülür.

### 20D: Kamera ve kalite

1. İki alet arasında yürürken kamera uzaklaşıp yeniden yaklaşmaz: hedef başka bir aletse yakın kalır (`closeUpCap`, `src/three/camera/closeUp.ts`).
2. Korku evinin kuzeyinde kamera dikenlerin içine girmez: ev, `CAMERA.canopy.roofs` listesine eklenir. Karakter tezgâh, büyük ağaç ya da bahçe kemerinin arkasında kaldığında da aynı çözüm denenir. Bir yerde uymazsa zorlamam, rapora yazarım.
3. Kalite elle değiştirilince bölgeler kaybolmaz: yeni modeller eski dünya ekrandayken iner, hazır olunca değişir (`Experience.tsx`, `useResourceTier`, `Districts.tsx`). Geçişte bellek ölçülür. Telefonda iki dünya birlikte sığmazsa yalnız modeller önceden iner.
4. "Hareketi azalt" bir hareketin ortasında açılırsa hemen uygulanır.
5. Aşama 15'teki "yüksek kalite 10 saniyede ortaya düşüyor" notu yeniden ölçülür. Kodda düzelmiş görünüyor; öyleyse madde kapanır.

### 20E: Telefon arayüzü ve erişilebilirlik

1. Yan telefonda yazı %200 iken balon oyununun paneli ekranda kalır; dik telefonda balonların çoğunu örtmez. Dar alanda panel tek satırlık özete iner, ayrıntı açılır (`BalloonGameHud.tsx`).
2. 320 px genişlikte balonlar ad kartının arkasında kalmaz; %200 yazıda alt çubuğun etiketleri üst üste binmez.
3. Oda ekranı: ipucu ses ve ayar düğmelerinin altına girmez, "Odayı gez" CV metnini örtmez, "Bölgeler" listesi ipucunun üstüne binmez (açıkken ipucu gizlenir). Önce üç boyda bakılır; düzelmiş olan elenir.
4. Kullanılan aletin adı "Kalk" düğmesinin yanında görünür (`ActivityControls.tsx`).
5. `/kaynaklar`: aynı lisansın bağlantısı her satırda yinelenmez, grup başında bir kez durur. Eser sahibi ve kaynak bağlantıları kalır (`ModelCreditList.tsx`).

### 20F: Hız

1. 3D desteği denemesi iç sayfalarda boş ana ertelenir, sayfa açılışını 0,3 saniye tutmaz (`src/lib/webgl.ts`, `simpleDecision.ts`). Meydanın açılışı değişmez.
2. İlk dokunuş "Müziği kapat" ise müzik dosyası inmez (`musicController.ts`).
3. Ölçüm betiği müziği sayfa yükünden ayrı yazar (`scripts/measure-scene-budget.mjs`).

## Çalışma biçimi

- Kodu bir alt ajan yazar; ben inceler, ölçer ve commit ederim. Sıra 20A'dan 20F'ye; her bölüm ayrı, küçük commit'lerle.
- Yeni bağımlılık yok. Sayılar config dosyalarına girer. Mantık değişikliklerinde test önce yazılır.

## Doğrulama

1. **Her bölümde:** ilgili birim testleri, lint, typecheck ve değişen yerin gündüz/gece, masaüstü/telefon görüntülerine gözle bakış. Kamera işlerinde tek kareye değil bütün yürüyüşe bakılır.
2. **Bütçe:** `scripts/measure-scene-budget.mjs --viewpoints` üç katmanda, gündüz ve gece; 20A'dan önce ve en sonda. Ayrıca açılıştaki en uzun takılmanın kötüleşmediği ölçülür.
3. **Yeni e2e testleri:** %200 yazıda ve 320 px'te taşma/çakışma olmaması, kalite değişirken bölgelerin ekranda kalması, "Müziği kapat" ilk dokunuşunda indirme olmaması.
4. **Kapanış:** lint + typecheck + test + build + `check:three-chunks`, tam e2e, denetim ajanları, kritik bulguların düzeltilmesi, önce/sonra resimleri, ADR ekleri, rapor, `docs/PLAN.md` satırı.

Gerçek telefon, iOS Safari ve gerçek ekran okuyucu burada denenemez; rapora açıkça yazılır.

## Kapsam dışı

- **Aşama 21:** ağaçlar, dağlar ve çimen. Örnek görüntüleri uygulamadan önce sana gösteririm.
- Oda düzenleri ve basket makinesi.
- Yayın hazırlığı: iletişim formuna günlük sınır, KVKK metni, herkese açık lisans dosyası, dalların birleştirilmesi. En sonda, ayrı planla.
- GitHub'a gönderme: bitince ayrıca onayını isterim.
