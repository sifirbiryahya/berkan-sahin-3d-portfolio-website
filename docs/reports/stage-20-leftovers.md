# Aşama 20: Birikmiş kusurların kapatılması — rapor

Plan: `docs/plans/stage-20-leftovers.md`. Kararlar: ADR-0011, ADR-0012, ADR-0017 ve ADR-0019 ekleri. Dal `stage-20`. Yayın kararı (2026-12-25): testler geçince `main` ile birleştirilir ve Vercel yayımlar.

![Önce ve sonra (solda Aşama 19, sağda Aşama 20)](stage-20/before-after-desktop.jpg)

## Ne yapıldı

| Parça | Özet                                                                                                                                                                                                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 20A   | Yer açıldı: dik telefonda spor salonu 116'dan 109 çizim çağrısına, masaüstünde lunapark 370 binden 326 bin üçgene indi. Bir kez okunan 475 bin üçgenin nedeni bulundu (aşağıda).                                                                                            |
| 20B   | Yiyecek arabaları Türkçe: PATLAMIŞ MISIR, KAHVE, SOSİSLİ. Büyük İ öbür harflerle aynı boyda. Telefonda tabela harfleri kalınlaştı. KORKU EVİ levhası direklere oturdu, oyuncak kapma makinesi kaydırıldı. Gece kenar taşları siyah kalmıyor, iki lamba düz sarı parlamıyor. |
| 20C   | Gece makine salonunun ışığı eşitlendi. Projektörün ışığı yumuşak sönüyor, ayaklı lamba yenilendi, pencere manzarası netleşti.                                                                                                                                               |
| 20D   | İki alet arasında yürürken kamera gidip gelmiyor, korku evinin ve çadırın içine girmiyor. Kalite elle değişince eski dünya, yenisinin dosyaları inene kadar ekranda kalıyor. "Hareketi azalt" hareketin ortasında da hemen uygulanıyor.                                     |
| 20E   | Dar ekranda ve büyük yazıda balon paneli tek satıra iniyor, alt çubuk çakışmıyor. Kullanılan aletin adı "Kalk" düğmesinin yanında. `/kaynaklar` sayfasında lisans her başlıkta bir kez yazıyor.                                                                             |
| 20F   | İç sayfalarda 3D desteği denemesi boş ana ertelendi. İlk dokunuş "Müziği kapat" ise müzik inmiyor. Ölçüm betiği müziği ayrı satırda yazıyor.                                                                                                                                |

Basket makinesine ve oda düzenlerine dokunulmadı.

## Denetimlerde ve ölçümde çıkıp düzeltilenler

- **Odaya ilk girişte 3,8 saniyelik donma (ölçüm).** Odanın ve pencereden görünen meydanın gölgelendiricileri sırayla, sayfayı bekleterek derleniyordu. Artık kapının ışığı ekranı kaplarken arka planda derleniyor.
- **Bağlantı koptuğunda yarım dünya (iki kod denetimi).** Kalite değişirken modeller inemezse tam dünya, basit yedek çizimlerle değiştiriliyordu. Artık eski dünya kalıyor.
- **Odadayken kalite değişince pencere kararabiliyordu (3D denetimi).** Yeni manzara çizilene kadar eskisi camda kalıyor.
- **Balon oyununda Escape bir kez boşa gidiyordu (kod denetimi).** Açıklama açıkken ok atılınca, kapanmış açıklama tuşu yutuyordu.
- **Oda açılırken başka sekmeye geçmek** odayı kapatıp 2D sayfaya döndürebiliyordu; süre artık yalnız sekme görünürken işliyor.
- **"Odayı gez" telefonda metni örtüyordu (tasarım denetimi).** Düğme artık sayfanın üstündeki boş sırada, sayfayla birlikte kayıyor; beş ekran boyunda hiçbir şeyin üstüne binmiyor.
- **KAPMACA telefonda okunmuyordu (tasarım denetimi).** Makinenin üstünde büyük harfli bir levhası var.
- **Telefonda yazı büyütülünce iç sayfaların alt menüsü ekrandan taşıyordu (erişilebilirlik denetimi, kritik; bu aşamadan eski).** "İletişim" ve "Meydana Dön" görünmüyordu. Beş kelime sığmayınca menü yalnız simgeye iniyor, adlar ekran okuyucuda kalıyor.
- **Odadaki araç çubuğu %200 yazıda ses ve ayar düğmelerinin altına giriyordu (erişilebilirlik denetimi).** Artık onların altında ya da yanında duruyor, sığmayan kısmı kendi içinde kayıyor.
- **%200 yazıda üç sayfa yana taşıyordu** (`/kaynaklar`, `/paylasimlar`, `/hakkimda`). Yedi iç sayfada taşma kalmadı.
- **İletişim formu (güvenlik denetimi):** sunucu başına günde en çok 20 e-posta (ADR-0007 eki). Asıl koruma, yayında Vercel güvenlik duvarına eklenecek kuraldır (`docs/DEPLOY.md`, bölüm 7).
- **Tarayıcı uyarıları.** Derlenmesi bitmeden silinen programlar, yavaş anlarda konsola hata yazdırabiliyordu. Bir e2e koşusunda bir kez görüldü. Silme artık derlemenin bitmesini bekliyor. Hata isteyerek yeniden üretilemedi; bu yüzden düzeltme birim testiyle sınandı.

## Ölçümler

**Donma** (bu bilgisayar, soğuk gölgelendirici önbelleği, en uzun tek kare):

