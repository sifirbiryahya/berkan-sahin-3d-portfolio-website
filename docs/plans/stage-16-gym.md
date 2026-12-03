# Aşama 16 — Gerçek gym (Sketchfab makineleri ve yeni hareketler)

## Bağlam

Sahibi mevcut gym'i beğenmedi. Gerçek bir salondaki aletleri istiyor: squat, bench, omuz press, butterfly, lat pulldown, sırta çekiş, dambılla yana açış ve curl, kısa barla curl, bacak makineleri ve kardiyo. Karakter de bu aletleri kullanabilmeli.

Kaynak: sahibi 19 ücretsiz Sketchfab GLB'sini `assets/models/sketchfab-gym/` klasörüne indirdi.

- Hepsi CC-BY 4.0. Model adı, yazarı, lisansı ve linki her dosyanın `asset.extras` alanında yazılı.
- İkisi NoAI notlu: `gym_equipment.glb` ve `treadmill_machine.glb`. Sahibi riski kabul ederek kullanılmalarını istedi.

Engeller (incelemede ortaya çıktı):

- Dosyalar toplam yaklaşık 3 milyon üçgen ve 315 MB. Sahne bütçesi telefonda 160 bin, masaüstünde 400 bin üçgen. Gym bölgesinin bütçesi 30 bin üçgen ve 25 çizim çağrısı; bugün yaklaşık 28 bininde.
- `npm run models:bake` bu dosyaları okuyamıyor:
  - dokular GLB'nin içine gömülü;
  - bazı dosyalarda çizgi (LINES) primitifleri var;
  - çoğunda birden fazla malzeme var, UV'ler 0..1 dışına taşıyor ve `KHR_texture_transform` kullanılıyor;
  - vertex-colour yolunda sadeleştirme hiç yok.
