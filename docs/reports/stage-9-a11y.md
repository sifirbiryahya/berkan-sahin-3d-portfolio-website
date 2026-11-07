# Aşama 9 erişilebilirlik ve denetim raporu

Kapsam: `stage-9` branch'i (commit'ler `81f47bd`..`64dabf4`). Ölçümler üretim derlemesinde, yazılım çizicisiyle (SwiftShader) alındı: mutlak kare hızı ve süreler karamsardır, sayımlar ve oranlar güvenilirdir. Gerçek GPU, gerçek telefon ve ekran okuyucu ölçümleri yapılmadı (aşağıdaki "Elle kontrol" listesi).

## Özet

| Ölçüt                                                                                              | Sonuç                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lighthouse Accessibility (`/`, `/hakkimda`, `/cv`, `/paylasimlar`, `/iletisim`; mobil ve masaüstü) | **100**, başarısız denetim yok (`/` yükleme ekranı durumunda)                                                                                                                            |
| axe (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`)                                                  | **0 ihlal**: meydan hazır (1440×900, 390×844, yürüyüş sırasında 1440/390/320), Ayarlar açık (meydan, iç sayfa, basit mod; 1440/390/320), basit mod (1440/390), iç sayfalar (1440 ve 320) |
| Hedef boyutu (WCAG 2.5.8, ≥ 24×24 CSS px)                                                          | Sağlanıyor: ⚙ 44×44, etiketler 70–127×44, alt çubuk 147×56 (masaüstü) / 66×78 (mobil), Vazgeç 118×44, radyo satırları ≥ 106×44, Kapat 44×44                                              |
| Odak halkası                                                                                       | Her durakta `:focus-visible`, 2 px amber (atla bağlantıları açık gri)                                                                                                                    |
| Atla bağlantıları                                                                                  | Birinci: içeriğe; ikinci ("3D meydanı atla → menüye geç"): `nav#meydan-menusu`. 3D ve basit modda doğrulandı                                                                             |
| Ayarlar diyaloğu                                                                                   | `role=dialog`, `aria-modal`, etiketli/açıklamalı; odak tuzağı, Esc/Kapat/arka plan ile kapanma, odak ⚙'ye döner; arka sayfa `inert`                                                      |
| Hareketi azalt                                                                                     | İşletim sistemi ve ayar ile: kamera en boy oranı yumuşatması kapanır (anında), `data-motion="reduce"` işaretlenir, geçiş süreleri ≈ 0                                                    |
| Kontrast                                                                                           | Cam yüzey (en kötü durum: arkası beyaz): metin 9,9:1, soluk metin 5,7:1, amber 5,7:1, kontrol sınırı 3,2:1; `contrast-pairs.ts` kapsıyor                                                 |
| Üç boyut sızıntısı (kalite katmanı değişimi)                                                       | Geometri ve doku sayıları tekrarlı geçişlerde sabit (`Düşük`↔`Yüksek` ×3: 80/7 ↔ 83/23); eski dünya serbest kalıyor                                                                      |
| Bütçe (high)                                                                                       | 91 çizim çağrısı (≤ 120), 79,7k üçgen (≤ 100k)                                                                                                                                           |
| İç sayfalar                                                                                        | three chunk'ı 0 KB; LCP/CLS Aşama 8 raporunda                                                                                                                                            |
| `npm audit --omit=dev`                                                                             | 0 zafiyet (tam denetimde 8 orta, hepsi dev araç zincirinde, ADR-0001'de bilinen)                                                                                                         |

## Bulgular ve durumları

Kritik veya güvenlik bulgusu yok. Aşağıdaki 22 madde dört denetimden çıktı; düzeltme turu sonunda durumları şöyle:

| Durum                | Maddeler                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Düzeltildi           | 1, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17                                                                          |
| Bilinçli olarak açık | 5 (kuyruktaki ev/ana sayfa isteği için görsel onay), 11 (test probu, ucuz), 18, 19, 20 (kadraj ve tasarım ödünleri), 21, 22 |

Açık kalanlar için karar kullanıcıya aittir: 18–20 tasarım ödünleridir (dört evi kadrajda tutmak karakteri küçültüyor), 21 yeniden üretilemedi, 22 görsel cilaya girer. Aşağıdaki metin denetim anındaki bulguları olduğu gibi korur.

### Denetim anındaki bulgular

**Erişilebilirlik ve performans denetimi**

1. (Kritik sayıldı, etkisi sınırlı) "Basit mod" açıp kapatma her turda bir WebGL2 bağlamı ve iki canvas'ı canlı bırakıyor. Kök neden: three r182'nin modül düzeyindeki `DFG_LUT` dokusu her çizicinin bağlamını `dispose` dinleyicisinde tutuyor. Seçenekler: sahne basit moda geçerken tuvali kaldırmak yerine duraklatıp gizli tutmak (iç sayfalardaki gibi), ya da kaldırmadan önce paylaşılan dokunun dinleyicilerini temizlemek; en az: tekrarlı geçişte `WebGL2RenderingContext` sayısını sayan bir e2e.
2. Basit mod ziyaretçisi (kaydedilmiş mod, düşük bellek, veri tasarrufu) kısa süre "Meydan yükleniyor" ekranı görüyor ve 5 doku (~190 KB) boşuna önyükleniyor (`app/(square)/page.tsx` `preload`). three chunk'ı istenmiyor.
3. Sunucuda çizilen yükleme ekranının hidrasyon öncesi başarısızlık yolu yok: betik parçaları engellenirse ekran sonsuza dek kalır; JavaScript kapalıyken ⚙ düğmesi ölü bir kontrol.
4. Karakter işaretçisinin (halka) kontrastı zayıf (kaldırım üzerinde 1,07–4,2:1; WCAG 1.4.11'de ≥ 3:1 beklenir): koyu alt halka/ana hat gerekli. Hedef ve kuyruk işaretçileri aynı rengi paylaşıyor.
5. Çıkış sırasında kuyruğa alınan ev/ana sayfa isteğinin görsel onayı yok (yalnız zemin isteği halka çiziyor) ve dokunmada kuyruğu iptal yolu yok (yalnız Esc; sonraki dokunma isteği değiştirir).
6. Etiketlerin Tab sırası görsel sıraya uymuyor (DOM: Hakkımda, CV, Paylaşımlar, İletişim; görsel: CV, Hakkımda, Paylaşımlar, İletişim); ok tuşları batıdan doğuya gidiyor. Etiketleri `HOUSES_WEST_TO_EAST` sırasıyla çizmek çözer.
7. Ayarlar diyaloğu sahneyi `inert` yapmıyor ve duraklatmıyor (pratik sızıntı yok, ama kare döngüsü arkada pil harcıyor).
8. Ayarlar > "Basit mod" kapatılıp Esc ile kapatılınca odak kayboluyor (sahne yüklenirken yükleme ekranı sayfayı `inert` tutuyor, `returnTo.focus()` iniş yapamıyor).
9. 320×568'de bir etiket Vazgeç düğmesine ~5 px değebiliyor (`[data-walk-cancel]` engel seçicilerinde yok).
10. Basit modda `SQUARE_REGION_TEXT` ve ikinci atla bağlantısı "3D" ifadesini kullanıyor; basit mod için ayrı metin gerekir. WebGL yoksa bölüm başlık sırası (H2, H1'den önce).
11. `LabelProjector` test probu verilerini (ev kutuları, zemin örnekleri) üretimde her karede hesaplıyor (ucuz, ama test amaçlı).

**Kod incelemesi** 12. (Uyarı) Esc, Ayarlar açıkken `WalkStatus`'un belge düzeyindeki dinleyicisini yine de tetikleyebilir (React sentetik `stopPropagation` aynı düğümdeki dinleyiciyi durdurmaz). Çözüm: `WalkStatus` `defaultPrevented` ise dönsün; e2e: yürüyüş sırasında ⚙ açıp Esc. 13. (Uyarı) Kayıp bir dokunma `pointerup` olayı sonrası `TapTracker` kalıcı bozulur (`reset()` yalnız fare ya da boş küme ile). Çözüm: herhangi birincil işaretçi inişinde ve `blur`/`visibilitychange` olayında sıfırla. 14. (Uyarı) `CameraRig` sıfır boyutlu canvas'ta en boy oranını NaN yapıp kurtulamıyor. Çözüm: yükseklik ve genişlik > 0 değilse önceki değeri koru; `framing`/`rigMath` testi. 15. ADR-0011 hâlâ kaldırılan `portraitScaleMax`'ı güncel gibi anlatıyor; ADR-0012 ve `config/settings.ts` yorumu "anahtarda sürüm var" diyor, sürüm yalnız yükte. 16. Küçükler: kullanılmayan `distanceForAspect`; `MAX_OBSTACLES` ve `renderOrder` sihirli sayıları; `QUALITY_NEXT_LOAD_NOTE` için `config/settings.ts`↔`config/quality.ts` bağımlılık döngüsü (yalnız tür tarafı, kırılgan); e2e'de adsız sabit beklemeler; `README.md`'de ayarlar/basit mod notu yok.

**Görsel QA** 17. İç sayfalarda dar ekranda (< lg) ⚙ düğmesi panelin sağ üst köşesini örtüyor (768, 390, 360); çentikli telefonda panel üst boşluğu `safe-top`'tan küçük. Çözüm: < lg için sayfa üstüne ≈ 4 rem + `safe-top` boşluk. 18. Telefonda (360×800, 390×844) sahne yüksekliğin ≈ %40'ını dolduruyor, karakter ≈ 20 px (işaretçi telafi ediyor) ve Paylaşımlar/İletişim etiketleri evlerin çatılarını örtüyor. Bilinçli ödün: dört evi görünür tutmak için kamera uzak. 19. 1440×900'de karakter ekran yüksekliğinin ≈ %9,7'si (istenen %12–13'e dört ev kadrajda kalırken ulaşılamıyor; ADR-0012 "Kadraj"). 20. Alt sekme çubuğu (< lg) kenardan kenara düz; tasarım (06) yüzen/yuvarlak çubuk gösteriyor. 21. 360×800'de, 390'dan **canlı** yeniden boyutlandırıldığında kadraj bir kez fazla sıkıştı (taze yükleme ve 390→360→390 doğru). Yarış durumu şüphesi, yeniden üretilemedi. 22. Basit mod: arka plan görseli yok, 3+2 kart ızgarasında yalnız kalan satır, 768/1024'te sola yaslı içerik; iç sayfa arka planları ≈ %10 daha az karartılabilir.

## Elle kontrol listesi (kullanıcıya kalır)

Gerçek cihaz ve yardımcı teknoloji bu ortamda denenmedi:

- **iPhone Safari ve Android Chrome:** meydanda dokunarak hedef seçme, iki parmakla yakınlaştırma, sayfa yakınlaştırmasının tetiklenmemesi, uzun basış (Android'de uzun basışta `contextmenu` ve `pointercancel` davranışı), adres çubuğu açılıp kapanırken `dvh/svh` yerleşimi, çentik ve ana ekran göstergesi (safe-area).
- **Ekran okuyucu (NVDA/JAWS/VoiceOver):** "Meydan yükleniyor" ve aşama duyuruları, "Meydandaki evler" bölgesi ve ok tuşu yönergesi, ⚙ diyaloğu, "Hedef kaydedildi" duyurusu, atla bağlantıları.
- **Tarayıcı yakınlaştırması %200 ve %400**, Firefox ve Safari.
- **Gerçek GPU:** meydanda `Düşük`↔`Yüksek` canlı geçiş, çıkışta kuyruğa alınan tıklamanın hissi, Lighthouse performans ve Web Vitals (TBT, LCP, INP).
