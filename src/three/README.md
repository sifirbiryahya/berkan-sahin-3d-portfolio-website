# src/three

3D kod (three, @react-three/fiber, @react-three/drei). Sahne, karakter, kamera, girdi, yol bulma.

- `three`, `three/*` ve `@react-three/*` **yalnızca bu klasörde** import edilir.
- `src/components` ve `src/app` import **edilemez** (ESLint zorlar, bkz. `eslint/boundaries.mjs`, ADR-0004).
- Paylaşılan sabitler `src/config`, durum `src/store`, saf yardımcılar `src/lib` içindedir.
- İç sayfalara hiçbir zaman three yüklenmez; sahne `components/scene/SceneLoader.tsx` köprüsüyle yalnızca `/` rotasında lazy yüklenir (Aşama 0C).
