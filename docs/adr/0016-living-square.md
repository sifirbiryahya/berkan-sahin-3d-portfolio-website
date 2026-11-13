# ADR-0016: Canlı meydan — sadeleştirme, genişletme, oyun köşesi, gün saati, hayvanlar ve etkileşimler

- **Durum:** Kabul edildi (Aşama 11)
- **Değiştirdiği:** `docs/design/01` görselinden bilinçli bir sapma (daha az ağaç ve kırıntı; görsel referanstır, kural 10). ADR-0011'in ışık kararları korunur: iki ışık, statik gölge, çizilen güneş ile aydınlatan güneşin ayrılığı. ADR-0003'teki gezinme durum makinesi değişmedi.

> Sahibin isteği: meydanda çok ağaç ve alakasız görsel var; meydan genişlesin, daha fazla şey konabilsin. Salıncak, kaydırak, rastgele dolaşan kedi ve köpekler, gece-gündüz olsun. Kendi önerilerim de eklensin: gece atmosferi, kuşlar, hayvanları sevme, salıncağa ve banka oturma.

## Bağlam

Meydanda şunlar vardı:

- 54 ağaç ve 63 çalı;
- 33 saksı; 16'sı çeşmenin çevresinde bir halka oluşturuyordu;
- 4 pazar tezgâhı ve onlarca fıçı, sandık ve çuval.

Yerleşim, sıraya bağlı bir `claim()`/`isFree` zinciriydi: önce yerleşen grup, sonrakilerin yerini belirliyordu. Meydanın yarıçapı (20 m) bir yerde tanımlıydı, ama halkalar, bantlar, rıhtım ve liman sabit sayılarla yazılmıştı.

## Karar 1: Sadeleştirme ve yarıçaptan türeyen yerleşim

**Ne kaldı:**

- 14 çerçeve ağacı. Kenar dışında, evlerin arkasında ve köşelerde dururlar; doğu tarafı limana açık kalır.
- 17-23 çalı (seyrek bir çit).
- 3 bank, kuyu ve 3 çiçek tarhı.

**Ne kalktı:** Tezgâh, fıçı, sandık ve çuvallar meydandan kalktı. Fıçı, sandık ve çuval kurucuları odalar için durur; tezgâh kurucusu silindi.

**Testler:** Testler artık "bol" değil "açık" bir meydan bekler. Ağaç sayısının bir üst sınırı var, kaldırım üstünde ağaç yok, iç bölgede en çok 8 eşya bulunur.

**Yarıçap türetmesi:** Yerleşim `PLAZA.radius`'tan türer.

- Kenar yerleşimleri `rimOffset` ile yazılır.
- Kaldırım bantları, süs halkaları ve ön eşyalar `PLAZA_SCALE` ile ölçeklenir (`radius / 20`).
- `COAST_X` meydanın kenarından türer: `radius + 4`.
- İskele, deniz feneri, tekneler, rıhtım çiti, rıhtım fenerleri ve gölge çerçevesi `COAST_X`'ten türer.
- Kara halkaları, orman sınırı ve renk geçişi de türetilmiş değerlerdir.

**Genişletme:**

- Yarıçap 26 m oldu; evler 1,2 kat dışarı alındı.
- Kamera evlere göre kadrajlar. Doğma noktası 5 m güneye (z = 11) alındı. Böylece varsayılan yakınlaştırma 23,5 m'de kalır ve karakter dizüstü ekranında yaklaşık onda bir yükseklik tutar.

## Karar 2: Oyun köşesi

Ön sol çeyrekte bir oyun köşesi var: salıncak, kaydırak, tahterevalli ve kum havuzu.

**Çizim:**

- Sabit parçalar iki birleşik ağdadır: ahşap ve boya, iki çizim çağrısı.
- Her salıncak oturağı ve tahterevalli tahtası kendi pivotunda ayrı bir ağdır. Pivotlar `PLAYGROUND_NAMES` ile bulunur.

