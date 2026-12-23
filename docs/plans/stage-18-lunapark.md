# Aşama 18: Lunapark'ın yenilenmesi (Sketchfab modelleri, hızlı tren, çarpışan oto, balon vurma)

Onay: 2026-12-23. Dal: `stage-18` (`stage-17` üstünden). `docs/plans/stage-12g-lunapark-2.md`'nin yerine geçer: onun B, C ve D bölümlerinin simülasyon kuralları burada da geçerlidir, yerleşimi ve model kararları geçmez.

## Bağlam

Sahibi lunaparkın görünüşünü beğenmiyor ve hazır, güzel modeller istiyor. 20 Sketchfab GLB'sini (hepsi CC BY 4.0, `asset.extras`'ta yazar ve kaynak var) `assets/models/sketchfab-lunapark/` klasörüne indirdi. Yol, gym'inkiyle aynıdır (ADR-0023): köşe rengine pişirme, sadeleştirme, `/kaynaklar` sayfasında atıf.

## Kurallar

- Çizim çağrısı: `low` ≤ 120, `medium`/`high` ≤ 200. Üçgen: 160 bin / 400 bin. Sınırlar değişmez.
- Her modelin iki sürümü olur: `low` (telefonların başlangıcı) ve ayrıntılı (`medium`, `high`; ziyaretçi ayarlardan seçer).
- Pembe ve mor yok: model renkleri `recolor` / `remap` ile sahanın paletine çekilir.
- Model inmezse eski kod çizimi yedek kalır.
- Ham dosyalar (229 MB) git'e ve siteye girmez.

## Bölümler

### 18A: Modeller

1. `.gitignore`, `sketchfab-lunapark` paketi, LICENSES.md satırları, `assets/models/README.md`.
2. Temizlik: dolabın tabela yazıları, mısır taneleri, gökyüzü küreleri (basket makinesi, korku evi), Steampunk tezgâhın adası atılır; paslı vagon ve pembe parçalar boyanır.
3. Her dönen ya da hareket eden parça ayrı bir parça adıyla pişer.
4. Önizleme resimleriyle göz kontrolü.

### 18B: Yeni lunapark

1. Dönme dolap, atlı karınca ve gemi yeni modellerle çizilir; üçüne de eskisi gibi binilir.
2. Yiyecek arabaları, sirk çadırı, gişe, çizgili tezgâhlar, korku evi, basket ve kapma makinesi, balonlar yerleşir. Korku evi, basket ve kapma makinesi süstür.
3. Aletleri bağlayan yollar, meydanı dolduran döşeme, tabelanın görünmesi, gece ışıkları.

### 18C: Hızlı tren

Tren rayın üstünde yol uzunluğuna göre ilerler, hızı enerji korunumuna yakındır; binilir, kamera izler. "Hareketi azalt" açıkken binilemez, kısa not çıkar.

### 18D: Çarpışan oto

Bir araba ziyaretçinin, dördü yapay zekânın. Teknenin sürüş altyapısı bir araç tablosuyla genelleşir.

### 18E: Balon vurma

Süreli, atış haklı oyun; fare, dokunma ve klavye (düğme ızgarası). Ödül peluş ayıcık.

### Kapanış

lint + typecheck + test + build, e2e, bütçe ölçümü (gündüz/gece, üç katman), denetim ajanları, önce/sonra resimleri, ADR ve rapor. Push, birleştirme ve yayın sahibin onayını bekler.
