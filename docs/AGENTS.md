# Claude Code ekibi: sub-agent'lar ve otomasyon

Bu doküman `.claude/agents/` altındaki 5 uzman ajanı, `.claude/settings.json` izinlerini ve biçimlendirme hook'unu anlatır. Ajanlar CLAUDE.md madde 11'deki aşama sonu protokolünün parçasıdır: **lint + typecheck + test + build → ilgili ajanlarla denetim → kritik bulguları düzelt → commit.**

Ajan dosyaları ve sistem promptları İngilizcedir (CLAUDE.md madde 1); çıktıları `Critical / Warning / Suggestion` sırasıyla, `dosya:satır` ile verir.

## Ajanlar

| Ajan                | Görev                                                                      | Araçlar                                  | Dosya yazar mı | Effort     |
| ------------------- | -------------------------------------------------------------------------- | ---------------------------------------- | -------------- | ---------- |
| `code-reviewer`     | `git diff` denetimi: kural uyumu, kapsam, tipler, sınırlar, test eksikleri | Read, Grep, Glob, Bash                   | Hayır          | varsayılan |
| `three-specialist`  | three.js / R3F kodu yazar ve denetler (`src/three/`)                       | Read, Grep, Glob, Edit, Write, Bash      | Evet (3D kodu) | high       |
| `ui-design-qa`      | Playwright ile 3 viewport ekran görüntüsü, `docs/design` kıyası            | Miras (MCP dahil), `Edit`/`Write` kapalı | Hayır          | medium     |
| `a11y-perf-auditor` | WCAG 2.2 AA, Lighthouse, bundle, 3D bütçesi, bellek                        | Miras (MCP dahil), `Edit`/`Write` kapalı | Hayır          | varsayılan |
| `security-reviewer` | env, Zod, form kötüye kullanımı, CSP, `npm audit`, gizlilik                | Read, Grep, Glob, Bash                   | Hayır          | medium     |

## Ne zaman çağrılır, örnek cümleler

### code-reviewer

Her aşamanın sonunda ve her commit'ten önce.

- "code-reviewer subagent'ını kullanarak bu aşamadaki değişiklikleri denetle."
- "code-reviewer ile staged değişiklikleri commit öncesi kontrol et."

### three-specialist

`src/three/` altında bir şey yazarken ya da incelerken; 3D performans veya bellek sızıntısı şüphesinde (Aşama 0C ve 4–7).

- "three-specialist subagent'ını kullanarak meydan sahnesinin dispose ve bütçe kontrolünü yap."
- "three-specialist ile karakter hareketini `useFrame` içinde nesne üretmeyecek şekilde yaz."

### ui-design-qa

Bir sayfa ya da bileşen oluşturulduğunda veya değiştirildiğinde (Aşama 1–3, 8). Çalışan bir sunucu gerekir (`npm run dev` veya `npm run build && npm run start`).

- "ui-design-qa subagent'ını kullanarak `/cv` sayfasını 1440, 768 ve 390 genişliklerinde `docs/design/03-cv-evi.jpg` ile kıyasla."
- "ui-design-qa ile tasarım sistemi bileşenlerinin hover/focus/disabled/error durumlarını denetle."

### a11y-perf-auditor

UI, 3D sahne veya geçiş değişikliklerinden sonra ve her aşama sonunda.

- "a11y-perf-auditor subagent'ını kullanarak `/` için klavye gezintisi, odak ve axe denetimi yap."
- "a11y-perf-auditor ile meydan ↔ ev geçişini 10 kez tekrarlayıp bellek büyümesini ölç."

### security-reviewer

env, form, API route, güvenlik başlıkları, içerik render'ı veya bağımlılıklara dokunulduktan sonra (özellikle Aşama 3 ve sonrası).

- "security-reviewer subagent'ını kullanarak iletişim formu uç noktasını denetle."
- "security-reviewer ile `next.config.ts` başlıklarını ve CSP'yi gözden geçir."

## Önerilen aşama sonu sırası

