# Aşama 17: Telefon ve hız — rapor

Plan: `docs/plans/stage-17-phone-speed.md`. Karar: ADR-0021 eki (bölge modelleri meydandan sonra yüklenir). Dal `stage-17`. Push, birleştirme ve yayın yapılmadı.

**Durum (2026-12-23): kod ve denetimler bitti; tam e2e koşusunun sonucu bekleniyor.**

## Ne yapıldı

| Parça | Özet                                                                                                                                                          |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 17A   | Gym, lunapark, park, bahçe ve iskelenin modelleri meydan göründükten sonra iner. Takılan bir indirme bölgeleri kilitlemez.                                    |
| 17B   | Dar ekranda kamera, alet kullanan karaktere yaklaşır ve karakter inene kadar yakın kalır. Kullanılan şeyin adı "Kalk" / "İn" düğmesinin üstünde yazar.        |
| 17C   | Bütün minderler koyu antrasit (`#2b2f33`). `/kaynaklar` sayfasında lisans bağlantısı 19 yerine 1 kez; yazar, kaynak ve "değiştirildi" notu her satırda durur. |
| 17D   | `targetPoint` her karede nesne ayırmaz. Aşama 16 notlarındaki push satırı düzeltildi.                                                                         |

## Ölçümler

### Açılış

| Meydandan önce inen model verisi | Önce     | Sonra  |
| -------------------------------- | -------- | ------ |
| Telefon (`low`)                  | 852 KB   | 101 KB |
| Masaüstü (`medium`)              | 1.537 KB | 101 KB |

Bölgeler hızlı bağlantıda meydandan yaklaşık 3 saniye sonra hazır; önceki derlemede 3,4–7,6 saniyeydi (ölçümler oynak).

| Telefon, yavaş bağlantı          | Meydan | Bölgeler, meydandan sonra          |
| -------------------------------- | ------ | ---------------------------------- |
| 4 Mbit/sn, 100 ms                | 6,0 sn | 3,8 sn                             |
| 1,6 Mbit/sn, 150 ms              | 9,9 sn | 5,2 sn                             |
| Sınırsız, bir dosya hiç gelmiyor | 2,7 sn | 20,5 sn (eksik eşya kodla çizilir) |

### Çizim (gece, çizim çağrısı / üçgen)

| Görünüm  | Telefon (`low`, sınır 120 / 160 bin) | Masaüstü (`medium`, sınır 200 / 400 bin) |
| -------- | ------------------------------------ | ---------------------------------------- |
| spawn    | 101 / 148 bin                        | 96 / 133 bin                             |
| garden   | 58 / 113 bin                         | 59 / 149 bin                             |
| park     | 46 / 79 bin                          | 68 / 135 bin                             |
| lunapark | 82 / 136 bin                         | 102 / 229 bin                            |
| gym      | 116 / 132 bin                        | 100 / 222 bin                            |
| pier     | 44 / 70 bin                          | 69 / 171 bin                             |

Yakın kamera yükü artırmaz: istasyonlarda en çok 85 çağrı. En yüksek değer kamera yaklaşırken görülür (117).

### Telefonda karakter

390x844 ekranda alet kullanan karakter 20 piksel yerine 115 piksel. 16 istasyonun hepsi biniş, hareket ve iniş boyunca kare kare incelendi.

### Bellek

Kalite üç kez değiştirildi, sonra bölgeler yüklenirken art arda beş kez değiştirildi, iki kez eve girilip çıkıldı: geometri sayısı her turda aynı (120), ev gezisinden sonra da artmıyor (184, 184). Sızıntı yok.

## Denetimler

Dört denetçi de kritik bulgu bildirmedi. Düzeltilenler:

- **Takılan indirme** (`three-specialist`, `code-reviewer`): tek bir takılı istek beş bölgeyi ziyaret boyunca boş bırakıyordu. Yaklaşık 20 saniye hiç veri gelmezse yükleme eldekilerle biter.
- **"Aletler" listesi** (`ui-design-qa`, `a11y-perf-auditor`): alet adı eklenince liste 24 piksel yukarı kaymış, yan tutulan telefonda ekrandan taşmıştı. Sınırlar düzeltildi, dört ekran boyutunda e2e testi yazıldı.
- **"Aletler" düğmesi** adın uzunluğuna göre yer değiştiriyordu; panel artık sabit genişlikte. En uzun ad, metin aralığı büyütülünce de sığar.
- **`/kaynaklar`**: telefonda satırlar noktayla başlamıyor.
- **Testler**: bölge dosyalarının hepsi denetlenir (önce yalnız bir kısmı), yakın kameranın bütçesi ve düğmelerle çakışması denetlenir. Telefon bütçe testi aslında 1440x900 pencerede ölçüyordu; artık 390x844.
- **Ölçüm betiği** meydandan önce inen veriyi ayrı yazar.
- Tekne modeli bölge listesinden çıktı (iki kez açılıyordu).

## Doğrulama

- `npm run lint`, `format:check`, `tsc`, `build` ve `check:three-chunks` temiz.
- Vitest: 253 dosya, 3506 test. Tam koşuda 3505 geçti, 1 kaldı (iskele testi tekneyi eski listeden bekliyordu); test düzeltildi ve o dosya yeniden koşuldu, 23 testin hepsi geçti.
- Aşama 17'nin yeni e2e testleri (bölge dosyalarının indirme zamanı, yakın kamera, "Aletler" listesinin yeri) geçti.
- **Bekliyor:** tam e2e koşusu (790 test, GPU) son kodla henüz tamamlanmadı.

## Açık kalanlar (sonraki plana)

1. **Açılıştan 1,5 saniye sonra donma (önceden vardı).** Gökyüzü ışığı hesaplanırken ekran bir kare boyunca takılır; işlemci 4 kat yavaşlatılınca 1–2 saniye. Gerçek bir telefonda ölçülmeli. Çözüm: gölgelendiriciyi önceden derlemek ya da telefonlar için hazır ışık dosyası (`SceneEnvironment.tsx`).
2. **Bölge hazır değilken "yükleniyor" yazısı yok (önceden vardı).** Hızlı davranan ziyaretçi boş çimende egzersiz yapabilir. Çözüm: "Bölge yükleniyor…" yazısı ya da "Aletler" düğmesinin beklemesi.
3. **Kalite elle değiştirilince** bölgeler yeni modeller inene kadar kaybolur. Çözüm: yeni modelleri eski dünya ekrandayken indirmek.
4. **Gece gym platformunun ortası karanlık** (önceden vardı): bench press ve leg press zor seçilir.
5. **İki alet arasında yürürken** kamera uzaklaşıp yeniden yaklaşır.
6. **Yalnız yazı boyutu %200 yapılınca** telefonda "Aletler" düğmesi soldan taşar (önceden vardı).
7. Küçük 3D notları: oda açıkken bitirilen bölge kurulumunda gölgelendiriciler yanlış ışıkla derlenir; ekran döndürülünce büyük eşyalar kısa süre kaybolabilir; istasyonda uzaktaki çeşme masaüstünden erken gizlenir; son bölgenin kurulumu en uzun adımdır.