**Hareket:** Boş salıncak meltemde hafifçe sallanır; hareketi azalt açıkken durur.

**Gezinme:**

- Aletler dikdörtgen engellerdir (`PLAYGROUND_OBSTACLES`, `NAV_SOURCE.base`).
- Süs eşyaları köşenin bir yarıçapı içine giremez.

## Karar 3: Gün saati

**Ayar:** Varsayılan ziyaretçinin yerel saatidir; Ayarlar'dan "Günün saati" ile seçilir (Otomatik, Sabah, Gündüz, Akşam, Gece). `timeOfDay` alanı Zod şemasında `.catch(default)` ile okunur. Bu yüzden kayıt sürümü değişmedi; alanı olmayan eski kayıt "Otomatik" olur.

**Anahtar kareler:** Anahtar kareler (`DAY_KEYFRAMES`) saate göre paletler verir. Aradaki saatler iki kare arasında yumuşak geçişle hesaplanır. "Akşam" karesi `LIGHTING`'in kendisidir; yani tasarımdaki görünüm aynen korunur.

**Palet şunları sürer:**

- iki ışığın rengi ve şiddeti;
- gök gradyanı ve çizilen güneşin yüksekliği ile gücü;
- ay ve yıldızlar (gök shader'ında, hash ile; doku yok);
- deniz paleti ve parıltının kaynağı (gündüz güneş, gece ay);
- sis, pozlama;
- dağ ve bulut tonu (malzeme rengi);
- pencere ve fener camının parlaklığı.

**Neler değişmez:** Işığın yönü değişmez. Kapılar okunur kalır ve statik gölge haritası yeniden çizilmez. Gece "güneş" ay ışığıdır. Yeni bir ışık eklenmedi: `BUDGET.lights` 2'de kalır.

**Gece efektleri:**

- Fenerlerin altında additive ışık halkaları: tek birleşik ağ.
- Bitkilerin çevresinde ateş böcekleri: tek `Points`. Nokta boyu ekranda 12 pikselde sınırlıdır; sınırsız nokta boyu bir GPU'yu 1 fps'e düşürdü.
- Gündüz ikisi de gizlidir ve çizim çağrısı harcamaz.

**Geçiş:** Seçim 2,5 saniyede harmanlanır; hareketi azalt açıkken anında geçer. Oda görünümünde cam ve pozlama, odanın bildiği değerlere döner.

**Teknik not:** R3F `<shaderMaterial uniforms>` için kendi uniform sarmalayıcılarını tutar. Özgün nesneye yazılan sayılar shader'a ulaşmaz; yalnız paylaşılan renk nesneleri ulaşır. Bu yüzden uniform'lar malzemenin kendi `uniforms`'u üzerinden yazılır.

## Karar 4: Hayvanlar ve kuşlar

**Kediler ve köpekler:**

- 3 kedi ve 2 köpek; düşük katmanda 1 + 1.
- Her biri kutulardan, 8 kemiğe katı bağlı tek bir skinned ağdır. `bindToBone` macera karakterinden `geometry/skin` dosyasına taşındı.

**Davranış:** Davranış tohumlu, saf bir durum makinesidir (`animalBrain`).

- Dinlenir (durur, oturur, yatar, koklar), sonra yakındaki boş bir noktaya dolaşır. Rota A\* planlayıcı ve yol izleyiciyle bulunur.
- Kedi yaklaşan oyuncudan kaçar. Köpek bazen oyuncunun peşine takılır.
- Dinamik engel yoktur. Yürüyen hayvan önünde oyuncu varsa durur; ızgara statik kalır.

**Kuşlar:**

- Martılar limanın üstünde daire çizer ve gece gizlenir.
- Güvercinler çeşmenin çevresinde gagalar; oyuncu yaklaşınca havalanır ve başka yere konar.
- Her sürü tek instanced ağdır. Kanatlar vertex shader'da çırpar ve katlanır (`onBeforeCompile`, örnek başına `aFlap`, `aSpread`, `aPhase`).

**Hareketi azalt açıkken:** Hayvanlar olduğu yerde dinlenir. Martılar gizlenir. Güvercinler kalkmaz.

## Karar 5: Oturma, sallanma, sevme

**Akış:**

- Bank, salıncak oturağı ve hayvan, hedefli tıklama hacimleridir (`ClickVolume.target`). Sol ya da sağ tık ve dokunuş, ev gibi yanıt verir.
- Tıklama, gezinme makinesi için sıradan bir yer yürüyüşüdür (`CLICK_GROUND`). Kapı ve ev akışı değişmedi.
- Oyuncu durumu bir `activity` taşır: `heading`, `seated` ya da `petting`.
- Yeni her yürüyüş ya da sıçrama etkinliği bitirir. Bunu `moveVersion` ile `placeVersion`'dan birleşen sürüm sağlar.

**Oturma:**

- Karakter, koltuğun önündeki noktaya yürür ve oturur.
- Salıncakta gövde pivotun dünya matrisini izler (`PlayerSim.mount`). Salınım birkaç saniyede sabit bir yaya (26°) ulaşır; hareketi azalt açıkken salıncak sallanmaz.

**Sevme:**

- Hayvan hedeflenince oturup bekler.
- Karakter çömelip sever ve üstünde bir kalp yükselip söner.
- Ardından hayvan bir süre karakteri izler; köpek kuyruk sallar.

**Poz:** Poz fonksiyonu `sit`, `swing` ve `crouch` duruşlarını ayakta duruşun üstüne harmanlar. Bacaklar katlanınca kalça kendiliğinden diz yüksekliğine iner.

**Klavye:** Bunlar dekoratif kolaylıklardır, sekme sırasına girmez. Sitenin işlevi (evler ve menü) klavyeyle eksiksiz kalır. Meydanın metin alternatifi oyun köşesini, hayvanları ve tıklayınca ne olduğunu anlatır.

**Test erişimi:** Sonda `timeOfDay` ve `life` alanlarını yayımlar: etkinlik, koltuk, hayvan ve iki tıklama noktası. Bunlar e2e için.

## Karar 6: Gül bahçesi, ağaç ev ve odalar (sahibin ikinci isteği)

> Sahibin isteği: kendin karar ver; evlerin içine düzenleme yap, meydana bahçe kur, gül ve çiçek dik, bir ağaç ev yap; görsel zenginleştirmeye sen karar ver.

**Gül bahçesi:**

- Meydanın ön sağında, sol öndeki oyun köşesinin karşılığı olarak durur (`GARDEN`).
- İçinde şunlar var:
  - alçak, hafif düzensiz bloklardan bir şimşir çiti;
  - girişin üstünde sarmaşık güllü bir kemer;
  - dört gül tarhı (kırmızı, pembe, beyaz, sarı);
  - basamak taşlarından bir haç yol;
  - ortada taş bir kuş banyosu;
  - arkada ayçiçekleri.
- İki birleşik ağdır: yapraklar ve boyalı parçalar.
- Çit, tarhlar ve kuş banyosu gezinme engelidir. Diğer süs eşyaları bahçenin çevresine giremez.
- Kuyu bahçeye yer açmak için batı tarafına taşındı.

**Kenardaki güller:** Meydanın kenarına gül çalıları eklendi (`ROSE_BUSHES`). Ayrı bir prototip değil, çiçekli çalı örneklerinin devamıdır, yani yeni çizim çağrısı yoktur. (ADR-0017 Karar 3 ile değişti: kenar gülleri artık kendi gül çalısı prototipleridir.)

**Ağaç ev:**

- CV ile Hakkımda evleri arasındaki boşlukta, kenarın biraz dışında durur (`TREEHOUSE`).
- Kökleri ve dalları olan büyük bir gövde, iri bir taç taşır. Tacın içinde korkuluklu bir platform ve platformun arka yarısında küçük bir kulübe var; kulübe gövdeden açıkta durur.
- Kulübenin üçgen bir çatısı, bir kapısı, bir bayrağı var. Penceresi paylaşılan cam malzemesindendir; geceleri yanar.
- Önde, meydana bakan bir ip merdiven iner.
- Beş birleşik ağdır. Gövde ve platform tek bir daire engeldir.

**Odalar:** Gezilebilir odaların boş kalan sol tarafına şunlar eklendi (`cozyLeftSide`):

- iki köşede büyük saksı bitkisi;
- duvar dibinde ayaklı fener;
- sol duvarda duvar feneri ve tablo.

CV odasında ön köşeyi küre tuttuğu için yalnız arka köşeye bitki ve fener kondu (bitki ADR-0017 ile kalktı: projeksiyonun önünde duruyordu). Eşyalar eşikten, doğma noktasından, örnek noktadan, okuma noktasından ve kapıya giden yoldan uzak durur.

**Çizim bütçesi:** Yeni sahne, dünya ağlarını 90 hedefinin içinde tutmak için şöyle sıkıştırıldı:

- tahterevalli tahtası hareket etmediği için statik boyaya katıldı;
- bahçe taşları boyalı topluya alındı;
- ağaç evin döşemesi ahşap topluya alındı;
- kenar gülleri çiçekli çalılarla tek örnek ağında.

Canlı ölçüm, akşam yüksek katmanda 108 çizim çağrısı ve 72 bin üçgendir.

## Karar 7: Denetim düzeltmeleri

- **Bloom kazancı:** Yüksek katmandaki bloom kazancı artık camın rengini değiştirmiyor. `setGlassBloomGain` ile ayrı tutulur ve gün saati kendi parıltısıyla çarparak uygular. Böylece pencereler gece de gündüz de parlamaya devam eder.
- **Oturma:** Gövde yaklaşma noktasından koltuğa 0,5 saniyede kayar ve döner; artık sıçramıyor.
- **Koltuk yükseklikleri:** Bank ve salıncak oturağı 1,3 kat büyük çizilen karakterin diz yüksekliğine çıkarıldı (0,58 ve 0,6 m). Ayaklar yere basar.
- **Gölgeler:** Oturan karakterin zemin lekesi gizlenir. Sallanan oturaklar statik gölge haritasına gölge düşürmez.
- **Salıncak bırakılınca:** Biri kalkınca oturak, binişin yayından meltem salınımına yumuşakça döner.
- **Ayarlar okunmadan:** Kayıtlı ayarlar okunmadan gün saati varsayılana yönelmez.
- **Hareketi azalt açılınca:** Süren harmanlama hemen biter, uçan güvercin hemen konar, kalp yükselmez.
- **Tabela odak halkası:** Tabelaların odak halkasının arkasında koyu bir hale var. Gündüz gökyüzü üzerinde de kontrast yeterli kalır.
- **Metin alternatifi:** Etkileşimlerin fareyle ya da dokunarak yapılan, yalnızca görsel bir eğlence olduğunu söyler.

## Sonuçlar

**Bütçe** (yüksek katman, masaüstü GPU, canlı ölçüm):

- 144 fps;
- gündüz yaklaşık 88-102, gece 103 çizim çağrısı (sınır 120);
- yaklaşık 64 bin üçgen.

Sadeleştirmeyle yaklaşık 20 bin üçgen kazanıldı; yeni her şey bu payın içinde kaldı.

**Kabul edilen yaklaşıklıklar:**

- Dağ ve bulut tonu gece malzeme çarpanıyla yaklaşık verilir. Bulutların pişmiş gün batımı renkleri gece hafif mor kalır.
- Hayvanlar ile oyuncu arasında gerçek çarpışma yoktur.
