# Aşama 16: Gerçek gym — rapor

Plan: `docs/plans/stage-16-gym.md` (onay 2026-12-03). Kararlar: ADR-0023 (Sketchfab CC BY modeller) ve ADR-0019 eki (telefonda küçük eşyanın gizlenmesi). Dal `stage-16`. Push, birleştirme ve yayın yapılmadı.

**Durum (2026-12-22): taslak.** Son iki denetimin (erişilebilirlik/performans, arayüz) bulguları henüz düzeltilmedi; liste `docs/plans/stage-16-progress.md` dosyasının son maddesinde.

## Ne yapıldı

| Parça | Özet                                                                                                                                |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 16A   | Model hattı büyük Sketchfab dosyalarını okur, sadeleştirir, parçalara ayırır ve sıkıştırır. Yeni bağımlılık yok.                    |
| 16B   | 19 kaynaktan 21 model (yaklaşık 3 milyon üçgenden model başına en çok 6 bine). Atıf sayfası `/kaynaklar`, Ayarlar panelinden bağlı. |
| 16C   | Gym güneye uzadı: tenteli makine salonu. Platformdaki bench, squat rack, dambıl rafı ve kablo istasyonu gerçek modellerle değişti.  |
| 16D   | İstasyonlar veriyle tanımlanır; 13 yeni hareket. Barlar, dambıllar, EZ bar ve lat pulldown barı karakterle birlikte hareket eder.   |
| 16E   | "Aletler" menüsünde 16 istasyon: serbest ağırlık, makineler, kardiyo.                                                               |
| 16F   | Görsel kontrol: dolu dambıl rafları ve dambıl alanı, açık renk salon zemini. Telefon bütçesi düzeltildi.                            |

Next.js 16.4.4, bilinen açık yüzünden derlenmiyordu; sahibin onayıyla 16.4.6'ya yükseltildi. `npm audit`: 0 açık.

## Ölçümler (gece, çizim çağrısı / üçgen)

| Görünüm  | Telefon (`low`, sınır 120 / 160 bin) | Masaüstü (`medium`, sınır 200 / 400 bin) |
| -------- | ------------------------------------ | ---------------------------------------- |
| spawn    | 101 / 151 bin                        | 96 / 133 bin                             |
| lunapark | 82 / 140 bin                         | 103 / 238 bin                            |
| gym      | 108 / 131 bin                        | 95 / 226 bin                             |

Düzeltmeden önce telefonda gym 126 çağrı, lunapark 177 bin üçgendi. Telefonun meydandaki üçgen payı dar: sınırın %94'ü.

Gym'in kendisi: 21 çizim çağrısı (sınır 30).

## Doğrulama

- `npm run lint`, `typecheck`, `format:check`, `build` temiz. Vitest: 250 dosya, 3 442 test geçti. `npm audit`: 0 açık.
- Tam e2e (GPU, 3 worker): 736 geçti, 48 atlandı, 0 başarısız.
- `npm run models:bake` yeniden koşuldu: çıktı birebir aynı.
- 16 istasyonun hepsi kullanımdayken üç açıdan fotoğraflandı: eller, oturma ve ayaklar yerinde.

## Denetimler

- `three-specialist`: 1 kritik bulgu, düzeltildi. Squat, pec deck ve lat pulldown'dan sonra karakterin kolları bükülü kalıyordu (`resetPose`).
- `code-reviewer` ve `security-reviewer`: kritik bulgu yok; önemli bulgular düzeltildi.

## Lisanslar

Yeni modellerin hepsi CC BY 4.0; atıflar `public/models/LICENSES.md`'de ve sitede `/kaynaklar` sayfasında. İki model (`gym_equipment`, `treadmill_machine`) Sketchfab'de "NoAI" notu taşıyor; sahibi riski bilerek kabul etti. Ham dosyalar (315 MB) git'te değil, indirme linkleri `LICENSES.md`'de.

## Bilinen sınırlar

1. Pec deck, oturarak çekiş, leg press, bacak uzatma ve bacak bükme makinelerinde yalnız karakter hareket eder, makine sabit durur.
2. Modellerin dokuları atıldı; makineler düz renklidir. Karşılığında marka logoları yok ve çizim çağrısı artmıyor.
3. Ücretsiz omuz makinesi bulunamadı; omuz press dik sehpada dambılla yapılır.
4. Eğik bench, Roman chair, Power Tower, kablo istasyonu, dolaplar ve su sebili dekordur.
5. `SquareLifeDriver.tsx` içindeki `targetPoint` her karede küçük bir nesne ayırır.
