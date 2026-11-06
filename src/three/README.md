# src/three

3D kod (three, @react-three/fiber, @react-three/drei). Sahne, kamera, üreticiler (builders), karakter, girdi, yol bulma.

- `three`, `three/*` ve `@react-three/*` **yalnızca bu klasörde** import edilir.
- `src/components` ve `src/app` import **edilemez** (ESLint zorlar, bkz. `eslint/boundaries.mjs`, ADR-0004).
- Paylaşılan sabitler `src/config` (düz veri, three tipi yok), durum `src/store`, saf yardımcılar `src/lib` içindedir. `no-magic-numbers` bu klasörde de geçerlidir: ölçü, renk, süre `src/config`'te durur.
- İç sayfalara hiçbir zaman three yüklenmez: giriş noktası `SceneRoot.tsx`, `components/scene/SceneLoader.tsx` köprüsüyle yalnızca `/` ziyaret edilince lazy yüklenir (ADR-0002). `app/layout.tsx` buradan hiçbir şey import etmez.
- `core/` yaşam döngüsü yardımcıları (ilerleme, hazır sinyali, bağlam kaybı, `window.__scene` sayaçları). Kare başına veri store'a yazılmaz.
- R3F `setFrameloop` saati sıfırlar: animasyonlar kendi biriken zamanını kullanır (`MAX_FRAME_DT_S` ile kırpılı).
- drei `Html` kullanma: dev'de StrictMode hatası verir ve `next/link` bağlamı yoktur (ADR-0002).
- `navigation/` (ızgara, A*, yumuşatma, snap, planner), `movement/` (yol izleyici), `input/` (ışın→zemin/bina hedefi) **saf TypeScript**'tir (three/React yok), Vitest ile test-first; kapsama eşiği ≥ %90 (`npm run test:coverage`). Karar: ADR-0008.
- Kare başına durum (`character/playerSim.ts`) tek düz nesnedir; `useFrame` içinde yerinde değiştirilir, store'a/React state'ine yazılmaz. `useFrame` öncelikleri `config/scene.ts` `FRAME_PRIORITY` (negatif: render'ı devralmaz; karakter → gövde/işaret → kamera).
- Engeller, yürüme alanı ve tıklama hacimleri `config/navigation.ts`'te `world.ts`/`scenery.ts`/`props.ts` yerleşiminden türetilir; elle koordinat yazılmaz.
- Dünya inşası aşamalıdır (`builders/buildWorld.ts` `worldBuildStages`): hiçbir aşama ~25 ms'yi geçmemeli (zemin diski, her evin adımları, her dağ katmanı ayrı aşama; ağırlıklar `config/scene.ts` `BUILD_STAGE_WEIGHTS`). Ağır bir parça eklerken onu da aşamalara böl; `stages.test.ts` her ağırlığın kullanıldığını denetler.
- Bitki örtüsü: yakın süsler (`config/props.ts`: ağaç, çalı, saksı, sandık, bank, tezgâh) kayalara/kapılara/çeşmeye göre süzülür (kapı şeritleri, arka avlu, doğuş noktası boş kalır) ve tümü `NAV_SOURCE` içinde engel olarak kayıtlıdır. Üretilen örtü (`config/flora.ts`: tepeler, ormanlar, çimen, çiçek) `builders/terrain.ts` + `scatter.ts` saf fonksiyonlarındadır; `foliageScale` (kalite katmanı) listenin ilk bölümünü alır. Tepeler plaza, rıhtım ve pick düzleminin yüksekliğine (y = 0) dokunmaz.
- Hareket (bayraklar, çeşme jeti, tekneler) kendi biriken zamanını kullanır, `FRAME_PRIORITY.ambient` ile çalışır ve `prefers-reduced-motion` altında hiçbir şey güncellemez.
