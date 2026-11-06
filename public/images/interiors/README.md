# İç mekân arka planları

`about.webp`, `cv.webp`, `posts.webp`, `contact.webp`: iç sayfaların (`/hakkimda`, `/cv`, `/paylasimlar`, `/iletisim`) tam ekran arka planları.

Bu görseller **koddan üretilir**: odalar `src/three/builders/createRoom.ts` ile prosedürel olarak kurulur, ön ayarları `src/config/rooms.ts` içindedir (yerleşim, kamera, ışık). Yeniden üretmek için:

Chromium'un makinede bir kez kurulması gerekir: `npx playwright install chromium`.

```bash
npm run images:interiors                 # dört oda
node scripts/render-interiors.mjs --room cv   # tek oda
```

Betik Vite ile `tools/interiors/index.html` sayfasını sunar, başsız Chromium'u yazılım GL (SwiftShader) ile açar, 2400×1350 ekran görüntüsü alır ve `sharp` ile WebP'ye çevirir (dosya başına hedef ≈ 300 KB). Çıktı, makinenin ekran kartından bağımsızdır.

**Kendi çalışmanızı kullanmak için:** görseli aynı adla (`.webp`) bu klasöre kopyalayın. Başka bir şey gerekmez; `next/image` boyutu ve bulanık önizlemeyi (blur placeholder) derleme sırasında dosyadan üretir.

- Oran 16:9, en az 1920×1080, WebP. Metin okunurluğu için sol yarı sakin/karanlık olmalı (üstüne metin paneli ve koyu gradyan biner); nesneler sağ yarıda toplanır.
- Üçüncü taraf görsel kullanılırsa kaynağı ve lisansı `public/textures/LICENSES.md` içine yazılır (CLAUDE.md madde 14). Koddan üretilen görseller için lisans gerekmez (dokular ambientCG, CC0: aynı dosyada).
- `npm run images:interiors` çalıştırılırsa kendi görselinizin üzerine yazar.

`../about/portrait.jpg` (4:5, 800×1000): Hakkımda sayfasındaki polaroid fotoğraf; aynı şekilde değiştirilir (`npm run images:placeholders` yer tutucuyu yeniden üretir).