|                                     | Önce       | Sonra      |
| ----------------------------------- | ---------- | ---------- |
| Meydandan ilk odaya giriş, masaüstü | 3843 ms    | 272 ms     |
| Meydandan ikinci odaya, masaüstü    | 794 ms     | 164 ms     |
| Meydandan ilk odaya giriş, telefon  | ölçülmedi  | 173 ms     |
| Açılış, telefon görünümü            | 117–126 ms | 111–140 ms |
| Açılış, masaüstü                    | 113–160 ms | 112–158 ms |

**Çizim** (gece, çizim çağrısı / üçgen; gündüz benzer ya da düşük):

| Görünüm  | Telefon (`low`, sınır 120 / 160 bin) | Masaüstü (`high`, sınır 200 / 400 bin) |
| -------- | ------------------------------------ | -------------------------------------- |
| spawn    | 101 / 139 bin                        | 94 / 131 bin                           |
| garden   | 55 / 100 bin                         | 58 / 147 bin                           |
| park     | 46 / 73 bin                          | 69 / 201 bin                           |
| lunapark | 88 / 131 bin                         | 107 / 326 bin                          |
| gym      | 109 / 125 bin                        | 104 / 274 bin                          |
| pier     | 42 / 53 bin                          | 67 / 130 bin                           |

**475 bin üçgen:** yüksek kalitede sayaç, sabit gölgenin yeniden çizildiği kareyi de topluyor. Yalnız o karede görülen bir sayım etkisi; her karede çizilen miktar yukarıdaki tablodadır.

**"Yüksek kalite 10 saniyede ortaya düşüyor" (Aşama 15):** yinelenmedi, 70 saniye boyunca 60 kare/saniye ile yüksekte kaldı. Madde kapandı. Pencere başka bir pencerenin arkasında kalırsa kalite yine düşebilir.

Tablodaki lunapark değeri varış noktasıdır. Lunaparkın güneyinde, tam yakınlaştırmada en yoğun kare 367 bin üçgendir; sınırın altındadır.

## Doğrulama

- **Birim testleri:** 281 dosya, 3760 test geçti. Lint, typecheck, biçim denetimi, derleme ve `check:three-chunks` temiz.
- **Tam e2e** (880 test, ekran kartıyla): 820 geçti, 54 atlandı, 6 kaldı. Kalanlar iki ekran boyunda aynı 3 test: ağın durulmasını bekliyorlardı, uzun müzik dosyası ise çaldıkça iniyor. Sitede hata değildi; ağın durulmasını bekleyen testler artık müziği kapatıyor. Değişen yedi dosya yeniden koştu: 293 geçti, 7 atlandı, kalan yok.
- **Müzik dosyası olmadan derlenen site:** müzik düğmesi ve ayarları görünmüyor, dosya istenmiyor, konsolda hata yok; masaüstünde açılış, erişilebilirlik ve ekran boyu testleri geçti (112).
- **Çizim bütçesi:** üç kalite katmanında, gündüz ve gece sınırların altında.
- **Denenemeyen:** gerçek telefon, iOS Safari ve gerçek ekran okuyucu.

## Varsayımlar

- Dar ekranda balon paneli kapalı başlar; oyun ilk okla açıklama okunmadan da oynanabilir.
- Hedeflenen "en çok 110 çağrı" ve "en çok 340 bin üçgen" varış noktalarında ölçülür.

## Açık kalanlar (sonraki plana)

Görsel:

1. Gece spor salonunda zemin eşit aydınlık, ama aletler siluet gibi koyu kalıyor.
2. Gece odaların zemininde sıcak güneş lekesi duruyor, pencerede ise gece gökyüzü var. Bu aşamadan eski.
3. Yiyecek arabalarının tabelaları gece masaüstünde fazla parlıyor. HIZLI TREN tablette, GYM yazısı her boyda zayıf okunuyor.
4. Dik telefonda ÇARPIŞAN OTO'nun bir kısmı geminin iskeletinin arkasında. Hızlı trenin destekleri uzaktan hâlâ kesik görünüyor.
5. Balon tezgâhı ve KAHVE levhası, tam yakınlaştırmada kuzeyden bakınca karakteri örtebiliyor.
6. İletişim odasındaki duvar ve masa fenerleri eski biçimde kaldı (oda düzenlerine dokunulmadı).
7. Atlı karıncaya binerken "Bahçe" etiketi görüntünün üstünde duruyor.

Kullanım ve erişilebilirlik:

8. 667x375 ekranda yazı %200 iken balon paneli 18 balonun 9'unu örtüyor; klavyeyle oynanır. 320x256 pencerede açılan panel ses ve ayar düğmelerini örtüyor.
9. %200 yazıda 3D etiketler ad kartıyla çakışabiliyor. Aynı yazı boyunda, 390 px telefonda "Odayı gez" sayfa kaydırılana kadar başlığı ya da ses düğmesini örtebiliyor.

Performans:

10. Düşükten yükseğe ilk geçişte 1,7–2 saniyelik iki takılma var.
11. Oda belleği hesabı pencere manzarasının derinlik tamponlarını saymıyor (yaklaşık 6–8 MB). Yüksek kalitede sınıra 1,3 MB kaldı.
12. Lunaparkın kendi üçgen sınırı neredeyse dolu: yeni eşyadan önce yer açılmalı.

Ağaçlar, dağlar ve çimen Aşama 21'dedir.
