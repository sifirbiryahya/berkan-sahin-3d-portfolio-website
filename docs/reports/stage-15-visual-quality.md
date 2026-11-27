# Aşama 15: Görsel kalite — rapor

Planlar: `docs/plans/stage-15-visual-quality.md` (ilk plan, 2026-11-20) ve `docs/plans/stage-15-continued.md` (sahibin 2026-11-25 kararlarıyla devam planı). Kararlar ADR-0021 (köşe rengine pişirilmiş CC0 modeller) ve ADR-0022 (dokulu model atlası) içindedir. Dal `stage-15`, 39 commit (`ec9e8c9`…`a400a67`). Push, birleştirme ve yayın yapılmadı.

## Sahibin kuralları (2026-11-25)

- Evlerin dış görünüşü eski prosedürel haliyle kalır.
- Pembe, mor, lila ve pastel yok; erkeksi palet (`src/config/palette.ts`).
- Low-poly yerine daha kaliteli hazır paketler (Poly Haven CC0, doku atlası).
- Odalarda gerçek mobilya; gym, bahçe, park ve lunapark daha ayrıntılı.

## Ne yapıldı

| Parça                | Özet                                                                                                                                                                                                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 15A                  | 12G A bölümü düzeltmeleri, katman başına çizim bütçesi kuralı (low ≤ 120, medium/high ≤ 200).                                                                                                                                                                                                                          |
| 15B–C                | Kenney CC0 modelleri çevrimdışı köşe rengine pişirilir (ADR-0021); meydan: ağaçlar, çitler, çeşme, tezgâhlar, gemiler, kale.                                                                                                                                                                                           |
| 15D′                 | Kenney evleri reddedildi; evler HEAD'deki prosedürel görünüme döndü.                                                                                                                                                                                                                                                   |
| 15P                  | Erkeksi palet, pembe/mor/şeftali yasağı; koruma testi `tests/config/noPink.test.ts` (config, model renk listesi ve `src/three` renklerini tarar).                                                                                                                                                                      |
| 15T                  | Poly Haven PBR modelleri için doku atlası hattı (ADR-0022): renk, normal ve ORM atlası, meshoptimizer ile çevrimdışı sadeleştirme, katman başına `.low.glb`; bir grup = bir çizim.                                                                                                                                     |
| 15G                  | Dört oda Poly Haven mobilyasıyla döşendi, her oda tek atlas grubu; iç mekân resimleri yeniden üretildi.                                                                                                                                                                                                                |
| 15E′ gym             | "Demir salonu": power rack, kablo istasyonu, dambıl rafı, kum torbası, plyo kutuları, savaş halatı, lastik; çelik ve krom malzeme; ayna saten çelik panel.                                                                                                                                                             |
| 15E′ bahçe           | Ateş çukurlu ceviz deck, dört oturulabilir bank, piknik masası, saksı kutuları, alet köşesi, kozalaklılar ve şimşir; bütün bahçe bankları oturulabilir.                                                                                                                                                                |
| 15E′ park            | Lacivert ve yeşil boyalı çelik aletler, paslanmaz parmaklık ve oluk, kauçuk zemin; kılıç, monkey bar ve kamera hataları düzeldi.                                                                                                                                                                                       |
| 15E′ lunapark        | Krom/pirinç dönme dolap, atlı karınca ve gemi; ampul sayısı 97→265 (dolap) ve 32→168 (atlı karınca); dart tezgâhı, fıçı, kasa, fener, tabela; binilmeyen çelik hız treni rayı (`config/lunapark/coaster.ts`, 12G için).                                                                                                |
| 15F                  | Gece ışık havuzları (iskele, lunapark, gym projektörleri, park lambaları, ateş çukuru, dart tezgâhı); gemi ampulleri parlar; kum ve iskele tahtası gece rengi alır.                                                                                                                                                    |
| 15H                  | KayKit uygunluk denetimi geçmedi (chibi tarz, 6,4k üçgen, 41 kemik). Prosedürel karakter iyileştirildi: yuvarlatılmış gövde, sakallı yüz, yaka, pirinç düğmeler, eldiven, çizme, şapka şeridi, kınlı kılıç (2 424 üçgen, tek ağ). Kedi ve köpekler ayrıntılandı.                                                       |
| Denetim düzeltmeleri | Modeller ertelenmiş kalite katmanıyla yüklenir (telefon hafif dosyaları alır); oda ön yükleme yarışı ve çift dispose; atlas normal yönü; gölge dolgusu nötr (koyu kırmızılar mor görünmez, test eklendi); yüksek katmanda shader ön derlemesi; indirme ve pişirme betikleri sertleştirildi; bağlantı rengi çelik mavi. |

