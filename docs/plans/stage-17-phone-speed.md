# Aşama 17: Telefon ve hız

## Bağlam

Aşama 16 (gerçek gym) bitti ve GitHub'a yedeklendi. Raporunun "Açık kalanlar" listesi bu aşamanın konusu.

- **Açılış ağır:** gym, lunapark, park, bahçe ve iskelenin 3D modelleri, meydan görünmeden önce iniyor. Dosya boyutu olarak dünya modellerinin yaklaşık %70'i (telefonda 1,3 MB / 1,9 MB; masaüstünde 2,6 MB / 3,5 MB) meydanda hiç kullanılmıyor.
- **Telefonda karakter küçük:** alet kullanırken hareketler seçilmiyor.
- **Üç küçük kusur:** kullanılan aletin adı ekranda yazmıyor, minderler farklı renklerde, kaynaklar sayfasında aynı bağlantı 19 kez var.

Sonuç: meydan daha az veriyle açılır, telefonda egzersizler görünür, gym tek takım gibi durur.

## Varsayımlar (itirazın varsa söyle)

1. Bütün minderler **koyu antrasit** olur. Gövdeler çelik gri ve lacivert kalır.
2. Alet adı yalnız gym'de değil, oturulan ve binilen her şeyde yazar (salıncak, tekne, dönme dolap).
3. Yakın kamera yalnız dar ekranda çalışır. Masaüstü görüntüsü değişmez.
4. Birleştirme ve yayın bu aşamada yok.

## Bölümler

Dal: `stage-17`, `stage-16`'dan. Kodu Sonnet alt ajanı yazar; ben inceler, ölçer ve commit ederim.

### 17A: Bölge modelleri meydandan sonra yüklenir

- `src/config/models.ts`: `WORLD_MODEL_IDS` yalnız meydanın modelleri ve tekne (`boat-speed`) olur; tekneyi `BoatDriver` açılışta kurar. Bölgeler `DISTRICT_MODEL_IDS` listesini kullanır.
- `src/three/world/worldModels.ts`: yeni `loadDistrictModels(tier)`, mevcut `loadModelSet` önbelleğini kullanır ve yükleme yüzdesine karışmaz.
- `src/three/world/Districts.tsx`:
  - Sahne `ready` olunca indirme başlar. Mevcut 2,5 saniyelik bekleme aynı anda sayılır, böylece hızlı bağlantıda bölgeler bugünkü kadar çabuk gelir.
  - Kurulum, indirme ve boş an birlikte tamamlanınca başlar.
  - Set `holdModelSet` / `releaseModelSet` ile tutulur. Kalite değişimi, sökülme ve yarıda kesilme durumlarında bellek sızmaz, yarım set kurulmaz.
  - `buildTier` prop'u eklenir; `Experience.tsx` artık bölgelere `models` geçirmez.
- İnmeyen model bugünkü gibi kodla çizilen haliyle gösterilir.
- Testler: `worldModels.test.ts`, `modelCache.test.ts`; meydan ve bölge listelerinin ayrımı; "meydan hazır olmadan bölge modeli istenmez" e2e testi (`e2e/districts.spec.ts`).
- `src/config/budget.ts` içindeki atlas belleği hesabı aynı kalır (doku yine bellekte durur, yalnız sonra gelir).

### 17B: Telefonda yakın kamera ve alet adı

- `src/three/camera/closeUp.ts`: `exercising` yakın kamera isteyen etkinliklere eklenir. İstasyonlar için ayrı üst sınır `CAMERA.closeUp` altında tanımlanır (başlangıç 1,6; bugün 390 px ekranda 4,66). Değer ekran görüntüsüyle ayarlanır.
- Yaklaşma ve uzaklaşma mevcut yumuşak geçişi kullanır. "Hareketi azalt" açıkken anında olur.
- Tente, palmiye ya da komşu makine karakteri kapatıyorsa sınır o istasyon için gevşetilir.
- `src/components/scene/ActivityStatus.tsx`: "Kalk" / "İn" düğmesinin üstünde küçük bir ad etiketi. `ActiveUse.label` zaten var; İngilizce adlar için `labelLang` eklenir. Ekran okuyucuda iki kez okunmaz.
- 390 px'te "Aletler" ve "Kalk" düğmeleriyle, ses ve ayar düğmeleriyle çakışmaz.

### 17C: Minderler ve kaynaklar sayfası

- `src/config/models.manifest.json`: minder boyaları tek renge (`#2b2f33`) çekilir. Etkilenenler: pec deck, lat pulldown, omuz sehpası, bar standı, bacak uzatma, oturarak çekiş, power tower. Sonra `npm run models:bake`. Üçgen ve çizim çağrısı sayısı değişmez.
- `src/components/credits/ModelCreditList.tsx`, `src/content/modelCredits.ts`: lisans bağlantısı girişte bir kez verilir, satırlarda düz yazı "CC BY 4.0" kalır. Başlık, yazar, kaynak ve "değiştirildi" notu her satırda durur, yani atıf eksilmez. Klavye durağı 57'den 39'a iner.

### 17D: Küçük temizlik

- `SquareLifeDriver.tsx` içindeki `targetPoint` her karede nesne ayırmaz.
- `docs/plans/stage-16-progress.md` içindeki "GitHub'da değil" notu düzeltilir.

### 17E: Kapanış

Denetçiler (`three-specialist`, `a11y-perf-auditor`, `ui-design-qa`, `code-reviewer`), kritik bulguların düzeltilmesi, `docs/reports/stage-17-phone-speed.md`, ADR-0021'e ek ve `docs/PLAN.md` satırı.

## Doğrulama

1. **Yükleme, önce ve sonra:** temiz önbellekle, telefon ve masaüstü ayarında, meydan hazır olana kadar inen model verisi ve geçen süre. Hedef: meydandan önce hiçbir gym, lunapark, park ya da bahçe modeli inmez; bölgelerin tamamlanma süresi hızlı bağlantıda kötüleşmez. Yavaş bağlantı ayrıca ölçülür.
2. **Bütçe:** `measure-scene-budget.mjs --gpu --viewpoints --time night`, ayrıca `--phone --query quality=low`. Sınırlar: telefon 120 çağrı / 160 bin üçgen, masaüstü 200 / 400 bin. Yakın kamera görünümü de ölçülür.
3. **Hareketler:** 390x844'te 16 istasyonun hepsi başlangıç, hareket ve iniş boyunca kare kare incelenir, tek fotoğrafla yetinilmez.
4. **Bellek:** kalite üç kez değiştirilir, meydan ve ev arasında gidip gelinir; geometri ve doku sayısı başa döner.
5. **Testler:** lint, typecheck, bütün Vitest testleri, build, `check:three-chunks`, tam e2e (GPU). Birbirinden bağımsız hızlı denetimler aynı anda koşar; Vitest ve e2e, işlemciyi doldurup zaman aşımı yaratmasın diye ayrı koşar.

## Riskler

- **Yavaş bağlantı:** bölgeye modeller inmeden varan ziyaretçi orayı kısa süre boş görebilir. Bugün de meydan açıldıktan sonra birkaç saniye böyle. Ölçümde belirgin uzarsa bölgeler ayrı ayrı yüklenir ve ziyaretçinin gittiği bölge öne alınır.
- **Yakın kamera** farklı eşyaları görünür kılabilir; telefonda gym 116 çağrıda, sınıra 4 kaldı. Aşarsa kamera sınırı gevşetilir, bütçe değil.
