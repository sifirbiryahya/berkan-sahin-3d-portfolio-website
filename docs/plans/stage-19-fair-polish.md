# Aşama 19: Lunaparkın son rötuşları ve akıcı açılış

Onay: 2026-12-24. Dal: `stage-19` (`stage-18` üstünden).

## Bağlam

Aşama 18 lunaparkı yeniledi ve 11 açık madde bıraktı. Sen ikisine evet, birine hayır dedin:

- **Evet:** İngilizce tabelalar Türkçe olacak; yollar taş dokulu ve daha koyu olacak.
- **Hayır:** Basket makinesine dokunulmayacak. Üstündeki "BASKETBALL" yazısı da kalır.

Bu aşama bu iki işi yapar ve 18'in kalan maddelerini kapatır. 17'nin açık listesinden de ziyaretçinin en çok fark edeceği dört maddeyi alır. Yeni oyuncak ya da yeni bölge eklenmez.

**Neden önce yer açılıyor?** Yan tutulan telefonda çizim çağrısı (ekran kartına her karede verilen "şunu çiz" komutu) 120'de 120, üçgen sayısı 160 binde 158 bin. Tabelaların birkaç yüz üçgeni bile sınırı aşabilir.

## Bölümler

### 19A: Telefonda yer açmak

1. Lunaparkta yan tutulan telefonda hangi parçanın kaç çağrı ve kaç üçgen tuttuğu ölçülür.
2. En pahalı ve en az görünen parçalar azaltılır. Araçlar hazır: `lowDrop` (telefon modelinden küçük parça atma, `src/config/models.manifest.json`), `lowTriangles`, `DISTRICT_DETAIL_FLAG` (uzaktan gizleme).
3. **Hedef:** en yoğun görünüm en çok 115 çağrı ve 150 bin üçgen. `src/config/budget.ts` sınırları değişmez. Hedef tutmazsa 19B'deki yazılar telefonda daha sade çizilir ve sana söylerim.

### 19B: Türkçe tabelalar ve taş yollar

| Bugün          | Yeni      | Nasıl                                                            |
| -------------- | --------- | ---------------------------------------------------------------- |
| FUN HOUSE      | KORKU EVİ | Model yazısı (`FUN HOUSE_tinsel_0`) atılır, ampullü tabela konur |
| CIRCUS (çadır) | SİRK      | Model yazısı (`lambert7`) atılır, var olan levhaya yazılır       |
| TICKETS (gişe) | BİLET     | Gişenin yazısı kaldırılır, küçük tabela konur                    |
| THE CLAW       | KAPMACA   | Resimdeki yazı kapatılır, küçük tabela konur                     |

"KAPMACA" benim önerim; başka bir ad istersen onu yazarım. Gişenin resmindeki küçük "CIRCUS" ve "BUSHKILL PARK" amblemleri de kapatılır.

1. Yazılar var olan `tierSign` ile yazılır (`src/three/builders/lunapark/parts.ts`): bilgisayarda ampul, telefonda düz harf. Ampul ağına katıldıkları için ek çağrı gerekmez. `DOT_FONT`'a eksik **S** ve **V** eklenir; Ç ve Ş'nin çengeli belirginleştirilir (`src/config/lunapark/decor.ts`).
2. Resimdeki yazıyı kapatmak için pişirme betiğine küçük bir alan eklenir: resmin verilen dikdörtgenini düz renkle ya da yanındaki desenle doldurur (`scripts/lib/atlasPack.mjs`, `manifestSchema.mjs`; test önce).
3. Yollar ve atlı karıncanın çevresindeki daire, lunaparkın zemin ağına katılır (`addPaths` ve `createDistrictShell.ts`). Zemin zaten taş dokulu olduğu için **ek çizim çağrısı olmaz**. Renk zeminden belirgin biçimde koyu, sıcak gri-kahve olur; kenar taşları kalır.

### 19C: Görüntü düzeltmeleri

