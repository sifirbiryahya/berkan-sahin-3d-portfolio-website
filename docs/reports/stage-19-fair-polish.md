# Aşama 19: Lunaparkın son rötuşları ve akıcı açılış — rapor

Plan: `docs/plans/stage-19-fair-polish.md`. Kararlar: ADR-0024 (resme yazı kapatma, kalın telefon direkleri), ADR-0017 ve ADR-0019 ekleri. Dal `stage-19`. Push, birleştirme ve yayın yapılmadı.

![Önce ve sonra (solda Aşama 18, sağda Aşama 19)](stage-19/before-after-desktop.jpg)

## Ne yapıldı

| Parça | Özet                                                                                                                                                                                                                 |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 19A   | Telefonda yer açıldı: uzaktaki evler tek parça çizilir, uzaktan bir piksel kalan çiçekler ve küçük modeller gizlenir.                                                                                                |
| 19B   | Tabelalar Türkçe: KORKU EVİ, SİRK, BİLET, KAPMACA. Gişedeki yabancı logolar kapatıldı. Yollar taş dokulu ve belirgin koyu; ek çizim çağrısı yok.                                                                     |
| 19C   | Atlı karınca karakteri örtünce kamera yükselir. Hızlı trenin direkleri telefonda kalınlaştı, balon tezgâhının kumaşı netleşti, çarpışan otonun gece ışığı yumuşadı, telefonda karakterin halkası gece belirginleşti. |
| 19D   | Açılıştan sonraki donma giderildi. Müzik ilk dokunuşta iner. Bölge hazır değilken "Bölge yükleniyor…" yazar. Otomatik kalite sonradan yavaşlayan cihazı da izler.                                                    |
| 19E   | Balon oyununun paneli hiçbir balonu örtmez (667x375 dahil). `/kaynaklar` "Spor salonu" ve "Lunapark" başlıklarına ayrıldı.                                                                                           |

Basket makinesine sahibin kararıyla dokunulmadı.

## Denetimlerden çıkıp düzeltilenler

- **Kamera arkaya dönebiliyordu (kod incelemesi).** Tam yakınlaştırılmış geniş pencerede atlı karıncanın yanından geçerken görüntü çeyrek saniye ters dönüyordu. Kamera artık yalnız yönünü eğer; test bütün yakınlaştırma aralığını tarar.
- **Yakalanamayan hata (kod incelemesi).** Gölgelendiriciler derlenirken kalite değişirse three'nin bekleme döngüsü hata atıyordu. Bekleme artık bizde (`programsReady`).
- **Kapıdan dümdüz yürüyünce karakter hâlâ kayboluyordu (tasarım denetimi).** Kamera artık çatının tepesini ve köşkün şemsiyesini de aşar. Köşkün önüne pirinç direkli kısa bir halat kondu: şemsiyenin altına girilmez.
- **Çadırın girişindeki koyu leke** önündeki ışık direğinin gölgesiydi; direk kaydırıldı.
- **BİLET** levhanın ortasına alındı, yan levhanın üstündeki beyaz çizgi kapandı.
- **İ harfi** küçük "i" gibi okunuyordu, artık büyük harf gibi.
- **Balon oyununda "Yeniden oyna"ya klavyeyle basınca** seçili balon panelin görünmeyen kısmında kalıyordu; artık kayarak görünür (erişilebilirlik denetimi).
- **"Bölgeler" listesi %400 yakınlaştırmada** ekranın üstünden taşıyordu; artık kayar.
- **Kapatılacak yazının malzeme adı yanlışsa** hazırlama betiği artık hata verir; eskiden İngilizce yazı sessizce geri gelebilirdi.

## Ölçümler

**Açılıştan sonraki en uzun donma** (bu bilgisayar, soğuk gölgelendirici önbelleği, hedef 200 ms altı):

|                              | Önce       | Sonra      |
| ---------------------------- | ---------- | ---------- |
| Telefon görünümü             | 803–833 ms | 117–126 ms |
| Masaüstü                     | 760–891 ms | 113–160 ms |
| Telefon, işlemci 4 kat yavaş | ölçülmedi  | 187 ms     |

**Çizim** (gece, çizim çağrısı / üçgen; gündüz hepsi biraz daha düşük):

