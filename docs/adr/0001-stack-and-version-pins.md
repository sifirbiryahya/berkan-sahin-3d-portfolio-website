# ADR-0001: Teknoloji yığını, sürüm kilitleri ve bağımlılık gerekçeleri

- **Durum:** Kabul edildi (Aşama 0, 2026-11-02)
- **Kaynaklar:** npm registry (sürümler ve `peerDependencies`), Next.js 16 resmi upgrade/ESLint dokümanları, Playwright ve Vitest dokümanları (Context7).

## Bağlam

Proje uzun ömürlü ve bakımı kolay olmalı. 3D tarafta `three` 0.x sürüm şemasındadır (her minor kırıcı olabilir) ve `three`, `@types/three`, `@react-three/*` birlikte yükselmelidir. Bu yüzden tüm bağımlılıklar **tam sürümle** kilitlenir (`.npmrc`: `save-exact=true`, `engine-strict=true`; `package-lock.json` commit'lenir; CI `npm ci` kullanır). `--force` ve `--legacy-peer-deps` kullanılmaz; `ERESOLVE` çıkarsa durulur ve nedeni araştırılır.

## Karar

Paket yöneticisi **npm**. Çalışma ortamı Node ≥ 22.12 (`engines`), geliştirme ve CI Node 24 (`.nvmrc`).

### Çalışma zamanı bağımlılıkları (Aşama 0)

| Paket       | Sürüm  | Neden                                                          |
| ----------- | ------ | -------------------------------------------------------------- |
| `next`      | 16.4.4 | App Router, statik üretim, `next/font`, güvenlik başlıkları    |
| `react`     | 19.3.1 | Next 16 peer `^19`; R3F 9.8.2 peer aralığı `>=19 <19.4` içinde |
| `react-dom` | 19.3.1 | `react` ile aynı sürüm                                         |
| `zod`       | 4.6.7  | Dış veri (env, form, içerik) doğrulaması; CLAUDE.md madde 2    |

Sonraki aşamalarda ilk kullanıldıkları yerde eklenir (CLAUDE.md madde 8): `zustand`, `three`, `@types/three`, `@react-three/fiber`, `@react-three/drei` (0C); `motion` (1–2); `@vitest/coverage-v8` (4).

### Geliştirme bağımlılıkları

| Paket                                                        | Sürüm                            | Neden                                                                            |
| ------------------------------------------------------------ | -------------------------------- | -------------------------------------------------------------------------------- |
| `typescript`                                                 | 6.0.3                            | strict tip güvenliği (aşağıya bkz.)                                              |
| `@types/node`, `@types/react`, `@types/react-dom`            | 24.19.2 / 19.3.0 / 19.3.0        | Tip tanımları                                                                    |
| `tailwindcss`, `@tailwindcss/postcss`                        | 4.3.3                            | CSS-first `@theme` ile tasarım token'ları; v4 PostCSS eklentisi                  |
| `prettier`, `prettier-plugin-tailwindcss`                    | 3.9.10 / 0.8.1                   | Tek biçim; Tailwind sınıf sırası                                                 |
| `eslint`, `eslint-config-next`                               | 9.39.5 / 16.4.4                  | Lint; config-next typescript-eslint, jsx-a11y, react-hooks eklentilerini getirir |
| `vitest`                                                     | 5.1.0                            | Birim ve DOM testleri                                                            |
| `vite`                                                       | 8.3.5                            | `vitest` ve `@vitejs/plugin-react` peer bağımlılığı; açıkça kilitlendi           |
| `@vitejs/plugin-react`                                       | 6.2.1                            | JSX dönüşümü (Vitest)                                                            |
| `jsdom`                                                      | 29.1.1                           | DOM test ortamı (aşağıya bkz.)                                                   |
| `@testing-library/react`, `/dom`, `/jest-dom`, `/user-event` | 16.3.3 / 10.4.2 / 7.0.1 / 14.6.8 | Erişilebilirlik odaklı bileşen testleri (`/dom` react'in peer'i)                 |
| `@playwright/test`, `@axe-core/playwright`                   | 1.64.1 / 4.14.0                  | E2E ve otomatik erişilebilirlik taraması                                         |
| `husky`, `lint-staged`                                       | 9.1.7 / 17.6.0                   | Commit öncesi lint/format, push öncesi typecheck + test                          |

## Sürüm kararları ve sapmalar (kanıtlı)

- **TypeScript 6.0.3.** `latest` 7.0.2 olsa da typescript-eslint 8.72.1 yalnızca `<6.1.0` destekler. 6.0.3 ile `tsc`, `next build` ve `eslint` birlikte geçti; yedek plan 5.9.3'tü, gerekmedi. `exactOptionalPropertyTypes` açık ve sorunsuz.
- **ESLint 9.39.5 (10'a çıkılmadı).** `latest` 10.14.0. Plan gereği 9.x kilitli. **Not:** registry 9.39.5'i `deprecated` ("no longer supported") işaretliyor (`maintenance` etiketi). `npm install -D eslint@10.14.0 --dry-run` peer çakışması vermedi; ancak `eslint-config-next` içindeki eklentilerin ESLint 10 ile gerçekten çalıştığı doğrulanmadı. Geçiş denemesi ayrı bir karar olarak bekliyor.
- **jsdom 29.1.1 (30.1.3 değil).** 30.x Node `^22.22.2 || ^24.15.0 || >=26` ister; geliştirme makinesinde Node 24.11.1 var ve `engine-strict` kurulumu reddetti. 29.1.1 `^22.13 || >=24` ile uyumlu. Makine Node'u ≥ 24.15'e yükselince jsdom yükseltilebilir.
- **`vite-tsconfig-paths` eklenmedi.** Vite 8 `resolve.tsconfigPaths` seçeneğini yerleşik sunuyor (`vitest.config.mts`).
- **Vitest yapılandırması `.mts`.** Paket `type: module` değil; `.ts` uzantısı Vite tarafından CommonJS olarak yüklenip uyarı veriyordu.
- **`npm audit`:** 16 _moderate_ bulgu, tamamı geliştirme araç zincirinde (ESLint/typescript-eslint/eslint-config-next altında `minimatch` DoS, GHSA-g3hv-75wg-m249). `npm audit --omit=dev` = **0 açık**; production'a girmiyor. CI yalnızca production bağımlılıklarını (`--omit=dev --audit-level=high`) denetler. `npm audit fix --force` önerisi (eslint@4.0.0) geçersiz ve uygulanmadı.

## Sonuçlar

- Her yükseltme bilinçli bir PR'dır; Dependabot `three`, `@types/three`, `@react-three/*` paketlerini tek grupta açar.
- Playwright Chromium indirmesi (`npx playwright install chromium`) yerel kurulumda bir kez gerekir.
- `next build`, `next/font/google` nedeniyle derleme sırasında internet erişimi ister.