1. `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` (ya da `npm run check`).
2. Aşamaya uygun ajanlar. Varsayılan: her aşamada `code-reviewer`; UI → `ui-design-qa` + `a11y-perf-auditor`; 3D → `three-specialist` + `a11y-perf-auditor`; form/env/başlık → `security-reviewer`.
3. Critical bulguları düzelt, Warning'leri değerlendir, kapsam dışı olanları "Notlar" olarak raporla (CLAUDE.md madde 9).
4. Conventional Commits ile commit.

Ajanlar birbirinden bağımsızdır; bağımsız denetimler paralel çağrılabilir.

## `.claude/settings.json`

- **İzin verilen:** `npm run lint | typecheck | test | build | check | format:check` ve salt-okunur git komutları (`status`, `diff`, `log`, `show`, `blame`, `ls-files`, `rev-parse`, `branch --list`, `branch --show-current`).
- **Onay isteyen:** `git commit`, `git push`. Listede olmayan her komut varsayılan olarak yine onay ister.
- **Yasak:** `.env` ve `.env.*` okunamaz (`.env.example` hariç).
- **Hook:** `Edit`, `Write`, `MultiEdit` sonrası `.claude/hooks/format-on-edit.mjs` düzenlenen dosyayı projenin Prettier'ı ile biçimlendirir. Yalnızca Node kullanır (Windows ve macOS'ta çalışır, `jq` gerekmez). `node_modules`, `.next`, `.claude` ve `docs/design` atlanır. Prettier hata verirse (ör. sözdizimi hatası) mesaj Claude'a iletilir.
- Proje `allow` kuralları, klasöre güvenildikten sonra geçerli olur. Kişisel geçersiz kılmalar `.claude/settings.local.json` içindedir (git'e girmez).

## Sınırlamalar

- **Bash kuralları güvenlik sınırı değildir.** `Read` deny kuralı yalnızca Claude'un dosya araçlarını kapsar; `Bash(cat .env*)` gibi kurallar yalnızca en olası biçimi durdurur. Gizli anahtarları depoya ve istemciye koymamak CLAUDE.md madde 6'nın işidir.
- **"Dosya değiştirmez" kısıtı araç düzeyindedir.** Salt-okunur ajanlar (`code-reviewer`, `security-reviewer`) Bash'e sahiptir; yazmama kuralı sistem promptu ile sağlanır. `ui-design-qa` ve `a11y-perf-auditor` için `Edit`/`Write` kapalıdır, ancak Bash açıktır.
- `ui-design-qa` ve `a11y-perf-auditor` `tools` alanı olmadığı için ana oturumdaki MCP araçlarını (Playwright, varsa Chrome DevTools) devralır. **Chrome DevTools MCP şu an kurulu değil;** a11y-perf-auditor Playwright ve CLI araçlarına (Lighthouse) düşer ve raporda belirtir.
- Playwright MCP dosyaları yalnızca proje kökü altına yazabilir (OS temp dizinine yazamaz). `ui-design-qa` ekran görüntülerini `.playwright-mcp/` altına kaydeder ve yollarını raporlar; navigasyon anlık görüntüleri ve konsol günlükleri de oraya düşer. Bu klasör henüz `.gitignore`'da değildir: commit'e girmemesine dikkat edin ve denetimden sonra silin.
- Ajan dosyaları oturum açıkken elle eklendiyse `/agents` ile yeniden yükleyin ya da oturumu yeniden başlatın.

## Bakım

- Yeni ajan: `.claude/agents/<ad>.md` (frontmatter: `name`, `description`; isteğe bağlı `tools`, `disallowedTools`, `model`, `effort`). `description` içinde "Use proactively after …" ile ne zaman çağrılacağını yazın ve bu dosyadaki tabloya ekleyin.
- Sözdizimi resmi dokümandan doğrulanmıştır: <https://code.claude.com/docs/en/sub-agents>, <https://code.claude.com/docs/en/permissions>, <https://code.claude.com/docs/en/hooks>.
