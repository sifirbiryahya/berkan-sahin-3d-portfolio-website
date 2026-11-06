# ADR-0009: Evler, etkileşim, etiketler ve gezinti çubuğu

- **Durum:** Kabul edildi (Aşama 6, 2026-11-05). Kod: `src/store/{navigation,interaction,labelScreen}.ts`, `src/three/{input,interaction,doors,labels}`, `src/components/scene/*`, `src/config/interaction.ts`.

## Bağlam

Aşama 6, evleri etkileşimli yapar: hover/focus vurgusu, evlerin üstünde etiket levhaları, ev/etiket/çubuk → kapıya yürü → kapı açılır → `entering`. `src/components` ile `src/three` birbirini import edemediği için iki taraf yalnız `src/store` ve `src/config` üzerinden konuşur (ADR-0004).

## Kararlar

### Durum makinesi (ADR-0003'ün kodu)

`store/navigation.ts`: saf `transition(state, event)` + zustand `dispatch`. Olaylar `NAV_CLICKED(houseId)`, `GO_HOME`, `CLICK_GROUND`, `ARRIVED`, `PATH_FAILED`, `DOOR_OPENED`, `CANCEL`, `ROUTE_CHANGED(pathname)`, `BACK`. Faza uymayan olay durumu değiştirmez (aynı nesne döner; abonelere bildirim gitmez). Yürüme isteği olan olaylar (`NAV_CLICKED`, `GO_HOME`) `requestId`'yi artırır; 3D tarafındaki `NavigationBridge` yalnız bu sayaç değişince rotayı planlar. Zemin tıklamasını girdi katmanı kendisi planlar (`requestMove`), makineye yalnız `CLICK_GROUND` bildirir. `entering` sırasında yeni yürüme komutları yok sayılır; çıkış `CANCEL` iledir.

