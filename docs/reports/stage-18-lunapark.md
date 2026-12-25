# Aşama 18: Lunaparkın yenilenmesi — rapor

Plan: `docs/plans/stage-18-lunapark.md`. Kararlar: ADR-0024 (lunapark modelleri), ADR-0019 ve ADR-0020 ekleri. Dal `stage-18`. Push, birleştirme ve yayın yapılmadı.

**Durum (2026-12-24): bitti.** Bütün denetimler ve testler son kodla tamamlandı.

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
- **Telefondaki modeller (tasarım denetimi).** Sirk çadırının çizgileri kaybolmuştu, korku evinin kapısı yoktu: üçgen hakkını yüzlerce minik ampul ve harf yiyordu. Bunlar artık yalnız telefon sürümünden çıkarılıyor (`lowDrop`, ADR-0024), çadır ve ev yerine oturdu.
- **Telefonda tabelalar okunuyor.** Ampuller bir pikselden küçüktü; `low` katmanda harfler dolu çizgidir ve daha az üçgen harcar.
- **"ÇARPIŞAN OTO" tabelası** dönme dolaptan inen karakteri kapatıyordu, duvarın üstüne indirildi.
- **Kazanılan ayıcık** gece simsiyah görünüyordu, artık balonlar gibi aydınlık. Işık zincirinin ampulleri küçüldü (yakından ekranı kaplıyordu). Doğu yolunun ağzındaki bank kaydırıldı.
- **Balon oyununun paneli (erişilebilirlik denetimi)** %400 yakınlaştırmada ekranın üstünden taşıyordu, artık sığıyor ve testi var. 45 saniyelik süre ve süresiz seçenek ekran okuyucuya da söyleniyor, ipucu klavyeyi anıyor, balon noktalarının görünür bir çerçevesi var.
- **"Araba yerine dönüyor" notu** binilince kayboluyor.
- **Spor salonunun ayna camı** uzaktan çizilmiyor: yan tutulan telefonda lunaparktan çıkarken bir an 121 çağrı ölçülmüştü.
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

- Yürünebilen bütün noktalar 5 m aralıkla hesaplandı. Tarayıcıda ölçülen en ağır yerler: telefonda meydanın batı ucu 158 bin üçgen; yan tutulan telefonda lunapark kapısı 119 çağrı, 158 bin üçgen, lunaparktan spor salonuna yürürken en çok 120 çağrı (sınırda); masaüstünde uzaklaştırılmış lunapark 120 çağrı, 382 bin üçgen.
- Açılışta meydandan önce inen veri artmadı; lunapark modelleri meydandan sonra iner.
- Ekran kartı belleği: ortak renk resmi masaüstünde 21 MB, telefonda 5 MB. Oda görünümünün resim bütçesi masaüstünde 100 MB'tan 122 MB'a çıktı, telefonda değişmedi (60 MB).

## Doğrulama

- Son kodla `tsc`, ESLint, `build` ve `check:three-chunks` temiz.
- Vitest, son kod: 265 dosya, 3624 test, hepsi geçti.
- Tam e2e, son kod (ekran kartıyla): 753 geçti, 53 atlandı, 0 kaldı (27 dakika). Spor salonunun telefon bütçesi de geçti (116 çağrı).
- Beş denetçinin hepsi çalıştı. Açık kritik bulgu yok; axe hiçbir ekranda ihlal bulmadı, bellek beş tur oyun ve ev ziyaretinde sızmadı.
- Denenmeyenler: gerçek ekran okuyucu, gerçek telefon ve iOS Safari.
- Kullanılmayan ham CC0 dosyaları sahibinin onayıyla silindi: `polyhaven/dartboard/` ve `coaster-kit/` içindeki 10 model.

## Varsayımlar

- Steampunk tezgâh kullanılmadı: durduğu ada olmadan parçalanıyor.
- Korku evi, basket ve kapma makinesi süstür, oynanmaz.
- Yeni aletlerin sesi yok.
- Hızlı tren "Hareketi azalt" açıkken binişe kapalıdır.

## Açık kalanlar (sonraki plana)

Bu maddeler Aşama 19'da ele alındı (`docs/reports/stage-19-fair-polish.md`).

Tasarım, sahibin tercihine bağlı:

1. İngilizce tabelalar: "FUN HOUSE", "CIRCUS", "TICKETS", "THE CLAW", "BASKETBALL". Türkçesi yazılabilir ya da yazılar silinebilir.
2. Yollar taş değil düz krem rengi görünüyor: taş dokusu ve daha koyu ton.
3. Basket makinesi parlak kırmızı-pembe, sitenin renklerine uymuyor. **Sahibin kararı (2026-12-24): olduğu gibi kalır.**

Görsel ve kullanım:

4. Masaüstünde kapıdan içeri yürürken atlı karıncanın çatısı karakteri kısa süre kapatıyor.
5. Telefonda hızlı trenin ince beyaz direkleri kesik kesik görünüyor (bir pikselden ince).
6. Balon tezgâhının kumaşı oyun sırasında yakından bulanık.
7. Yan tutulan küçük telefonda (667x375) oyun paneli 18 balonun 6'sını örtüyor; yazı %200 büyütülünce 390 px genişlikte bazı etiketler taşıyor.
8. Küçükler: Ç ve Ş'nin çengeli uzaktan seçilmiyor, çarpışan otonun gece ışığı sert, gündüz beyaz çizgiler parlıyor, çadırın girişinde koyu bir leke var, `/kaynaklar` listesi bölümlere ayrılmamış.

Performans:

9. Yan tutulan telefon hem çağrıda hem üçgende sınırda (120 / 158 bin): yeni eşyadan önce yer açılmalı.
10. İlk açılışta, sahne hazır olduktan yaklaşık 2 saniye sonra 0,7-1,1 saniyelik takılma var (bu aşamadan önce de vardı; gölgelendirici derlemesi).
11. Arka plan müziği (3,8 MB) telefonda da kendiliğinden iniyor: ilk dokunuşta inebilir.
