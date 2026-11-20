# CLAUDE.md

1. Kod, yorum, commit mesajı ve değişken adları İngilizce; arayüz metinleri Türkçe (html lang="tr").
2. TypeScript strict, `any` yok; dış veri Zod ile doğrulanır.
3. Küçük, tek sorumlu bileşenler. 3D kod src/three/, UI src/components/, içerik src/content/, sabitler src/config/.
4. Sihirli sayı yok: kamera, hız, süre değerleri config dosyalarında.
5. Erişilebilirlik (klavye, ARIA, prefers-reduced-motion) ve performans bütçesi zorunlu.
6. Gizli anahtarlar yalnızca sunucu env'inde; istemciye sızmaz.
7. Her aşama sonunda lint + typecheck + build geçmeli. Küçük, anlamlı commit'ler (Conventional Commits).
8. Gereksiz bağımlılık ekleme; eklersen nedenini yaz.
9. Aşama kapsamı dışına taşma; fark ettiğin sorunları "Notlar" olarak raporla.
10. docs/design görselleri referanstır: piksel kopyası değil, tasarım sistemine sadık uygulama.
11. Aşama sonu protokolü: lint + typecheck + test + build çalıştır; .claude/agents altındaki ilgili sub-agent'larla denetle; kritik bulguları düzelt; sonra commit.
12. Betikler Windows ve macOS'ta çalışmalı; bash'e özgü komut kullanma (Node tabanlı betik tercih et).
13. Güncel API ve kütüphane bilgisi gerekiyorsa Context7 MCP'yi (varsa) ve resmi dokümanı kullan; hafızadan tahmin etme.
14. Üçüncü taraf model ve texture'larda lisansı doğrula; kaynağıyla birlikte public/models/LICENSES.md ve public/textures/LICENSES.md dosyalarına yaz.
15. Belirsiz bir nokta varsa makul bir varsayım yap ve raporla; yalnızca gerçekten engelleyiciyse tek bir soru sor.

## Ek notlar (yukarıdaki maddelerin dışında)

- Aşamaya başlamadan önce docs/PLAN.md'deki ilgili aşama bölümünü ve docs/adr/ klasörünü oku. Her aşama plan modunda sunulur, onay beklenir.
- Komutlar: npm run dev | build | lint | typecheck | test (+ start, format, format:check, test:e2e, check).
- Modül sınırı: src/three ve src/components birbirini import etmez (ESLint zorlar; tek istisna components/scene/SceneLoader.tsx). three/R3F importu src/three dışında yasak.
- Çizim çağrısı bütçesi kalite katmanına göre (sahibin kararı, 2026-11-20): `low` (telefonlar) görünüm başına en çok 120, `medium` ve `high` (masaüstü) en çok 200. Değerler `src/config/budget.ts`'tedir; sınır kaldırılmaz, testler ve `scripts/measure-scene-budget.mjs` korur. Yeni içerik mümkünse mevcut malzeme ağlarına katılır.