| Görünüm  | Telefon (`low`, sınır 120 / 160 bin) | Masaüstü (`high`, sınır 200 / 400 bin) |
| -------- | ------------------------------------ | -------------------------------------- |
| spawn    | 101 / 137 bin                        | 94 / 131 bin                           |
| garden   | 55 / 100 bin                         | 58 / 147 bin                           |
| park     | 45 / 72 bin                          | 69 / 201 bin                           |
| lunapark | 88 / 130 bin                         | 107 / 370 bin                          |
| gym      | 116 / 124 bin                        | 103 / 273 bin                          |
| pier     | 42 / 53 bin                          | 67 / 169 bin                           |

Yan tutulan telefonda lunapark 119 çağrı / 158 bin üçgenden 94 / 147 bine indi (hedef 115 / 150 bin); son düzeltmelerden sonra 92 / 144 bin ölçüldü. Lunaparkın ortak renk resmi 452 KB'tan 422 KB'a, telefonda 166 KB'tan 154 KB'a indi.

Yavaşlatılmış telefonda yükleme ekranı kapanırken, yani sahne hazır olmadan hemen önce ya da o anda, 233–299 ms'lik bir duraklama daha var; yukarıdaki sayılar hazır olduktan sonrasıdır.

## Doğrulama

- Son kodla tür denetimi, ESLint, `build` ve `check:three-chunks` temiz.
- Vitest: 272 dosya, 3685 test, hepsi geçti.
- Tam e2e (ekran kartıyla, 26 dakika): 777 geçti, 54 atlandı, 1 kaldı. Kalan, telefondaki kontrol ipucu testiydi: yürüme sayacını bir kare erken okuyordu. Site kodu değişmedi; test beklemeli okumaya çevrildi ve tek başına yeniden koşuldu, tam e2e tekrarlanmadı.
- Kod, tasarım ve erişilebilirlik/performans denetçileri çalıştı. Kritik bulguları düzeltildi. axe hiçbir ekranda ihlal bulmadı, bellek sızmadı.
- Denenmeyenler: gerçek telefon, iOS Safari ve gerçek ekran okuyucu.

## Varsayımlar

- "THE CLAW" için Türkçe ad "KAPMACA" seçildi.
- Müzik hiçbir tarayıcıda ilk dokunuştan ya da tuştan önce başlamaz.
- Köşkün önündeki halat yeni bir süstür: "görünmez duvar olmasın" kuralı için çizildi.

## Açık kalanlar (sonraki plana)

Görsel:

1. Yiyecek arabalarında İngilizce yazılar kaldı (patlamış mısır, kahve, sosisli).
2. Dik tutulan telefonda SİRK ve BİLET okunamayacak kadar küçük; HIZLI TREN, BALON ve ÇARPIŞAN OTO uzaktan bozuluyor. Hızlı trenin en alttaki ince destekleri hâlâ kesik görünüyor.
3. Yolların kenar taşları gece neredeyse siyah. Dönme dolabın önündeki iki lamba gece düz sarı parlıyor.
4. KORKU EVİ levhası havada duruyor gibi: iki kısa direk yeter. KAPMACA'nın son harflerini basket makinesi örtüyor.
5. Korku evinin kuzeyinde, tam yakınlaştırmada kamera evin dikenlerinin içine giriyor.

Kullanım ve erişilebilirlik:

6. Yan tutulan telefonda yazı %200 büyütülünce balon oyununun paneli ekrandan çıkıyor (%150'de görünüyor). Planın 19E.2 maddesi bu durumda karşılanmadı: panel, "Aletler" ve "Çık" düğmeleri birlikte sığmıyor. Dik telefonda ise panel balonların çoğunu örtüyor; klavyeyle oynanır.
7. 320 px genişlikte üç balon ad kartının arkasında kalıyor. %200 yazıda alt çubuğun etiketleri üst üste biniyor.
8. İlk dokunuş "Müziği kapat" düğmesiyse indirme yine de başlayabilir (ses çıkmaz).

Performans:

9. 3D desteği denemesi (`src/lib/webgl.ts`) iç sayfalarda yeni açılan tarayıcıda 0,3 saniye tutuyor: boş ana ertelenebilir.
10. Dik telefonda spor salonu 116 çağrı (sınır 120). Masaüstünde lunapark 370 bin üçgen (sınır 400 bin). Yeni eşyadan önce yer açılmalı. Bir yürüyüşte bir an 475 bin üçgen okundu; on yürüyüşte tekrarlanmadı, nedeni bilinmiyor.

Aşama 17'den kalanlar: elle kalite değişiminde bölgelerin kaybolması, iki alet arasında kameranın gidip gelmesi, gece spor salonunun ışığı. Yayın hazırlığı: iletişim formuna günlük sınır ve KVKK metninin sahibince okunması.