1. Kapıdan girerken atlı karıncanın çatısı karakteri kapatmayacak: araya girdiğinde kamera yumuşakça yer değiştirir (`src/three/camera/`, `closeUp.ts` örneğiyle, testli saf fonksiyon). "Hareketi azalt" açıksa geçiş anında olur.
2. Hızlı trenin direkleri telefonda biraz kalınlaşır, kesik kesik görünmez.
3. Balon tezgâhının kumaşı yakından netleşir (daha büyük doku payı; indirme boyutu ölçülür).
4. Çarpışan otonun gece ışığı yumuşar, beyaz çizgiler gündüz parlamaz, çadır girişindeki koyu leke giderilir.
5. Telefonda karakterin halkası gece daha belirgin olur (17'den, `src/config/character.ts`).

### 19D: Açılış

1. **Açılıştan 2 saniye sonraki 0,7–1,1 saniyelik donma.** Önce nedeni profille kesinleştirilir. Şüpheli, gökyüzü ışığının ilk kez hesaplanması (`SceneEnvironment.tsx`). Denenecek sıra: gölgelendiricileri (ekran kartı programları) yükleme ekranı sırasında arka planda derlemek, işi birkaç kareye bölmek, telefon için hazır ışık dosyası. **Hedef:** bu bilgisayarda en uzun takılma 200 ms altı. Tutmazsa ölçümü ve kalan seçenekleri yazarım.
2. **Müzik (3,8 MB)** ziyaretçinin ilk dokunuşunda ya da tuşunda iner (`src/components/audio/musicController.ts`). Sonucu: müzik hiçbir tarayıcıda dokunuştan önce başlamaz.
3. Bölge hazır değilken "Bölge yükleniyor…" yazısı çıkar, ekran okuyucuya da duyurulur; "Aletler" hazır olunca açılır (17'den).
4. Otomatik kalite, dördüncü değişimden sonra da düşüşü izler; sonradan yavaşlayan cihaz takılı kalmaz (17'den, `QualityGuard.tsx`).

### 19E: Telefon arayüzü

1. Küçük yan telefonda (667x375) balon oyununun paneli hiçbir balonu örtmez (`BalloonGameHud.tsx`, `gameView.ts`).
2. Yazı %200 büyütülünce oyun etiketleri ve "Aletler" düğmesi ekrandan taşmaz (ikincisi 17'den).
3. `/kaynaklar` listesi "Spor salonu" ve "Lunapark" başlıklarına ayrılır (`ModelCreditList.tsx`).

## Çalışma biçimi

- Kodu, notlarındaki düzene göre bir alt ajan yazar; ben inceler, ölçer ve commit ederim. Sıra 19A, 19B, 19C, 19D, 19E; her bölüm ayrı, küçük commit'lerle.
- Yeni bağımlılık ve yeni model yok. Yeni sayılar config dosyalarına girer.

## Doğrulama

1. **Her bölümde:** ilgili birim testleri, lint, typecheck; değişen yerin gündüz/gece, masaüstü/telefon ekran görüntülerine gözle bakış.
2. **Bütçe:** `scripts/measure-scene-budget.mjs --viewpoints` üç katmanda, gündüz ve gece; ayrıca yan telefonda lunaparkta yürürken ölçüm.
3. **Açılış:** 19D öncesi ve sonrası en uzun takılma, aynı ayarla en az üçer kez; bir de işlemci 4 kat yavaşlatılarak.
4. **Yeni e2e testleri:** 667x375'te panel ile balonların çakışmaması, %200 yazı, dokunmadan önce müzik isteği olmaması, "Bölge yükleniyor…" yazısı.
5. **Kapanış:** lint + typecheck + test + build, tam e2e, denetim ajanları, kritik bulguların düzeltilmesi, önce/sonra resimleri, ADR eki, rapor, `docs/PLAN.md` satırı. 18 raporundaki basket makinesi maddesine kararın yazılır.

Gerçek telefon, iOS Safari ve gerçek ekran okuyucu burada denenemez; rapora açıkça yazılır.

## Kapsam dışı

- Basket makinesi.
- 17'nin kalan maddeleri: elle kalite değişiminde bölgelerin kaybolması, iki alet arasında kameranın gidip gelmesi, gece gym ışığı ve küçük notlar.
- Yayın hazırlığı: iletişim formuna IP başına günlük sınır ve KVKK metnine senin bakman. Bunlar yayın planına girer.
- GitHub'a gönderme, dalları birleştirme ve yayın: her biri için ayrıca onayını isterim.
