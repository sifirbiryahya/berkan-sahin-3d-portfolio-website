# ADR-0003: 3D ↔ 2D gezinme durum makinesi

- **Durum:** Kabul edildi (Aşama 4, 2026-11-05). Kod: `src/store/navigation.ts` (Aşama 6'da test-first uygulandı; olaylar, geçişler ve ek kararlar: ADR-0009).

## Bağlam

PLAN.md §4.4 diyagramı iki ayrı ekseni tek makinede karıştırır: (1) sahnenin kendisi (yükleniyor, hazır, yedek) ve (2) karakterin meydandaki/eve girişteki durumu. Aşama 4 isteği ikinci eksen için altı faz verdi.

## Karar: iki küçük depo

| Eksen                   | Depo                        | Durumlar                                                                          |
| ----------------------- | --------------------------- | --------------------------------------------------------------------------------- |
| Sahne yaşam döngüsü     | `store/scene.ts` (ADR-0002) | `unloaded → loading → ready`, `failed`, `unsupported` (+ `contextLost` bayrağı)   |
| Gezinme (karakter ↔ ev) | `store/navigation.ts`       | `idle · moving · approachingDoor · entering · inside · exiting` + `targetHouseId` |

PLAN §4.4 adlarıyla eşleme:

| PLAN §4.4                          | Bu ADR                                                                       |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `fallback2D`                       | `scene.status ∈ {failed, unsupported}`                                       |
| `booting(scene: unloaded→loading)` | `scene.status ∈ {unloaded, loading}`                                         |
| `square.idle`                      | `navigation.phase = idle` (`scene.status = ready`)                           |
| `square.walking(path, target)`     | `navigation.phase = moving` (yol ve konum **store'da değil**, ref'te: 60 Hz) |
| `square.arriving`                  | `navigation.phase = approachingDoor`                                         |
| `transition.enter(houseId)`        | `navigation.phase = entering` (`targetHouseId`) → sonra `router.push`        |
| `interior(houseId)`                | `navigation.phase = inside` (sahne `frameloop="never"`)                      |
| `transition.exit`                  | `navigation.phase = exiting`                                                 |

## Kurallar

- Kare başına değişen veri (konum, hız, yol) store'a girmez.
- Geçiş orkestrasyonu (çıkış animasyonu → sonra `router.push`) makinededir; App Router'ın route-exit animasyonlarına dayanılmaz.
- Olaylar (Aşama 6'da kodlanır): `CLICK_GROUND`, `KEY_MOVE`, `NAV_CLICKED(houseId)`, `ARRIVED`, `DOOR_OPENED`, `ROUTE_CHANGED`, `BACK`, `SCENE_READY`, `SCENE_LOAD_FAILED`, `WEBGL_CONTEXT_LOST`, `REDUCED_MOTION_CHANGED`.
- Doğrudan iç sayfa girişinde `phase = inside` (sahne yüklenmemiş); meydana dönüşte sahne yüklenir, çıkış sekansı oynar ve `phase` kapıda `idle` olur. Giriş/çıkış sekansları, `sequence` alanı ve tüm geçiş tablosu: ADR-0010.
- Kalıcı veri: son girilen ev (kapıda doğma), kalite katmanı, ayarlar.
