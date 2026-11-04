# Doku (texture) lisansları

Sahnedeki PBR dokuları [ambientCG](https://ambientcg.com) (yazar: Lennart Demes ve katkıda bulunanlar) kaynaklıdır ve **CC0 1.0 Universal** (kamu malı bağışı) ile lisanslıdır: kopyalama, değiştirme, dağıtma ve ticari kullanım serbesttir, **atıf gerekmez** ([lisans sayfası](https://docs.ambientcg.com/license/), [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). Lisans, indirme sayfasında ve ambientCG belgelerinde 2026-11-05'te doğrulandı.

Dosyalar `node scripts/build-textures.mjs` ile üretilir: ham 1K JPG paketi (`<AssetId>_1K-JPG.zip`, repoda yok; `/raw-textures/` `.gitignore`'dadır) yeniden boyutlandırılır ve WebP'ye çevrilir. Normal haritalar OpenGL (NormalGL) düzenindedir.

| Dosya | Kaynak (URL) | Yazar | Lisans | Lisans bağlantısı | Değişiklik yapıldı mı | Eklenme tarihi |
| ----- | ------------ | ----- | ------ | ----------------- | --------------------- | -------------- |
| `paving-color.webp`, `paving-normal.webp` | https://ambientcg.com/a/PavingStones150 | ambientCG | CC0-1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | Evet: 1024 px genişliğe küçültüldü, WebP (renk q80, normal q90) | 2026-11-05 |
| `roof-color.webp`, `roof-normal.webp` | https://ambientcg.com/a/RoofingTiles012B | ambientCG | CC0-1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | Evet: 512 px, WebP | 2026-11-05 |
| `rock-color.webp`, `rock-normal.webp` | https://ambientcg.com/a/Rock030 | ambientCG | CC0-1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | Evet: 512 px, WebP | 2026-11-05 |
| `plaster-color.webp` | https://ambientcg.com/a/Plaster001 | ambientCG | CC0-1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | Evet: 512 px, WebP | 2026-11-05 |
| `planks-color.webp` | https://ambientcg.com/a/Planks037A | ambientCG | CC0-1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | Evet: 512 px, WebP | 2026-11-05 |

Toplam ≈ 540 KB. Roughness sabit değerdir (haritası kullanılmaz); bu yüzden ayrı roughness/AO dosyası gönderilmez.
