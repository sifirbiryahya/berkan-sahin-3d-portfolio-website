# src/store

İstemci durumu (Zustand) ve saf durum makineleri (ör. `navigation/`). React ve three'ye bağımlı olmayan mantık burada kalır; böylece Vitest ile doğrudan test edilir.

`src/components`, `src/three` ve `src/app` import **edilemez** (ADR-0004).

- `navigation.ts`: meydan ↔ ev akışı (ADR-0003, ADR-0010). `sequence.ts`: kapı geçişinin zaman çizelgesi.
- `room.ts`: gezilebilir oda (ADR-0013). Gezinme makinesinin üstüne oturur: bir iç sayfanın sayfa olarak mı oda olarak mı gösterildiğini ve odada ne olduğunu tutar (`transitionRoom` saf; uymayan olay aynı nesneyi döndürür). `insets` makinenin parçası değildir: sayfanın ölçtüğü boş alan. ADR-0015: paylaşım akışının seçili yazısı (`feed`), akış ve yazı açma istekleri, İletişim odasının penceresi (`panelOpen`).
- `roomContent.ts`: sunucu sayfalarının odaya verdiği içerik (Paylaşımlar sayfasının akışı; ADR-0015). Oda makinesinin parçası değildir.
- `activity.ts`: karakterin ne yaptığı (Aşama 12C, ADR-0019): sahne bulunduğu bölgeyi, henüz kurulmamış bölgeleri (`pendingDistricts`; arayüz "Bölge yükleniyor…" der), kullandığı oturak ya da aleti ve bitirdiği rotayı yalnızca değişince yazar; arayüz "Aletler" ve "Kalk" isteklerini bir sayaçla (`nonce`) yazar, sahne köprüsü (`ActivityBridge`) bir kez uygular.
- `scene.ts`: sahne yaşam döngüsü. `settings.ts`: kalıcı ayarlar. `interaction.ts`, `labelScreen.ts`: meydan etkileşimi.
