# ADR-0008: Yol bulma ve hareket (ızgara + A\* + yol yumuşatma, fizik motoru yok)

- **Durum:** Kabul edildi (Aşama 5, 2026-11-05)

## Bağlam

Karakter, sağ tıkla seçilen noktaya yürür; evlerin, çeşmenin, iskelenin, ağaçların ve kıyının etrafından dolaşır; takılmaz, kaymaz, engelin içine girmez. Meydan küçük (yürünebilir alan ≈ 50×52 m), açık ve engelleri az: dört döndürülmüş dikdörtgen ev, bir daire (çeşme), küçük daireler (gövde, saksı, fener), bir dikdörtgen (iskele). Engel verisi `config/world.ts` yerleşiminden gelir ve değişebilir (bir evi taşımak ızgarayı kendiliğinden güncellemelidir).

## Karar

**Doluluk ızgarası (0,4 m hücre) + A\* (8 yönlü, oktil sezgisel, köşe kesmeyen) + string-pulling yol yumuşatma.** Yol izleme **yay uzunluğu** boyunca yapılır (steering yok).

| Seçenek                           | Karar       | Gerekçe                                                                                                                                                                                                                                                 |
| --------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Izgara + A\* + yumuşatma          | **Seçildi** | ~16 bin hücre: A\* tıklama başına birkaç ms. Engeller analitik şekillerden rasterize edilir (işaretli mesafe), yani `world.ts` değişince ızgara da değişir; engel listesi elle yazılmaz. İki küçük, ayrı test edilebilir saf parça: arama ve yumuşatma. |
| Navmesh                           | Reddedildi  | Döndürülmüş dikdörtgen ve dairelerden kısıtlı Delaunay üçgenlemesi gerekir (bağımlılık ya da elle yazılmış hassas geometri). Kazancı (büyük/eğimli dünya) bu meydanda yok; engel verisi değişince yeniden üretmek de daha karmaşık.                     |
| Theta\* / görünürlük grafiği      | Reddedildi  | Tek karmaşık fonksiyon; A\* + string-pulling aynı sonucu iki basit adımda verir.                                                                                                                                                                        |
| Fizik motoru                      | Reddedildi  | Gereksiz karmaşıklık ve paket boyutu. Yol baştan engel dışında üretildiği için çarpışma çözümü gerekmez.                                                                                                                                                |
| Yalnız steering / potansiyel alan | Reddedildi  | İçbükey durumlarda (ev–çeşme arası) takılır.                                                                                                                                                                                                            |

### Ayrıntılar

