# ADR-0021: Pişirilmiş CC0 modeller ve three'nin kendi GLTFLoader'ı

- **Durum:** Kabul edildi (Aşama 15B, 2026-11-20). Kod: `scripts/bake-models.mjs`, `scripts/lib/modelBake.mjs`, `src/config/models.ts` + `models.manifest.json`, `src/three/models/`, `assets/models/`, `public/models/`. Karar 1 (ADR-0011) yerine geçer. **Genişletildi: ADR-0022** (dokulu Poly Haven modelleri, doku atlası; bu ADR'deki köşe rengi hattı değişmedi) ve **ADR-0023** (Sketchfab CC BY spor aletleri: gömülü dokular, sadeleştirme, kutu parçaları, `.low.glb`, nicemlenmiş öznitelikler).

## Bağlam

ADR-0011 Karar 1, sahnedeki her nesnenin kodla üretilmesine ve model hattının olmamasına karar vermişti. Aşama 15 görsel kaliteyi yükseltir. Elle yapılmış, tutarlı bir tarz için Kenney'nin CC0 paketleri en uygun kaynak çıktı (lisans kanıtı: `public/models/LICENSES.md`, `assets/models/<paket>/License.txt`).

## Kararlar

1. **Çevrimdışı pişirme.** `npm run models:bake`, kaynak GLB'leri (`assets/models/`, sunulmaz) elle ayrıştırır, düğüm dönüşümlerini uygular, manifestteki ölçek ve yönelimi işler, her köşenin rengini palet dokusundan ya da malzeme renginden okur (doğrusal uzayda) ve yalnız POSITION, NORMAL, COLOR_0 ve indeks içeren bir GLB yazar (`public/models/<paket>/<ad>.glb`). UV, teğet, malzeme ve doku atılır. Adlı düğümler (gövde, gövde dışı parçalar) korunur. Çıktı deterministiktir; üçgen sınırını aşan ya da `LICENSES.md` satırı olmayan model hata verir. Sıfır alanlı üçgenler atılır. Yeni bağımlılık yoktur (PNG için mevcut `sharp`).
2. **Manifest tek veri kaynağıdır.** `src/config/models.manifest.json`; betik JSON'u okur, sahne `src/config/models.ts` içinde Zod ile doğrular. Renk uyumu için manifest kazanç, çarpan rengi (`tint`), malzeme adına göre `recolor` ve palet renklerini değiştiren `remap` verir (Kenney'nin renkleri sahneninkine uysun diye).
3. **Çalışma anı.** `GLTFLoader` (three'nin parçası; Draco, meshopt, KTX2 yok, WASM yok, CSP aynı). `loadModels(ids)` → `ModelSet`: `geometryOf(id, part?)` her çağrıda `prepare` kuralına uyan (indekssiz; konum, normal, sıfır uv, renk) yeni bir geometri verir, bu yüzden model **mevcut malzeme ağına** birleşir (`MeshBatch`, `instantiate`): model başına yeni çizim çağrısı olmaz. Meydan modelleri dokularla birlikte yüklenir (`useWorldResources`), `worldBuildCache` sayaçla tutar ve dünyayla birlikte bırakır; yükleme yüzdesinde `models` payı (%10) vardır.
4. **Yedek yol.** Bir model yüklenemezse `ModelSet` onsuz döner, tek bir `console.warn` yazılır ve builder o nesnenin prosedürel halini çizer. Prosedürel builder'lar bu yüzden silinmez ve testlidir.
5. **Çizim çağrısı bütçesi kalite katmanına göre** (sahibin kararı): `low` 120, `medium` ve `high` 200 (`BUDGET.drawCalls`).
6. Servis: `/models/:path*` için `Cache-Control` `/textures` ile aynıdır.

## Sonuçlar

- Meydanın ağaçları 3-5 bin yerine 50-200 üçgendir; kazanılan üçgen orman sıklığına harcandı.
- Modellerin toplamı yaklaşık 460 KB (gzip ile yaklaşık 75 KB), hedef 1,5 MB.
- Renk uyumu bakım gerektirir: yeni bir model eklenince manifestte `recolor` / `remap` ayarlanır.

## Ek: bölge modelleri meydandan sonra yüklenir (Aşama 17A, 2026-12-23)

Karar 3'teki "meydan modelleri dokularla birlikte yüklenir" kuralı bölgelere de uygulanıyordu: gym, lunapark, park, bahçe ve iskelenin modelleri de meydan görünmeden iniyordu. Artık iki liste var:

- `WORLD_MODEL_IDS`: meydanın modelleri ve tekne (`BoatDriver` tekneyi açılışta kurar). Yükleme yüzdesine yalnız bunlar girer.
- `DISTRICT_MODEL_IDS`: bölgelerin çizdiği her model. `Districts` sahne hazır olduktan sonraki görevde ister (`loadDistrictModels`, `startDistrictLoad`); mevcut 2,5 saniyelik bekleme aynı anda sayılır, ikisi de bitince boş bir anda kurulum başlar.

Kurallar:

- Bir bölge meydanın bir modelini çiziyorsa (bahçenin kozalaklıları, bank, fener) model **iki listede de** olmalıdır. Listede olmayan model sessizce prosedürel haline döner; `builders/modelLists.test.ts` her kalite katmanında bunu yakalar.
- Her kurulum seti gelir gelmez tutar ve iptalden iki görev sonra bırakır. Böylece onun yerine geçen kurulum aynı seti önce tutar, model boşuna silinip yeniden inmez.
- İndirme, meydanı gösteren görevin içinde başlamaz: elliden fazla isteği başlatmak yükleme ekranının kalkmasını geciktiriyordu.

Meydandan önce inen model verisi (ağdaki boyut): telefonda 852 KB yerine 101 KB, masaüstünde 1.537 KB yerine 101 KB. Bölgeler hızlı bağlantıda meydandan yaklaşık 3 saniye sonra hazırdır; telefonda 4 Mbit/sn'de 3,8 saniye, 1,6 Mbit/sn'de 5,2 saniye. Bu yüzden bölgeler ayrı ayrı yüklenmez, tek liste yeter.

Takılan indirme: hiç bitmeyen bir istek bütün bölgeleri ziyaret boyunca boş bırakırdı. `loadModels` art arda dört kontrolde (`MODEL_STALL`, 5 saniyede bir) hiç veri gelmezse eldekilerle biter, eksik modeller prosedürel çizilir. Kontroller sayıldığı için uykudan uyanan bir telefon ya da yavaş ama akan bir bağlantı takılmış sayılmaz.

Bilinen sınır: kalite elle değiştirilince bölgeler yeni katmanın modelleri inene kadar görünmez (eskiden eski dünya bu sırada ekranda kalırdı).
