# Berkan Şahin — Kişisel Web Sitesi

3D bir meydan ana sayfası ve evlerin içi temalı 2D yan sayfaları (Hakkımda, CV, Paylaşımlar, İletişim) olan kişisel portfolyo sitesi. Arayüz Türkçe. Ayrıntılı proje özeti: [docs/BRIEF.md](docs/BRIEF.md).

## Gereksinimler

- Node.js ≥ 22.12 (geliştirme ve CI Node 24; `.nvmrc`). jsdom 29.1.1 sabitlidir; Node ≥ 24.15'e geçince yükseltilebilir (bkz. [ADR-0001](docs/adr/0001-stack-and-version-pins.md)).
- npm (Node ile gelir). Başka paket yöneticisi kullanılmaz.

## Kurulum

```bash
npm ci
npx playwright install chromium   # yalnızca E2E testleri için, bir kez
```

`next build`, Google Fonts'u derleme sırasında indirdiği için internet erişimi gerekir.

## Komutlar

| Komut               | Ne yapar                                                              |
| ------------------- | --------------------------------------------------------------------- |
| `npm run dev`       | Geliştirme sunucusu                                                   |
| `npm run build`     | Production build                                                      |
| `npm start`         | Production sunucusu (önce `build`)                                    |
| `npm run lint`      | ESLint (uyarı da hata sayılır)                                        |
| `npm run typecheck` | Rota tiplerini üretir, `tsc --noEmit`                                 |
| `npm test`          | Vitest: birim + DOM testleri                                          |
| `npm run test:e2e`  | Build alır, Playwright testlerini production build'e karşı çalıştırır |
| `npm run format`    | Prettier ile biçimlendirir (`format:check` yalnızca denetler)         |
| `npm run check`     | `lint && typecheck && test && build` (aşama sonu protokolü)           |

## Ayarlar ve basit mod

- Sağ üstteki ⚙ düğmesi Ayarlar'ı açar: kalite (Otomatik, Düşük, Orta, Yüksek), hareketi azalt, **Basit mod** ve kontrol ipuçları. Tercihler yalnızca tarayıcıda (`localStorage`) saklanır; kişisel veri tutulmaz. Panel açıkken 3D sahne durur.
- **Basit mod** 3D meydan yerine sayfaların kart listesini gösterir ve 3D dosyalarını hiç indirmez. Zayıf cihazda (bellek ≤ 2 GB, veri tasarrufu) ya da WebGL2 yoksa kendiliğinden açılır. Çalışan sahnede açılırsa tuval silinmez, durdurulup gizlenir (WebGL bağlamı sızmasın); kapatınca aynı tuval devam eder.
- Dokunmatik ekran: dokun (ya da uzun bas) = hedef seç, iki parmak = yakınlaştır/uzaklaştır, sayfa yakınlaştırması engellenmez. Klavye: etiketler arasında ←/→ (batıdan doğuya), Home/End, Enter yürür, Esc yürüyüşü iptal eder.
- Ayrıntılar: [ADR-0012](docs/adr/0012-settings-simple-mode-and-touch.md).

## Windows notları

- Satır sonları LF'e sabitlenmiştir (`.gitattributes`, `.editorconfig`); Git'te `core.autocrlf` ayarından bağımsız çalışır.
- Betikler çapraz platformdur; bash'e özgü komut yoktur. Git hook'ları (`.husky/`) tek satırlık `npx`/`npm` çağrılarıdır.
- `npm run test:e2e` 3100 numaralı portu kullanır.

## Belgeler

- [CLAUDE.md](CLAUDE.md): proje kuralları
- [docs/PLAN.md](docs/PLAN.md): aşama planı (sonraki aşamalar buradan okunur)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): klasör haritası
- [docs/adr/](docs/adr/): mimari karar kayıtları
