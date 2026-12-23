# Aşama 18: Lunaparkın yenilenmesi — rapor

Plan: `docs/plans/stage-18-lunapark.md`. Kararlar: ADR-0024 (lunapark modelleri), ADR-0019 ve ADR-0020 ekleri. Dal `stage-18`. Push, birleştirme ve yayın yapılmadı.

**Durum (2026-12-24): kod bitti ve kaydedildi, kapanış yarım.** Kalan: iki denetim (erişilebilirlik/performans ve tasarım), son kodla tam e2e koşusu, bu raporun son hali.

![Masaüstünde önce ve sonra](stage-18/before-after-desktop.jpg)

![Telefonda önce ve sonra](stage-18/before-after-phone.jpg)

## Ne yapıldı

| Parça | Özet                                                                                                                                                                                                                  |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 18A   | İndirilen 20 Sketchfab modelinden 19'u siteye hazırlandı: 27 parça, her birinin masaüstü ve telefon sürümü var. Renk resimleri tek ortak resimde. Yazar ve kaynaklar `/kaynaklar` sayfasında.                         |
| 18B   | Yeni yerleşim: dönme dolap, atlı karınca, gondol, sirk çadırı, korku evi, basket ve kapma makinesi, yiyecek arabaları, tezgâhlar, balonlar. Taş yollar, ampullü tabelalar, gece ışıkları. Gondola merdivenle çıkılır. |
| 18C   | Hızlı tren: tepeli ve taklalı gerçek ray. Tren kendi ağırlığıyla hızlanıp yavaşlar, kamera izler.                                                                                                                     |
| 18D   | Çarpışan oto: bir araba ziyaretçinin, dördü bilgisayarın. Klavyeyle ya da piste tıklayarak sürülür.                                                                                                                   |
| 18E   | Balon vurma: 8 ok, 18 balon, 45 saniye (istenirse süresiz). Altı balon vuran peluş ayıcık kazanır, ayıcık tezgâhta durur. Fare, dokunma ve klavye ile oynanır.                                                        |

## Denetimlerden çıkıp düzeltilenler

- **Telefon bütçesi.** Spor salonunun kapısından bakışta 123 çizim çağrısı vardı (sınır 120), meydanın batı ucunda üçgen sınırı aşılıyordu. Telefonda küçük süsler daha yakından gizlenir, uzak dağlar, saksılar, bahçe tarhları ve spor aletleri biraz sadeleşti. Çok uzaklaşınca küçük süs hiç çizilmez.
- **Çarpışan otoda** pistin biraz dışına tıklamak turu bitirmiyor. Balon oyununda da ıskalayan bir tıklama oyunu bitirmez.
- **Bekleme nedeni yazılır.** Lunapark henüz hazır değilse ya da araba yerine dönüyorsa karakter kapıda bekler ve nedeni ekranda yazar.
- **"Hareketi azalt" hızlı treni kapıda beklerken açılırsa** tren kalkmaz, karakter nedenini öğrenir.
- **Marka yazıları.** Sosisli arabasındaki gerçek içecek logoları okunmayacak kadar küçültüldü.
- **Kaynaklar sayfası** artık lunaparkı da anıyor. Kaynağında yazar adı olmayan bir modeli hazırlama betiği reddeder.

## Ölçümler

Çizim (gece, çizim çağrısı / üçgen):

| Görünüm  | Telefon (`low`, sınır 120 / 160 bin) | Masaüstü (`high`, sınır 200 / 400 bin) |
| -------- | ------------------------------------ | -------------------------------------- |
| spawn    | 101 / 137 bin                        | 94 / 131 bin                           |
| garden   | 55 / 103 bin                         | 58 / 147 bin                           |
| park     | 47 / 79 bin                          | 69 / 199 bin                           |
| lunapark | 91 / 141 bin                         | 108 / 369 bin                          |
| gym      | 116 / 125 bin                        | 103 / 271 bin                          |
| pier     | 42 / 55 bin                          | 67 / 169 bin                           |

- Yürünebilen bütün noktalar 5 m aralıkla hesaplandı. Tarayıcıda ölçülen en ağır yerler: telefonda meydanın batı ucu 158 bin üçgen; yan tutulan telefonda lunapark kapısı 120 çağrı (tam sınırda); masaüstünde uzaklaştırılmış lunapark 120 çağrı, 382 bin üçgen.
- Açılışta meydandan önce inen veri artmadı; lunapark modelleri meydandan sonra iner.
- Ekran kartı belleği: ortak renk resmi masaüstünde 21 MB, telefonda 5 MB. Oda görünümünün resim bütçesi masaüstünde 100 MB'tan 122 MB'a çıktı, telefonda değişmedi (60 MB).

## Doğrulama

- Son kodla `tsc`, ESLint, `build` ve `check:three-chunks` temiz.
- Vitest: son iki performans değişikliğinden önce tam koşu 265 dosya, 3608 test, hepsi geçti. Sonrasında yalnız 3D, ayar ve betik testleri koşuldu (169 dosya). Tek kalan, yeni eklenen saksı testinin fazla dar sınırıydı; düzeltildi ve geçti.
- Tam e2e koşusu **kapanış düzeltmelerinden önceki** kodla yapıldı: lunapark 26 geçti, 4 atlandı; kalanlar 725 geçti, 48 atlandı, 1 kaldı (spor salonunun telefon bütçesi, 123 çağrı). Yeni derlemede aynı yer 116 çağrı ölçüldü, testin kendisi henüz yeniden koşulmadı.
- Güvenlik, kod ve 3D denetçileri çalıştırıldı, kritik bulgu yok. Erişilebilirlik ve tasarım denetimleri yarıda durduruldu, sonuçları yok.

## Varsayımlar

- Steampunk tezgâh kullanılmadı: durduğu ada olmadan parçalanıyor.
- Korku evi, basket ve kapma makinesi süstür, oynanmaz.
- Yeni aletlerin sesi yok.
- Hızlı tren "Hareketi azalt" açıkken binişe kapalıdır.

## Açık kalanlar (sonraki plana)

1. Kapanışın kalanı: yukarıdaki iki denetim, tam vitest ve tam e2e koşusu.
2. Yan tutulan telefonda lunapark kapısı 120 çağrıyla tam sınırda: yeni eşya eklemeden önce yer açılmalı (üç çarpışan oto çizimi birleştirilebilir).
3. Kullanılmayan ham CC0 dosyaları (`assets/models/coaster-kit/` ve `assets/models/polyhaven/dartboard/`) silinebilir; sahibine sorulacak.
