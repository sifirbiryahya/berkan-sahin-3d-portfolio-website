# ADR-0005: CSP ve güvenlik başlıkları kararı

- **Durum:** Kabul edildi (Aşama 0C, Aşama 4 içinde yapıldı, 2026-11-05).

## Bağlam

`next.config.ts` zorunlu kısmi CSP (`object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`) ve tam `Content-Security-Policy-Report-Only` gönderir. Soru: WebGL sahnesi mevcut politikayla çalışıyor mu ve nonce'lu CSP'ye geçilmeli mi?

## Gözlemler (üretim build'i, Chromium)

- WebGL2 render'ı, doku yükleme (same-origin), kalıcı Canvas ve `blob:` kullanımı **yeni bir CSP ihlali üretmedi**; mevcut `img-src 'self' data: blob:`, `worker-src 'self' blob:`, `connect-src 'self'` yeterli.
- Report-Only politikada `script-src` `'unsafe-inline'` içerir; `'unsafe-eval'` yalnız dev'de vardır. Üretimde three/R3F/drei `eval` istemez (sahne yüklenirken konsolda `unsafe-eval` ihlali **görülmedi**).
- Zod 4, `new Function` yoklaması yapar; bu, politika zorlandığında `unsafe-eval` ihlali olarak raporlanır (zaten Aşama 3'te görüldü). `z.config({ jitless: true })` ile kapatılabilir; zorlamaya geçerken yapılacak.

## Karar

- **Aşama 4'te politika değişmez.** Enforced kısım aynı, tam politika Report-Only kalır.
- Nonce'lu CSP dinamik render gerektirir ve tüm sayfaları statik olmaktan çıkarır. İç sayfalar statik HTML olduğu için (hız, three izolasyonu) **nonce kullanılmaz**. Zorlanacak politika Aşama 10'da `'unsafe-inline'` kabulüyle (Next'in satır içi önyükleme script'leri nedeniyle) veya hash tabanlı olarak seçilir; bu ADR güncellenir.
- Drei/three'nin **CDN'e giden varsayılanları kullanılmaz** (`Environment` preset'leri, `Text` fontu, Draco/KTX2 decoder yolları). Dokular ve ileride GLTF/decoder dosyaları `public/` altından same-origin sunulur; böylece `connect-src 'self'` korunur.
- **KTX2/Basis ve Draco** (Aşama 10 değerlendirmesi) WASM decoder ister: `script-src`'e `'wasm-unsafe-eval'` eklenmeli ve decoder dosyaları self-host edilmelidir. Aşama 4'te kullanılmıyor.
- Üretimde `window.__scene` salt-okunur sayaçlarının güvenlik etkisi yoktur (ADR-0002).

## Ek (2026-11-15, Aşama 14): politika artık zorlanıyor

- **Tek, zorunlu politika.** `next.config.ts` tam politikayı `Content-Security-Policy` olarak gönderir; `Content-Security-Policy-Report-Only` başlığı ve ayrı kısmi zorunlu politika kalktı (hiçbir direktif kaybolmadı, hepsi tek politikada).
- **`'unsafe-inline'`, nonce yok.** Yukarıdaki karar sürdü: Next'in satır içi önyükleme script'leri nedeniyle `script-src` `'unsafe-inline'` içerir; nonce tüm sayfaları dinamik yapacağı için (iç sayfalar statik kalmalı, three izolasyonu) kullanılmadı. `'unsafe-eval'` yalnız `next dev`'de vardır; üretimde kod `eval` istemez.
- **Zod yoklaması kapatıldı.** Zod 4, nesne şemalarını hızlandırmak için `new Function` ile kod üretir ve önce `Function("")` ile bunun izinli olup olmadığına bakar. Politika zorlanınca bu yoklama yakalanıp yutulsa bile tarayıcı konsolda her sayfada CSP ihlali yazar. `z.config({ jitless: true })` (Zod'un belgelenmiş global ayarı) hem yoklamayı hem kod üretimini kapatır. Ayar, şema kurulmadan önce çalışmak zorundadır (Zod onu nesne şeması kurulurken okur); bu yüzden tek bir modülde (`src/lib/zod.ts`) yapılır ve uygulama `z`'yi yalnız oradan alır (`import { z } from "@/lib/zod"`); ES modül değerlendirme sırası istemcide ve sunucuda aynı sırayı garanti eder. Çıplak `zod` importunu ESLint yasaklar (`eslint/boundaries.mjs`). Doğrulanan veri küçük ve az olduğu için yorumlayıcı yol yeterince hızlıdır.
- **`media-src 'self'`.** Paylaşımlardaki videolar, altyazı dosyaları ve arka plan müziği same-origin dosyalardır; `default-src`'e düşmek yerine açıkça yazıldı.