`lastHouseId` kalıcı veridir (kapıda doğma): `DOOR_OPENED` ve `ROUTE_CHANGED` ile yazılır; depolamaya gitmez, rota her değiştiğinde yeniden türetilir (`NavigationSync` kök layout'ta). Karakter ilk kurulumda (`createInitialPlayerSim`) ya da kalıcı Canvas'ta `inside|exiting → idle` geçişinde (`placePlayer`) o evin kapı önüne konur.

### Etiketler: DOM katmanı (sprite/mesh değil)

| Ölçüt              | CanvasTexture sprite / mesh                    | DOM katmanı (seçildi)                               |
| ------------------ | ---------------------------------------------- | --------------------------------------------------- |
| Okunabilirlik      | Doku çözünürlüğüne bağlı, eğik/uzakta bulanık  | Net metin, her DPR'de                               |
| Erişilebilirlik    | Odaklanamaz, ekran okuyucuya görünmez          | Gerçek `<a>`: Tab/Enter, `aria-label`               |
| Tasarım sadakati   | `glass-surface`, ikon, tipografi taklit edilir | Aynı token'lar ve `HOUSE_ICONS`                     |
| Maliyet            | 4 ek draw call + doku bellek                   | 4 öğe `transform` yazımı (kare başı, React'siz)     |
| Derinlik gizlemesi | Var (çatı/ağaç levhanın önüne geçer)           | Yok: levha çatının üstünde durur, kenara kenetlenir |

drei `Html` ADR-0002 uyarınca kullanılmaz (dev'de StrictMode hatası, `next/link` bağlamı yok). Kanal: `LabelProjector` (kamera rig'inden sonra, `FRAME_PRIORITY.labels = -0.5`; pozitif öncelik R3F'in oto-render'ını kapatır) çapaları ekrana izdüşürür, `store/labelScreen.ts`'e yazar ve dinleyicileri çağırır; `HouseLabels` aynı karede `style.transform` yazar. Bu veri 60 Hz değiştiği için zustand'a girmez.

Etiketler ve alt çubuk aynı `useHouseLink` kancasını kullanır: düz birincil tık + sahne `ready` + faz uygun ise `preventDefault` ve `NAV_CLICKED`; aksi halde (değiştirici tuş, orta tık, WebGL yok, sahne `failed`, `entering` açık) bağlantı bağlantı olarak çalışır.

### Hover/focus vurgusu: ters-gövde konturu

Vurgulanan evin birleşik mesh'leri (`walls, timber, roof, stone, glass`) aynı geometriyle `BackSide` + amber `MeshBasicMaterial` ile %3,5 büyütülmüş olarak çizilir; yalnız gerçek siluetin dışına taşan kenar görünür. Ev başına gizli grup (geometri ve materyal paylaşılır), yalnız vurgulandığında görünür: sürekli maliyet yok. Reddedilenler: postprocessing outline (ek geçiş, bağımlılık, yalnız yüksek katmanda var), emissive için materyal klonu (paylaşılan materyal kuralı ve ev bütçesi: 6 materyal), kenar çizgileri (WebGL'de 1 px, okunmaz). Hover, canvas'ta fare `pointermove` ile (kare başına en çok bir seçim) bulunur; `store/interaction.ts` hover (fare) ve focus (klavye) durumunu tutar, vurgu = hover ?? focus; 3D ev, etiket ve çubuk girişi aynı durumu okur.

### Kapı

Kapak zaten ayrı mesh (`door-pivot` > `door`, menteşe solda). `DoorController` karakter hedef evin kapısına `openDistanceM` içine girince kapağı içe doğru `openAngleDeg` açar (üstel yumuşatma, kare hızından bağımsız; reduced-motion'da anında). Açıklık `openedAt` eşiğini geçince ve faz `approachingDoor` ise `DOOR_OPENED`. Duvarda boşluk yok: kapak içe dönerken duvarın içine girer, arkasında kapı boyutunda sıcak bir quad görünür (cam batch'ine eklendi: yeni mesh/materyal yok, ev bütçesi 6/6 korunur). `DoorLight`: kapı önüne düşen sıcak ışık, 4 additive quad, açıklık sıfırken çizilmez.

### Girdi ve dokunma

`PointerInput` (eski `GroundClickInput`): sağ tık = yürü; fare sol tıkı = yalnız ev (zemin sol tıkı Aşama 5'teki gibi etkisiz); dokunma/kalem kısa ve kımıldamayan temas (`INTERACTION.tap`) = yürü ya da eve gir. **Uzun basış kararı:** dokunmadan sonra gelen `contextmenu` yalnız `preventDefault` edilir, komut vermez (dokunma zaten verdi; Android çift komut üretmez, iOS tutarlıdır). Bir ev tıklaması (çatı dahil) hedef olarak o evin kapı önü noktasını verir (`doorApproachPoint`), böylece "çatıya tıklamada giriş noktası bina içine düşer" sorunu evler için kökten kalkar; çeşme gibi nokta döndüren hacimlerde üst yüzden girilen ışın, kameraya bakan yüze geri çekilir (`towardCamera`). Ev tıklama hacmi artık sabit 9 m değil, varyanttan türetilir (`houseClickHeightM`).

### Giriş overlay'i (geçici)

**Aşama 7'de değişti (ADR-0010):** `EnteringOverlay` kaldırıldı; `entering` artık gerçek giriş sekansıdır, Vazgeç/Esc yalnız sekans başlamadan önce çalışır, reduced-motion'da zemin tıklaması da anında yerleşir.

### contact evi

Çeşmeye tam bakan yaw (-121°) kapıyı kameradan uzağa çeviriyordu (kamera güneyden kuzeye bakar, ev çeşmenin güneyinde tek evdir). Ev, kapı batı-güneybatıya bakacak şekilde döndürüldü (-70°; çeşmeden sapma ≤ 60°), kuzeye/geriye çekildi ve küçültüldü. `config/world.test.ts` ve `three/interaction/layout.test.ts`: kapı çeşmeye ≤ 60° sapar, varsayılan kameradan görünür (cos ≥ 0,5), hiçbir ev lensten 20 m'den yakın değildir.

## Sonuçlar

- Yeni bağımlılık yok.
- Etiketler çatı üstünde durur, derinlikle gizlenmez; çok dar ekranlarda çakışma Aşama 9'da gerçek cihazla ölçülecek.
- Alt çubukta "Hakkımda" ve "Ana Sayfa" PLAN §6 varsayılanına göre vardır (tasarım görselinde Hakkımda yoktu).
- Klavyeyle serbest yürüme (WASD) ve Ayarlar (⚙) bu aşamaya alınmadı.
