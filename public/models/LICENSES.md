# 3D model lisansları

Projedeki üçüncü taraf 3D modellerin hepsi **Kenney** paketlerinden gelir ve **CC0 1.0** (kamu malı) lisanslıdır. Lisans metni her paketin `License.txt` dosyasında, `assets/models/<paket>/` altındadır; ADR-0021'e göre kaynak GLB'ler orada saklanır ama sunulmaz.

Sunulan dosyalar (`public/models/<paket>/<ad>.glb`) kaynak GLB'lerden `npm run models:bake` ile üretilir: köşe rengine pişirilir, UV, doku ve malzeme atılır, ölçek ve yönelim düzeltilir. Bu yüzden her satırın "Değişiklik" sütunu aynıdır. `scripts/bake-models.mjs`, bu dosyada satırı olmayan bir modeli pişirmeyi reddeder (CLAUDE.md madde 14).

Yeni model eklemeden önce `src/config/models.manifest.json` içine girilir ve buraya, eklemeden önce, satır yazılır.

| Dosya | Kaynak (URL) | Yazar | Lisans | Lisans bağlantısı | Değişiklik yapıldı mı | Eklenme tarihi |
| ----- | ------------ | ----- | ------ | ----------------- | --------------------- | -------------- |
| pirate-kit/barrel.glb | https://kenney.nl/assets/pirate-kit (`barrel.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| coaster-kit/bench.glb | https://kenney.nl/assets/coaster-kit (`bench.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| watercraft-pack/boat-sail-a.glb | https://kenney.nl/assets/watercraft-pack (`boat-sail-a.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| watercraft-pack/boat-sail-b.glb | https://kenney.nl/assets/watercraft-pack (`boat-sail-b.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| nature-kit/bush.glb | https://kenney.nl/assets/nature-kit (`plant_bushLarge.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| nature-kit/bush-flowering.glb | https://kenney.nl/assets/nature-kit (`plant_bushDetailed.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| castle-kit/castle-tower-base.glb | https://kenney.nl/assets/castle-kit (`tower-square-base.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| castle-kit/castle-tower-mid.glb | https://kenney.nl/assets/castle-kit (`tower-square-mid-windows.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| castle-kit/castle-tower-roof.glb | https://kenney.nl/assets/castle-kit (`tower-square-top-roof.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| castle-kit/castle-wall.glb | https://kenney.nl/assets/castle-kit (`wall-narrow.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| pirate-kit/crate.glb | https://kenney.nl/assets/pirate-kit (`crate.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| fantasy-town-kit/fence.glb | https://kenney.nl/assets/fantasy-town-kit (`fence.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| food-kit/food-apple.glb | https://kenney.nl/assets/food-kit (`apple.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| food-kit/food-loaf.glb | https://kenney.nl/assets/food-kit (`loaf.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| food-kit/food-orange.glb | https://kenney.nl/assets/food-kit (`orange.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| food-kit/food-pumpkin.glb | https://kenney.nl/assets/food-kit (`pumpkin.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| fantasy-town-kit/fountain-basin.glb | https://kenney.nl/assets/fantasy-town-kit (`fountain-round.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| watercraft-pack/ship-small.glb | https://kenney.nl/assets/watercraft-pack (`ship-small.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| fantasy-town-kit/stall-green.glb | https://kenney.nl/assets/fantasy-town-kit (`stall-green.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| fantasy-town-kit/stall-red.glb | https://kenney.nl/assets/fantasy-town-kit (`stall-red.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| nature-kit/tree-cypress.glb | https://kenney.nl/assets/nature-kit (`tree_tall.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| nature-kit/tree-far-pine.glb | https://kenney.nl/assets/nature-kit (`tree_pineTallA.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| nature-kit/tree-far-round.glb | https://kenney.nl/assets/nature-kit (`tree_fat.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| nature-kit/tree-pine.glb | https://kenney.nl/assets/nature-kit (`tree_pineRoundA.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| nature-kit/tree-round.glb | https://kenney.nl/assets/nature-kit (`tree_default.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| fantasy-town-kit/lantern.glb | https://kenney.nl/assets/fantasy-town-kit (`lantern.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| watercraft-pack/boat-speed.glb | https://kenney.nl/assets/watercraft-pack (`boat-speed-j.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| pirate-kit/pier-chest.glb | https://kenney.nl/assets/pirate-kit (`chest.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| nature-kit/palm-tall.glb | https://kenney.nl/assets/nature-kit (`tree_palmTall.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| nature-kit/palm-bend.glb | https://kenney.nl/assets/nature-kit (`tree_palmBend.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| coaster-kit/lunapark-entrance.glb | https://kenney.nl/assets/coaster-kit (`park-entrance.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| coaster-kit/lunapark-booth.glb | https://kenney.nl/assets/coaster-kit (`stall-information.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| coaster-kit/lunapark-stall-food.glb | https://kenney.nl/assets/coaster-kit (`stall-food.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| coaster-kit/lunapark-stall-drinks.glb | https://kenney.nl/assets/coaster-kit (`stall-drinks.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| coaster-kit/bin.glb | https://kenney.nl/assets/coaster-kit (`trash.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
| coaster-kit/queue-straight.glb | https://kenney.nl/assets/coaster-kit (`queue-straight.glb`) | Kenney | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | köşe rengine pişirildi, UV/doku atıldı | 2026-11-20 |