- İstasyon sistemi üç egzersize (pullup, benchPress, situp) ve tek hareketli parçaya (bench barbell'i) göre yazılmış.
- Lisans testleri yalnız CC0 (Kenney, Poly Haven) kabul ediyor.

## Ana kararlar

1. **Vertex-colour bake, doku yok.** Her makine bake sırasında sadeleştiriliyor.
   - Her malzemenin rengi, sahibinin erkeksi paletine (`src/config/palette.ts`) boyanıyor.
   - Parçalar gym'in mevcut `flat`, `metal` ve `glass` batch'lerine katılıyor. Böylece statik makineler **ek çizim çağrısı getirmiyor**.
   - Gömülü marka logoları (FITLINE, VIKING vb.) dokuyla birlikte kendiliğinden kayboluyor.
   - Atlas yolu (ADR-0022) kullanılmıyor: tek malzeme ve 0..1 UV şartını 19 modelin ancak 7'si karşılıyor.
2. **Yeni bağımlılık yok.** Mevcut `meshoptimizer` (`simplifyWithAttributes`) ve `sharp` yetiyor.
3. **Ham kaynaklar git'e girmiyor (315 MB).**
   - `.gitignore` dosyasına `/assets/models/sketchfab-gym/` ekleniyor.
   - Pişmiş çıktılar `public/models/sketchfab-gym/` altında commit ediliyor.
   - Yeniden indirme linkleri LICENSES.md'de duruyor.
4. **Yer:** gym bölgesi güneye uzuyor (`maxZ` 86 → yaklaşık 104).
   - Varış noktasının (11, 75) güneyine tenteli bir **makine salonu** geliyor: kauçuk zemin, çelik direkler, lacivert branda.
   - Bu bölgede çakışma yok: lunapark x ≤ -8'de, deniz x ≥ 30'da.
   - Varış ve kamera değişmiyor.
5. **Bütçe.**
   - Sahne sınırları değişmiyor: 120/200 çizim çağrısı, 160 bin/400 bin üçgen.
   - Yalnız gym'e özel bölge bütçesi ekleniyor (`GYM_BUDGET`): 30 çizim çağrısı; üçgen low 40 bin, medium/high 100 bin.
   - Telefonda (low katman) dekor makineler kuruluyor ama sadeleştirilmiş `.low.glb` sürümleriyle; bir kısmı (Roman chair, eğik bench, su sebili, yedekler) hiç kurulmuyor.

## Bölümler

Her bölümde kodu Sonnet alt ajanı yazacak; Opus inceleyecek, ölçecek ve commit edecek.

### 16A — Bake hattı genişletmesi (`scripts/lib/modelBake.mjs`, `scripts/bake-models.mjs`)

- **Gömülü görseller:** `bufferView` görseli `sharp(Buffer)` ile okunacak. Bu düzeltme `imageUrisOf` ve `bakeGlb` için.
- **UV:** Örnekleme repeat ile sarılacak (`u mod 1`). `KHR_texture_transform` (offset, scale, rotation) varsa örneklemeden önce uygulanacak.
- **Üçgen olmayan primitifler:** Fırlatmak yerine atlanacak, sayıları rapora yazılacak (`collectPrimitives`).
- **`PartSpec.box`:** Model uzayında (yerleştirmeden sonra) bir kutu. Ağırlık merkezi kutuda kalan üçgenler o parçaya gidiyor. Kaynağında ayrı olmayan hareketli parçaları (butterfly kolları, leg extension pedi, lat barı vb.) ayırmak için.
- **`drop`:** Atılacak malzemeler, düğümler ve kutular. Örnek: `chest_trainer` içindeki `Room_8_UV` ve `Floor_8_40_53_UV` sahne zemini.
- **Saydam malzemeler:** `BLEND` ve `transmission` malzemeleri varsayılan olarak `glass` parçasına gidiyor.
- **Sadeleştirme:**
  - Her parça önce kaynaştırılıyor (`generateVertexRemap`), sonra `simplifyWithAttributes` (normal ve renk ağırlıklı) ile `maxTriangles`'a iniyor. `LockBorder` yok; parça başına hedef alan oranıyla dağıtılıyor.
  - `lowTriangles` → `.low.glb` artık vertex-colour modellerde de var. `src/config/models.ts` içindeki `entrySchema` kuralı ve `modelUrl` buna göre değişiyor.
- **Nicemlenmiş öznitelikler (isteğe bağlı manifest bayrağı `quantize`):** NORMAL `BYTE` normalized, COLOR_0 `UNSIGNED_BYTE` normalized. `src/three/models/modelSet.ts` `prepare` fonksiyonu bunu float'a çeviriyor. Amaç dosya boyutunu yarıya indirmek.
- **`MODEL_MATERIALS`:** `metal` ekleniyor. `createGym.ts` içindeki `batchOfMaterial` artık `metal` ve `glass`'ı da tanıyor.
- **Testler (`tests/scripts/modelBake.test.ts`):** gömülü görsel, LINES atlama, kutu parçası, drop, sadeleştirme üst sınırı, nicemleme gidiş-dönüşü.

### 16B — Manifest, lisans ve atıf

- **Manifest (`models.manifest.json`):**
  - `licences` altına `cc-by-4.0` ekleniyor.
  - `packs` altına `sketchfab-gym` ekleniyor, `localSources: true` bayrağıyla.
  - Model başına satırlar: `scale` (gerçek ölçüye; bake'teki bounds ile doğrulanıyor), `yawDeg`, `centerXZ`, `groundY`, malzeme → palet `recolor`, `parts` (`metal` / `glass` / hareketli), `drop`, `maxTriangles` / `lowTriangles`.
- **Bake:** `asset.extras` alanındaki yazar ve kaynak URL'si LICENSES satırıyla karşılaştırılıyor; uyuşmazsa hata veriyor.
- **`models.test.ts` genişliyor:**
  - CC0 satırları eskisi gibi kalıyor.
  - CC BY 4.0 satırlarında yazar, `sketchfab.com/3d-models/` linki ve "değiştirildi" notu zorunlu.
  - `localSources` paketlerinde kaynak dosya kontrolü yerine pişmiş çıktı ve LICENSES satırı aranıyor.
  - Vertex-colour toplam boyut sınırına paket başı bir sınır ekleniyor: sketchfab-gym en çok 3 MB, low en çok 1,2 MB.
- **`public/models/LICENSES.md`:** 19 satır ekleniyor. İki dosyaya NoAI notu düşülüyor.
- **`assets/models/README.md`:** Sketchfab bölümü ekleniyor (nasıl indirilir, neden git dışında).
- **Sitede görünen atıf (CC-BY şartı):** 2D tarafta Türkçe bir "3D model kaynakları" listesi. Başlık, yazar linki, lisans linki ve "değiştirildi" bilgisini içeriyor; veri manifest ve LICENSES'tan geliyor. Mevcut alt bilgi ya da Ayarlar panelinden bağlanıyor; uygulamada hangisi varsa o seçilecek. Klavye ve ARIA kuralları geçerli.
- **ADR:** ADR-0023 "Sketchfab CC-BY gym modelleri: vertex-colour bake, sadeleştirme, kutu parçaları" yazılıyor. ADR-0022'deki "uygun gym modeli yok" notu güncelleniyor.

### 16C — Yerleşim ve inşa (`src/config/gym/*`, `src/three/builders/gym/*`)

- **Bölge:** `src/config/districts/gym.ts` içinde bölge sınırı `maxZ` yaklaşık 104 oluyor. Gym'e özel `GYM_BUDGET` ekleniyor.
- **Makine salonu (yeni dosyalar `config/gym/hall.ts`, `builders/gym/hall.ts`):**
  - Zemin yaklaşık x 0..20, z 78..100.
  - Platformun kauçuk karo inşası kutu parametresiyle genelleştiriliyor.
  - Tente: çelik direkler ve lacivert branda (`flat` batch).
  - Gece: `nightPools` içine salon spotları ve clip kutusu, branda altında birkaç ampul (`glass` batch).
- **Platformda değişenler:**
  - Kodla yapılmış bench yerine Weight Bench geliyor. Barbell plakaları 45lb plakasından, ama barbell kendi pivot'unda kalıyor.
  - Kodla yapılmış dambıl rafı yerine Weight Room Set 2.
  - Kodla yapılmış squat rack yerine Squat Rack modeli (yeni squat istasyonu).
  - Kablo istasyonu yerine FT1 Functional Trainer.
  - Paralel barlar yerine Power Tower (dekor).
  - Barfiks, mekik, power rack, kondisyon köşesi ve ayna kalıyor.
- **Salonda:**
  - butterfly (Chest trainer)
  - lat pulldown (gym_equipment paketinden ilgili nesne)
  - seated row
  - leg press
  - leg extension
  - leg curl
  - ayarlı sehpa (omuz press için dik)
  - eğik bench (dekor)
  - Roman chair (dekor)
  - koşu bandı
  - air bike
  - yan yana 5 dolap
  - su sebili
  - en çok 2 yedek paket nesnesi (arka sırada)
- **Modelin yüklenemediği durum:** Mevcut desen (`addPalms` / `atlasModelReady`) izleniyor. Model yoksa basit bir prosedürel yer tutucu konuyor, böylece test ortamı modelsiz de kurulabiliyor.
- **Engeller ve palmiyeler:** `gymObstacles()` her makinenin dönmüş ayak izini alıyor. Palmiye kuralı salonla çakışmayacak biçimde güncelleniyor.

### 16D — İstasyon sistemi genelleştirmesi

- **`config/gym/stations.ts`:** `StationKind` genişliyor. Her istasyonun verisinde şunlar var:
  - `root`: `{ family: "lying" | "seated" | "standing" | "hanging", local, pitchDeg }`
  - `approach` için yön veya mesafe
  - `moving: MovingPart[]`: her biri `{ name, rest, motion: hands | rotate(hinge, axis, deg{rest, peak}) | translate(offset{rest, peak}) }`
- **`fit.ts`:** `stationRoot` ve `stationPitchDeg` artık veriye bakarak çalışıyor, istasyon türüne göre dal yok.
- **`squareLife.ts` ve `WorldMotion.tsx`:** `carryBarbell` yerine `moveStationParts`, `settleBarbell` yerine `settleStationParts` geliyor. Bunlar istasyonun bütün pivot'larını rest ↔ peak arasında taşıyor.
- **`SquareLifeDriver.resolvePivots`:** Pivot listesini çözüyor.
- **Hareketli parçalar:** Her biri tek malzemeli ayrı bir mesh (1 çizim çağrısı). Gölge düşürmüyor. Toplam yaklaşık 12.
- **Yeni postürler (`config/character.ts` → `pose.postures`, `three/character/pose.ts` → `apply*`):**
  - `squat`: barbell omuzda, inip kalkma
  - `shoulderPress`: dik sehpada oturarak, dambıllar yukarı
  - `lateralRaise`
  - `dumbbellCurl`
  - `ezCurl`: kodla yapılmış EZ bar
  - `pecDeck`
  - `latPulldown`
  - `seatedRow`
  - `legPress`
  - `legExtension`
  - `legCurl`
  - `treadmill`: yürüme döngüsü yerinde
  - `bike`: pedal
- **Mevcut postürler:** `benchPress` yeni sehpanın ölçüsüne göre yeniden oturtuluyor. Barfiks ve mekik değişmiyor.
- **Yeni kod parçaları:** EZ bar (`parts.ts`, `olympicBar` deseni) ve kablo/tutamaçlar kodla yapılıyor.

### 16E — Menü ve arayüz

- **`config/gym/usables.ts`:** Yeni istasyonlar ekleniyor (Türkçe etiketler). Gruplu sıra: serbest ağırlık, makineler, kardiyo, bank.
- **İkonlar:** `usableIcons.ts` dosyasına ikon ekleniyor, gerekiyorsa `ui/icons.ts`'ten export ediliyor.
- **`describeActivity`:** Durum metinleri yeni istasyonlar için kontrol ediliyor.
- **e2e:** `e2e/gym.spec.ts` içindeki `chooseFromList`, liste sırası yerine `data-usable` kimliğiyle seçecek şekilde değişiyor.

### 16F — Görsel kontrol ve bütçe ayarı

- **Model başına kontrol:** Her model için önce/sonra görüntüleri alınıyor: Sketchfab önizlemesi ve pişmiş hali aynı açıdan, Playwright ile bir bake önizleme sayfasında ya da sahnede. Sahibine gösteriliyor. Şekli bozulanların sınırı yükseltiliyor ya da parça kutuları düzeltiliyor; ADR-0022'deki fıçı dersi geçerli.
- **Ölçüm:** `scripts/measure-scene-budget.mjs --gpu --viewpoints` gym görünümünde gündüz ve gece, üç katmanda çalıştırılıyor. Telefon boyutu 390×844 için seçenek ekleniyor (rapordaki açık madde 6).
- **Aşım olursa:** Önce low katmanda dekor kısılıyor, sonra model sınırları düşürülüyor.

### 16G — Aşama sonu

- `npm run lint`, `typecheck`, `test`, `build`.
- e2e:
  - Önce 3100 portu kontrol ediliyor, eski sunucu kapatılıyor.
  - `E2E_GPU=1`, 2 veya daha fazla worker.
  - Sıra: önce `gym`, `districts`, `smoke`, `quality`; sonra tüm suite.
- Alt ajanlar: `code-reviewer`, `three-specialist`, `a11y-perf-auditor`, `ui-design-qa`, `security-reviewer` (atıf sayfası ve dış linkler için). Kritik bulgular düzeltiliyor.
- `docs/plans/stage-16-gym.md` (bu plan), `docs/reports/stage-16-gym.md`, `docs/PLAN.md` içine 16 satırı.
- Dal: `stage-15` üzerinden `stage-16`. Küçük Conventional Commits. Push, merge ve deploy yok.

## Kritik dosyalar

- **Bake hattı:** `scripts/lib/modelBake.mjs`, `scripts/bake-models.mjs`, `scripts/lib/manifestSchema.mjs`, `tests/scripts/modelBake.test.ts`
- **Model ayarları:** `src/config/models.manifest.json`, `src/config/models.ts`, `src/config/models.test.ts`, `public/models/LICENSES.md`, `.gitignore`, `assets/models/README.md`
- **Model yükleme:** `src/three/models/modelSet.ts`, `src/three/models/loadModels.ts`
- **Gym ayarları:** `src/config/districts/gym.ts`, `src/config/gym/{layout,equipment,gear,stations,fit,usables,obstacles,detail}.ts`, `src/config/nightPools.ts`
- **Gym inşası:** `src/three/builders/gym/{createGym,batches,stations,parts,hall}.ts`
- **İstasyon ve postür:** `src/three/life/{squareLife.ts,exercise/place.ts,exercise/rep.ts}`, `src/three/world/WorldMotion.tsx`, `src/three/life/SquareLifeDriver.tsx`, `src/three/character/pose.ts`, `src/config/character.ts`
- **Arayüz:** `src/components/scene/usableIcons.ts`
- **Testler:** `e2e/gym.spec.ts`, `src/three/builders/gym/gym.test.ts`, `src/three/life/exercise/*.test.ts`, `src/three/character/pose.gym.test.ts`, `src/config/gym/stations.test.ts`
- **Belgeler:** `docs/adr/0023-*.md`

## Yeniden kullanılacaklar

- `MeshBatch`, `itemSink` / `itemMatrix`, `mergeSteps` (`builders/gym/batches.ts`)
- `addModel` (`builders/parts/districtModels.ts`)
- `ModelSet.geometryOf(id, part)` ve `partsOf`
- `addPalms` modelli/modelsiz deseni
- `parts.ts` içindeki `olympicBar`, `bumperPlate`, `paddedSlab`
- `exerciseRep`, `settleMount`, `handModel` / `mixRep` (`fit.ts`)
- `createDummy` (`life/exercise/dummy.ts`): el-tutamaç toleransı testleri için
- `gymPoolSpots` deseni
- `measure-scene-budget.mjs`

## Varsayımlar (sahibine raporlanacak)

- **Görünüm:** Dokular atılıyor, makineler düz renkli ve PBR malzemeli oluyor (mevcut "iron gym" tarzı). Deri ve fırçalanmış metal dokusu ince ayrıntı olarak kayboluyor. Karşılığında logolar gidiyor ve çizim çağrısı artmıyor.
- **Kaynağında tek parça olan makineler:** Hareketli kısım bake'te kutuyla kesilip ayrılıyor. Kesim çirkin olursa o makinede yalnız karakter hareket ediyor, makine sabit kalıyor; raporda belirtilecek.
- **Kullanılabilen istasyonlar:** Eğik bench, Roman chair, Power Tower, FT1, dolaplar ve su sebili yalnız dekor; karakter bunları kullanmıyor.
- **Omuz makinesi:** Ücretsiz bulunamadı. Omuz press, dik ayarlı sehpada dambılla yapılıyor.

## Doğrulama

- **Testler:**
  - Bake birim testleri.
  - `models.test.ts`: çıktılar, sınırlar, lisans satırları, paket boyutu.
  - `gym.test.ts`: bölge sınırı, engeller çakışmıyor, her yaklaşma noktasına varıştan, kapıdan ve doğuş noktasından erişiliyor, bütçe her katmanda tutuyor, mesh sayısı = merged + pivotlar + havuz.
  - `exercise.test.ts`: her istasyonda eller tutamağa 2–3 cm içinde, tabanlar zeminin üstünde, al / tekrarla / kalk akışı ve reduced motion çalışıyor.
  - `pose.gym.test.ts`: yeni postürler.
- **e2e (`gym.spec.ts`):** Yeni istasyonlardan 3–4'ü tıklanıyor; klavyeyle Aletler menüsü; reduced motion; axe.
- **Ölçüm:** `measure-scene-budget` gym görünümü; low ≤ 120 / 160 bin, medium/high ≤ 200 / 400 bin, gündüz ve gece.
- **Göz kontrolü:** Önce/sonra ekran görüntüleri sahibine gösteriliyor.
