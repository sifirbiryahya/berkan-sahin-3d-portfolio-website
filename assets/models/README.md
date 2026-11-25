# Model kaynakları (sunulmaz)

Bu klasör, `npm run models:bake` komutunun okuduğu **kaynak** GLB dosyalarını tutar. `public/` altında olmadığı için siteyle birlikte yayınlanmaz; yayınlanan dosyalar `public/models/` altındaki pişirilmiş GLB'lerdir (docs/adr/0021).

Her paket klasöründe:

- kullanılan GLB dosyaları (paketin `Models/GLB format` ya da `Models/GLTF format` klasöründen, adları değişmeden),
- paketin palet dokusu `Textures/colormap.png` (Nature Kit ve Furniture Kit'te doku yoktur, renk malzemededir),
- paketin `License.txt` dosyası.

Hepsi Kenney'den (https://kenney.nl) indirildi, lisans **CC0 1.0** (https://creativecommons.org/publicdomain/zero/1.0/), indirme tarihi **2026-11-20**.

| Paket klasörü       | İndirme adresi                                               |
| ------------------- | ------------------------------------------------------------ |
| `castle-kit/`       | https://kenney.nl/assets/castle-kit (Castle Kit)             |
| `coaster-kit/`      | https://kenney.nl/assets/coaster-kit (Coaster Kit)           |
| `fantasy-town-kit/` | https://kenney.nl/assets/fantasy-town-kit (Fantasy Town Kit) |
| `food-kit/`         | https://kenney.nl/assets/food-kit (Food Kit)                 |
| `nature-kit/`       | https://kenney.nl/assets/nature-kit (Nature Kit)             |
| `pirate-kit/`       | https://kenney.nl/assets/pirate-kit (Pirate Kit)             |
| `watercraft-pack/`  | https://kenney.nl/assets/watercraft-pack (Watercraft Pack)   |

## Poly Haven (dokulu modeller, ADR-0022)

`polyhaven/<varlik>/` klasörleri `node scripts/fetch-polyhaven.mjs` ile indirilir (CC0 1.0, https://polyhaven.com, her klasörde `License.txt` ve indirme tarihi). Bunlar kaynak glTF, .bin ve jpg dosyalarıdır; `npm run models:bake` bunları `public/models/polyhaven/` ve `public/models/atlas/` altına pişirir.