- **Ajan nokta olur.** Hücre, merkezi engelin şekline `agent.radius + skin + hücre/2` mesafeden yakınsa (ya da yürüme alanının dışındaysa) kapalıdır. Düz bir çizgi yalnız açık hücrelerden geçtiği için engele en az `radius + skin − 0,42·hücre/2` (≈ 0,42 m) yaklaşır; gövde yarıçapı (0,35 m) buna sığar. Hücre dilation'ı kullanılmaz: çözünürlükten bağımsızdır.
- **Köşe kesmeyen çapraz adım**, görüş hattı **supercover** taramasıdır: iki çapraz engelin arasından geçilemez.
- **Küçük cepler kapatılır** (`keepLargestRegion`): bir tıklama, ulaşılamayan iki hücrelik bir boşluğa düşüp karakteri hedefsiz bırakamaz. Yine de hedef kopuksa A\* en yakın erişilebilir hücreye kısmi yol döner.
- **Geçersiz hedef** (bina, su, alan dışı): en yakın serbest hücrenin merkezine yönlendirilir (Öklid, halka halka arama). Işın ayrıca ev kutularına ve çeşme silindirine karşı test edilir; böylece duvara tıklamak evin arkasındaki çimene değil, duvarın önüne yürütür.
- **Hareket:** konum yolun çizgisi üzerinde ilerler (köşe kesemez, duvara kayamaz). Hız = `min(üst hız × yön-hatası çarpanı, √(2·yavaşlama·kalan))`, sabit ivme ve fren. Yalnız görsel yön geç döner (üstel yumuşatma + azami dönüş hızı); yön hatası büyükse hız düşer, böylece "kayarak dönme" olmaz. Hedefte tam durur (adım kalan mesafeye kırpılır). Yeni sağ tık, yolu **gerçek konumdan** yeniden planlar; hız ve yön korunur.
- **Kare başına tahsis yok, React state yok:** durum tek düz nesnedir (`PlayerSim`), `useFrame` içinde yerinde değiştirilir; kamera ve işaret aynı nesneyi okur. `useFrame` önceliği: karakter −3, gövde/işaret −2, kamera −1 (negatif öncelik render'ı devralmaz); kamera her zaman o karenin konumunu görür (titreme yok).
- **Test-first:** `src/three/navigation`, `src/three/movement`, `input/*.ts`, `character/{animationState,crossfade,playerSim}.ts`, `camera/rigMath.ts`, `config/navigation.ts` `@vitest/coverage-v8` ile ölçülür (eşik her metrikte ≥ %90). Simülasyon testi gerçek dünyada rastgele yürüyüşler yapar ve ızgaradan bağımsız, analitik şekil mesafesiyle engele girilmediğini doğrular.

## Sonuçlar

- Evleri, çeşmeyi, iskeleyi, ağaçları ya da kıyı çizgisini `config/`'te değiştirmek ızgarayı ve tıklama hacimlerini otomatik değiştirir (`config/navigation.ts`: `deriveNavObstacles`, `deriveClickVolumes`).
- Izgara (15,6 bin hücre) bir kez kurulur: Node'da ölçülen süre ≈ 26–40 ms; bir rota ≈ 0,3–5 ms. İlk tıklamada takılma olmasın diye `PointerInput` ızgarayı tarayıcı boştayken (`requestIdleCallback`, yoksa 500 ms sonra) önceden kurar; tıklama anında hazır değilse tembel kurulum yedek olarak çalışır. Yavaş telefonlarda süre ölçülmedi (Aşama 9/10'da gerçek cihazla).
- Köşelerde yol çokgendir; görsel yumuşaklığı yön yumuşatması verir. Yumuşak köşe yayları (Chaikin) eklenmedi: engele girme riski getirir, ihtiyaç doğarsa ayrı karar.
- Yürünebilir alan diskinin dışı ve iskele engeldir (iskeleye yürümek istenirse `deriveNavObstacles` içindeki iskele satırı kalkar).
- **Bilinen boşluk (Aşama 6'da kapandı, bkz. ADR-0009):** yalnız sağ tık vardır. Klavye ve ekran okuyucu için yürüme yoktur (içeriğe tek yol 2D meydan menüsüdür; WCAG 2.1.1 bu yolla karşılanır). Dokunmada Android'in uzun basışı `contextmenu` tetikler (yürür), iOS Safari tetiklemez. Aşama 6 çıkış kapıları (karşılandı): 3D'den eve girişin klavye, dokunma ve ekran okuyucu yolu olması; "Sağ tık" ipucunun gerçek DOM metni (dokunma varyantıyla) olması; uzun basış davranışının kararı.
- Çatıya tıklamada giriş noktası bina alanının içine düşer; en yakın serbest hücre kameraya bakan yüz olmayabilir. **Aşama 6'da kapandı:** ev tıklaması kapı önüne yönlenir, çeşme gibi hacimlerde giriş noktası kameraya bakan yüze çekilir (ADR-0009).

## Bağımlılıklar (CLAUDE.md #8)

`@vitest/coverage-v8@5.1.0` (devDependency): PLAN'da kayıtlı ≥ %90 kapsama eşiği için; vitest 5.1.0'a peer-tamdır. Çalışma zamanı bağımlılığı eklenmedi.