## Doğrulama

- `npm run lint`, `typecheck`, `format:check`, `build` temiz. Vitest: 246 dosya, 3 302 test geçti.
- Tam e2e (GPU, 2 worker), denetim düzeltmelerinden önce ve sonra: 724 geçti, 46 atlandı, 0 başarısız. Son düzeltme turundan sonra etkilenen 11 spec (garden, park, lunapark, gym, pier, districts, quality, smoke, scene, a11y, rooms) yeniden koşuldu: 278 geçti, 8 atlandı, 0 başarısız.
- `npm run models:bake` iki kez: çıktı birebir aynı.
- Denetçiler: `code-reviewer`, `three-specialist`, `security-reviewer`, `a11y-perf-auditor`, `ui-design-qa`. Kritik bulgu yok; önemli bulgular bu aşamada düzeltildi (yukarıdaki son satır), kapsam dışı olanlar "Açık kalanlar"da.
- axe (WCAG 2.0/2.1/2.2 A ve AA): ihlal yok. Klavyeyle oda ve yeni bahçe bankı yolu çalışıyor.

## Ölçümler

`scripts/measure-scene-budget.mjs --gpu --viewpoints`, gündüz / gece (çizim çağrısı):

| Görünüm  | low (≤ 120) | medium (≤ 200) | high (≤ 200) |
| -------- | ----------- | -------------- | ------------ |
| spawn    | 91 / 93     | 94 / 96        | 94 / 96      |
| bahçe    | 53 / 56     | 56 / 59        | 56 / 59      |
| park     | 65 / 68     | 65 / 68        | 65 / 68      |
| lunapark | 97 / 100    | 97 / 100       | 97 / 100     |
| gym      | 90 / 92     | 90 / 92        | 90 / 92      |
| iskele   | 65 / 66     | 65 / 66        | 65 / 66      |

- Üçgen: en çok ~126k (low, sınır 160k), ~168k (medium/high, sınır 400k). Telefonda (390×844, DPR 3) gece lunapark 147k: sınırın %92'si.
- İlk 3D yükü: 1,2 MB (low) – 1,9 MB (high); bütün bölgeler ve bir oda dahil 1,2 MB (low telefon) – 2,5 MB (high).
- Odalar: 9–17 çağrı, en çok 62k üçgen (medium).
- Oda giriş-çıkışında bellek bir kez artıp sabit kalır (sızıntı yok).
- Yüksek katman toplam engelleme süresi 3,2–3,8 sn'den 1,1–1,2 sn'ye indi; kalan ~0,8 sn'lik uzun görev ortam haritasının PMREM shader derlemesi.

## Lisanslar

Bütün modeller CC0: Kenney paketleri ve 40+ Poly Haven modeli; satırları `public/models/LICENSES.md`'de, kaynaklar `assets/models/` altında `License.txt` ile.

## Açık kalanlar (sonraki plana)

1. **Kalite koruyucusu:** "yüksek" katman 60 fps'te bile ~10 sn sonra "orta"ya düşüyor (drei `PerformanceMonitor` her yükselişi bir dönüş sayıyor; `QualityGuard.tsx`). Aşama 15'ten önce de vardı.
2. **Kamera engeli:** karakter tezgâh, kozalaklı ya da bahçe kemerinin arkasında kalınca nesne saydamlaşmıyor.
3. **Telefon ve tablet arayüzü:** oda ipucu ses/ayar düğmelerinin altına giriyor, telefonda fare ipuçları görünüyor, Bölgeler menüsü ipucunun ve dünya etiketinin üstüne biniyor, "Odayı gez" düğmesi CV metnini örtüyor.
4. **Odalar:** keskin kenarlı projektör ışık üçgeni; kodla çizilmiş ayaklı lamba Poly Haven mobilyasının yanında sade; Hakkımda ve İletişim düzeni birbirine benziyor; pencere görüntüsü bulanık.
5. **Hâlâ low-poly:** ağaçlar, dağlar, atlı karınca atları.
6. **Ölçüm betiği:** telefon boyutu seçeneği yok; yük satırı "ready"de duruyor; 3,7 MB'lık müzik dosyası kabuk yüküne sayılıyor (başsız tarayıcı otomatik çalıyor).
7. **Next.js 16.4.4** bilinen açıklar taşıyor; düzeltilmiş sürüm 16.4.6. Site bugün etkilenmiyor (kullanılmayan özellikler), yine de yayından önce yükseltilmeli. Karar sahibin.
8. `--color-primary-50…400` tonları hue 226–229° civarında; yalnız 300 çelik maviye çekildi.
