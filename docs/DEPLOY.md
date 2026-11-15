# Siteyi yayına alma (Vercel)

Bu rehber, siteyi Vercel'de yayınlamak ve sonra yönetmek için gereken her şeyi sade bir dille anlatır. Teknik bilgi gerekmez. Burada **hiçbir gizli değer yazmaz**; anahtarları yalnızca Vercel'in ayar ekranına yazarsın.

## 1. Vercel projesini kurmak (bir kez)

1. [vercel.com](https://vercel.com) adresine GitHub hesabınla giriş yap ve **Hobby** (ücretsiz) planı seç. Hobby plan ticari olmayan kullanım içindir; kişisel site buna uyar.
2. **Add New → Project** de. GitHub'daki site deposunu (`berkan-sahin-3d-portfolio-website`) bulup **Import** et.
3. **Project Name** alanına istediğin adı yaz (örneğin `berkansahin`). Site adresi bu addan oluşur: `berkansahin.vercel.app`. Ad başka biri tarafından alınmışsa Vercel uyarır, başka bir ad dene.
4. Framework olarak **Next.js** kendiliğinden seçilir. Build ve çıktı ayarlarına dokunma.
5. **Environment Variables** bölümüne aşağıdaki değişkenleri ekle (ayrıntısı bir sonraki başlıkta).
6. **Deploy**'a bas. İlk yayın birkaç dakika sürer.

## 2. Ortam değişkenleri

Ortam değişkeni, sitenin çalışması için Vercel'e verilen ayardır. Gizli olanlar (anahtarlar) koda veya GitHub'a **yazılmaz**, yalnızca burada durur.

| Ad                      | Ne işe yarar                                                                                                                  | Nerede kullanılır                                                  | Zorunlu mu                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`  | Sitenin tam adresi, örneğin `https://<proje-adı>.vercel.app` (sonunda `/` olmasın).                                           | Arama motoru ve paylaşım önizlemeleri, `sitemap.xml`, `robots.txt` | Hayır: boşsa Vercel'in verdiği `<proje-adı>.vercel.app` adresi kullanılır; kendi alan adın olursa yaz |
| `RESEND_API_KEY`        | Resend'den aldığın gönderim anahtarı (`re_` ile başlar). **Gizlidir.**                                                        | İletişim formunun e-postayı göndermesi (yalnızca sunucuda)         | Evet (yoksa form hata verir, mesaj kaybolmaz)                                                         |
| `CONTACT_TO_EMAIL`      | Form mesajlarının düşeceği e-posta adresi. Alan adın yoksa **Resend hesabını açtığın adres** olmak zorundadır.                | İletişim formu                                                     | Evet                                                                                                  |
| `CONTACT_FROM_EMAIL`    | E-postada görünen gönderen adı/adresi. Boş bırakırsan `onboarding@resend.dev` kullanılır.                                     | İletişim formu                                                     | Hayır (yalnızca kendi alan adını doğruladıysan)                                                       |
| `CONTACT_DELIVERY_MODE` | Yalnızca geliştirme içindir (mesajı gönderme, konsola yaz). **Yayında asla tanımlama**; tanımlı olsa da Vercel'de reddedilir. | Yalnızca kendi bilgisayarında denemek için                         | Hayır, yayında hiç yazma                                                                              |

Notlar:

- `NEXT_PUBLIC_SITE_URL` siteyi **derlerken** okunur. Değiştirirsen yeniden yayınlaman gerekir (Deployments → son yayının yanındaki menüden **Redeploy**).
- Bir değişkeni her ortam için (Production, Preview, Development) mi, yalnızca Production için mi tanımlayacağını Vercel sorar. `RESEND_API_KEY` ve `CONTACT_TO_EMAIL` için en azından **Production** işaretli olsun; deneme adreslerinden de form denemek istiyorsan **Preview**'u da işaretle.
- Anahtarı kimseyle paylaşma, sohbete veya e-postaya yapıştırma. Sızdığından şüphelenirsen Resend'de silip yenisini oluştur ve Vercel'deki değeri değiştir.

### Resend sınırı: yalnızca kendi adresin

Kendi alan adını Resend'de doğrulamadığın sürece Resend, e-postayı **yalnızca hesabı açtığın e-posta adresine** gönderir. Yani `CONTACT_TO_EMAIL` o adres olmalı. Gönderen adresi `onboarding@resend.dev` olarak kalır. Ücretsiz planda günde en fazla 100 e-posta gönderilebilir; bu, kötüye kullanıma karşı da bir üst sınırdır. İleride kendi alan adını alırsan Resend'de doğrula, sonra `CONTACT_FROM_EMAIL` değerini o alan adından bir adresle değiştir.

## 3. Yayın nasıl işler

- **`main` branch'ine bir şey gönderince** (push) Vercel siteyi kendisi derler ve canlı adrese yayınlar. Elle bir şey yapman gerekmez.
- **Diğer branch'ler** için Vercel ayrı bir **deneme (preview) adresi** üretir. Gerçek siteyi etkilemez; değişikliği yayına almadan önce bakmak için kullanılır. Deneme adresleri arama motorlarına kapalıdır (`robots.txt` her şeyi yasaklar), yani Google'da çıkmaz.
- Her yayının yaptığı iş **Deployments** sekmesinde listelenir; derleme hatası olursa burada kırmızı görünür ve canlı site eski haliyle kalır.

## 4. Yeni paylaşım eklemek

Paylaşımlar `src/content/posts/` klasöründeki `.mdx` dosyalarıdır. Dosyanın nasıl yazılacağı, fotoğraf ve video eklemek, sabitlemek ve taslak bırakmak için adım adım rehber: [`src/content/README.md`](../src/content/README.md). Yeni yazıyı `main`'e gönderince site kendiliğinden yenilenir ve sitemap'e girer.

## 5. Bir şeyler ters giderse: eski sürüme dönmek

Yeni yayında bir sorun görürsen, kodu düzeltmeyi beklemeden eski sürüme tek tıkla dönebilirsin:

1. Vercel'de projeni aç, **Deployments** sekmesine git.
2. Sorunsuz çalışan eski yayını bul, sağındaki **⋯** menüsüne tıkla.
3. **Instant Rollback**'i seç ve onayla. Canlı adres birkaç saniye içinde o sürüme döner.

Not: Geri dönünce Vercel `main`'e yeni gelen yayınları otomatik canlıya almayı durdurabilir; sorunu düzeltip yeni bir yayın yaptıktan sonra Deployments'ta yeni yayını **Promote to Production** ile canlıya al. İlk yayında dönülecek eski sürüm yoktur: sorun çıkarsa düzeltip yeniden göndeririz.

## 6. Her yayından sonra bakılacaklar

Canlı adreste (telefonda da) şunlara göz at:

- [ ] Ana sayfa açılıyor, 3D meydan yükleniyor ve karakter yürüyor.
- [ ] Hakkımda, CV, Paylaşımlar, İletişim ve **Gizlilik** (`/gizlilik`) sayfaları açılıyor.
- [ ] Bir paylaşım açılıyor; videolu paylaşımda video oynuyor.
- [ ] İletişim formundan bir deneme mesajı gönder: e-posta kutuna düşüyor mu?
- [ ] `/robots.txt` açılıyor ve `Allow: /` ile sitemap adresini gösteriyor; `/sitemap.xml` bütün sayfaları ve paylaşımları listeliyor.
- [ ] Tarayıcı geliştirici konsolunda (F12 → Console) kırmızı hata yok.
- [ ] iPhone'da videonun oynadığını (bu bilgisayarda Safari olmadığı için) kendi telefonundan dene.

## 7. İlk yayından sonra bir kez yapılacaklar

- **Form için hız sınırı kuralı:** Spam yapan biri formu çok hızlı doldurursa Resend'in günlük 100 e-postalık kotası dolar ve form o gün kimse için çalışmaz. Vercel'de projede **Firewall** → **Rules** → yeni kural: yol `/api/contact`, yöntem `POST`, **Rate Limit** (örneğin aynı IP'den 10 dakikada 5 istek). Bu seçenek planında yoksa sorun değil; sitedeki kendi sınırlar yine çalışır.
- **Deneme adreslerinin koruması açık kalsın:** Settings → **Deployment Protection** → "Vercel Authentication" deneme (preview) adresleri için açık kalmalı (varsayılan böyle). Böylece deneme adreslerini yalnızca sen açarsın, arama motorları da göremez.
- **Sistem değişkenleri açık kalsın:** Settings → Environment Variables'taki "Automatically expose System Environment Variables" seçeneği açık kalmalı (varsayılan böyle). Site, canlı mı deneme mi olduğunu buradan anlar.
- **Resend anahtarını yalnızca Production'a ver:** Deneme adreslerinden form denemeyeceksen `RESEND_API_KEY` için yalnızca **Production**'ı işaretle. Böylece deneme adresleri günlük kotayı harcayamaz.

## 8. Bilmekte fayda var

- **Deneme adreslerinde konsolda kırmızı CSP hatası:** Vercel deneme adreslerine kendi araç çubuğunu (`vercel.live`) ekler. Sitenin güvenlik politikası dışarıdan script yüklemeye izin vermediği için tarayıcı bunu engeller ve konsola hata yazar. Bu bir sorun değildir; canlı sitede görünmez. Politikayı gevşetme.
- **Formdan gelen e-postalara dikkat:** "Yanıtla" adresi ve mesaj metni ziyaretçinin yazdığıdır. İçindeki bağlantılara tıklamadan önce gönderene güvendiğinden emin ol (oltalama olabilir).
