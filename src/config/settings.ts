import { MUSIC } from "./audio";
import type { HouseId } from "./routes";
import type { TimeOfDaySetting } from "./timeOfDay";

/**
 * Visitor settings (stage 9): keys, allowed values, defaults, the storage format and every Turkish
 * string of the settings panel and of the simple mode. Plain data, no React and no three types.
 * The background music's on/off and volume are settings too (docs/adr/0018; the music itself is
 * `config/audio.ts`).
 */

export const QUALITY_SETTING_VALUES = ["auto", "low", "medium", "high"] as const;
export type QualitySetting = (typeof QUALITY_SETTING_VALUES)[number];

export const MOTION_SETTING_VALUES = ["system", "reduce"] as const;
export type MotionSetting = (typeof MOTION_SETTING_VALUES)[number];

export const MODE_SETTING_VALUES = ["auto", "simple", "3d"] as const;
export type ModeSetting = (typeof MODE_SETTING_VALUES)[number];

export interface SettingsValues {
  quality: QualitySetting;
  motion: MotionSetting;
  mode: ModeSetting;
  /** Show the control hints ("Sağ tık → Hedef seç"). */
  hints: boolean;
  /**
   * W A S D walk the character (outdoors and in the rooms; the arrows always do). A visitor whose
   * speech input types letters can turn them off (WCAG 2.1.4, docs/adr/0019).
   */
  letterKeys: boolean;
  /** The look of the square: the visitor's local clock, or one fixed moment (stage 11). */
  timeOfDay: TimeOfDaySetting;
  /** The background music plays (docs/adr/0018). */
  music: boolean;
  /** Its volume, a whole percentage (`MUSIC.minVolume` to `MUSIC.maxVolume`). */
  musicVolume: number;
}

export const DEFAULT_SETTINGS: SettingsValues = {
  quality: "auto",
  motion: "system",
  mode: "auto",
  hints: true,
  letterKeys: true,
  timeOfDay: "auto",
  music: true,
  musicVolume: MUSIC.defaultVolume,
};

/**
 * localStorage entry. The key is fixed; the version lives in the stored payload only
 * (`{ version, settings }`): a format change bumps it and a payload of another version is then
 * ignored (the defaults apply) instead of being misread. A new field with a default (`timeOfDay`,
 * stage 11; `music` and `musicVolume`, docs/adr/0018; `letterKeys`, docs/adr/0019) needs no new
 * version: a payload without it
 * gets the default for that field alone.
 */
export const SETTINGS_STORAGE = {
  key: "berkan-portfolio:settings",
  version: 1,
} as const;

/**
 * Simple mode starts by itself on a device with at most this much memory (GB, `navigator.deviceMemory`,
 * which browsers round to a power of two) or when the visitor asked to save data.
 */
export const SIMPLE_MODE_MAX_DEVICE_MEMORY_GB = 2;

/** Why the square runs without the 3D scene (null: it does not). "unsupported" is a real failure. */
export type SimpleReason = "unsupported" | "setting" | "device";

/** Value of the `data-motion` attribute on <html> while the reduced-motion setting is on. */
export const MOTION_ATTRIBUTE = { name: "data-motion", reduce: "reduce" } as const;

/** Id of the <nav> of the square (the second skip link targets it). */
export const SQUARE_MENU_ID = "meydan-menusu";
/** Id of the region that describes the square in words. */
export const SQUARE_REGION_ID = "meydan-aciklamasi";

export interface Choice<T extends string> {
  readonly value: T;
  readonly label: string;
}

/**
 * Note the settings panel shows under the "Kalite" choice: the one part of a tier that cannot
 * change on a running scene is antialiasing (it belongs to the WebGL context, docs/adr/0011
 * addendum). Everything else applies at once.
 */
export const QUALITY_NEXT_LOAD_NOTE =
  "Kenar yumuşatma bir sonraki yüklemede uygulanır; diğer her şey hemen değişir.";

export const SETTINGS_TEXT = {
  openLabel: "Ayarlar",
  title: "Ayarlar",
  description: "Tercihleriniz yalnızca bu tarayıcıda saklanır.",
  close: "Kapat",
  /** The link to the credits of the 3D models (CC BY asks for them to be visible). */
  creditsLink: "3D model kaynakları",
  quality: {
    legend: "Kalite",
    help: `Düşük kalite daha az güç harcar. Otomatik, cihazınızın hızına göre kendini ayarlar. ${QUALITY_NEXT_LOAD_NOTE}`,
    choices: [
      { value: "auto", label: "Otomatik" },
      { value: "low", label: "Düşük" },
      { value: "medium", label: "Orta" },
      { value: "high", label: "Yüksek" },
    ] satisfies readonly Choice<QualitySetting>[],
  },
  motion: {
    legend: "Hareketi azalt",
    help: "Açıkken dalgalar, kamera ve geçişler sakinleşir. Sistem, cihazınızın ayarını izler.",
    choices: [
      { value: "system", label: "Sistem" },
      { value: "reduce", label: "Açık" },
    ] satisfies readonly Choice<MotionSetting>[],
  },
  simple: {
    label: "Basit mod",
    help: "3D meydan yerine sayfaların kart listesini gösterir; 3D dosyaları indirilmez.",
  },
  hints: {
    label: "Kontrol ipuçları",
    help: "Meydanda kısa kullanım ipuçlarını gösterir.",
  },
  letterKeys: {
    label: "Harf tuşlarıyla yürü",
    help: "W, A, S ve D karakteri yürütür. Kapalıyken yalnızca ok tuşları yürütür.",
  },
  timeOfDay: {
    legend: "Günün saati",
    help: "Otomatik, meydanı sizin saatinize göre gösterir: sabah, gündüz, akşam ya da gece.",
    choices: [
      { value: "auto", label: "Otomatik" },
      { value: "morning", label: "Sabah" },
      { value: "day", label: "Gündüz" },
      { value: "evening", label: "Akşam" },
      { value: "night", label: "Gece" },
    ] satisfies readonly Choice<TimeOfDaySetting>[],
  },
} as const;

export const SKIP_LINKS = {
  toContent: "İçeriğe geç",
  toMenu: "3D meydanı atla → menüye geç",
  /** Same link while there is no 3D scene (simple mode, no WebGL2, a failed load). */
  toMenuSimple: "Menüye geç",
} as const;

/** Text alternative of the square (the canvas itself is hidden from assistive technology). */
export const SQUARE_REGION_TEXT = {
  label: "Meydan",
  body: "Dört evin çevrelediği meydan: Hakkımda, CV, Paylaşımlar ve İletişim evleri; meydanda kediler, köpekler ve güvercinler dolaşıyor. Meydanın batısında çitle çevrili bir botanik bahçesi var: çakıl yollar, gül bahçesi ve gül kemeri, nilüferli bir havuz, üzerinden küçük bir köprü geçen bir dere, salkım çiçekli bir çardak, banklar; lale, lavanta, papatya, gelincik, ortanca, süsen ve ayçiçeği tarhları. Meydanın güneybatısında, sahil yolunun batı ucunda çitle çevrili bir oyun parkı var: üç oturaklı bir salıncak, tırmanma kulesine bağlı bir kaydırak, monkey bar, tahterevalli, yaylı atlar, büyük bir kum havuzu, banklar ve bir çeşme. Meydanın güneyinde, sahil yolunun doğu ucunda, denizin kıyısında çitsiz bir açık gym var: kauçuk zeminli, korkuluklu bir platformda barfiks, bench press ve mekik sehpaları, squat rack, kablo istasyonu, halka çerçevesi, kum torbası ve dambıl rafı; platformun güneyinde, yanında lacivert bir tente olan makine salonunda butterfly, lat pulldown, sırta çekiş, leg press, leg extension ve leg curl makineleri, ayarlı bir sehpa, koşu bandı, bisiklet, soyunma dolapları ve bir dambıl alanı; kumsalda palmiyeler, denize bakan banklar, bir cankurtaran kulesi ve bir duş. Menüdeki Bölgeler düğmesi karakteri bu bölgelere götürür; karakter W, A, S, D ya da ok tuşlarıyla yürür, Shift ile koşar. Parkta karakter salıncağa ve tahterevalliye biner, kaydıraktan kayar, monkey barda asılıp ilerler, banka oturur; bunlar fareyle seçilebildiği gibi, parktayken alt bardaki Aletler listesinden de seçilir. Gymde karakter on altı istasyonda çalışır: bench press, squat, omuz press, yana açış, dambıl ve EZ bar ile biceps curl, barfiks ve mekik; butterfly, lat pulldown, sırta çekiş, leg press, leg extension ve leg curl makineleri; koşu bandı ve bisiklet; ya da banka oturur. Bunlar da fareyle ya da Aletler listesinden seçilir ve karakter ayağa kalkana kadar tekrarlar. Hareketi azalt ayarı açıksa karakter aleti alır ama tekrar yapmaz. Kalk düğmesi ya da Escape tuşu karakteri ayağa kaldırır. Gymin doğusunda, kumsaldan denize uzanan tahta bir iskele var: üzerinde fener direkleri, iki bank, halat korkuluk ve bir can simidi; iskelenin ucunda küçük bir motorlu tekne bağlı. Karakter tekneye fareyle ya da iskeledeyken Aletler listesinden biner; yön tuşlarıyla ya da denize tıklayarak sürer, Shift ile hızlanır. İn düğmesi ya da Escape tuşu karakteri tekneden indirir; tekne açıktaysa önce kendiliğinden iskeleye döner, bu sırada düğmenin adı Hemen in olur ve ona basılırsa karakter hemen iner. Hareketi azalt açıkken tekne sallanmaz, açıkta İn denince karakter hemen iner; tekne yine sürülür. Sahil yolunun güneyinde, parkla gymin arasında çitle çevrili bir lunapark var: girişte iki yüksek direk arasında ampullerle yazılmış LUNAPARK tabelası, iki bilet gişesi, yol boyunca ışık zincirleri ve banklar; içinde renkli kabinli büyük bir dönme dolap, çiçekli bir bahçenin ortasında çizgili çatılı bir atlı karınca, yelkenli bir korsan gemisi biçiminde bir gondol, tepeli ve taklalı bir hızlı tren, çarpışan otoların pisti, balon vurma tezgâhı, bir korku evi, basket ve kapma makineleri, çizgili bir sirk çadırı, çizgili tenteli tezgâhlar, yiyecek arabaları ve balonlar. Karakter bunlara fareyle ya da lunaparktayken Aletler listesinden gider; dönme dolapta kabine, atlı karıncada ata biner, gondolda merdivenle güverteye çıkıp gemideki banka, hızlı trende perondan vagona oturur ve alet karakter inene kadar çalışır; boşken dönme dolap ile atlı karınca yavaşça döner, gondol ile tren durur. İn düğmesi ya da Escape tuşu aleti durdurur ve karakter alet durunca biniş noktasında iner; bu sırada düğmenin adı Hemen in olur ve ona basılırsa karakter hemen iner. Hareketi azalt açıkken alet çalışmaz, karakter yalnızca oturur ve İn deyince hemen iner; hızlı tren bu ayarda binişe kapalıdır. Çarpışan otoda karakter kırmızı arabayı yön tuşlarıyla ya da piste tıklayarak sürer, dört araba daha dolaşıp ona çarpar; İn düğmesi ya da Escape tuşu karakteri indirir. Balon vurmada tezgâhtaki on sekiz balona ok atılır: sekiz okla altı balon vuran bir peluş ayıcık kazanır; süre kırk beş saniyedir, istenirse süresiz oynanır. Balonlara fareyle ya da dokunarak nişan alınır, klavyeyle Balonlar düğmelerinde ok tuşları ve Enter kullanılır; Çık düğmesi ya da Escape tuşu oyunu bitirir. Bir hayvana gidilirse karakter onu sever. Hepsi yalnızca görsel bir eğlencedir. 3D sahne yalnızca görseldir; tüm sayfalara menüden ulaşabilirsiniz.",
  /** Without a 3D scene: no mention of it. */
  bodySimple:
    "Hakkımda, CV, Paylaşımlar ve İletişim sayfalarına bu bölümdeki menüden ulaşabilirsiniz.",
} as const;

export const SIMPLE_TEXT = {
  menuLabel: "Sayfalar",
  title: "Basit mod",
  /** Neutral explanation shown by the fallback panel when simple mode was chosen or started by itself. */
  bodySetting:
    "Basit mod açık. Sayfalara kartlardan ulaşabilirsiniz; 3D meydanı istediğinizde açabilirsiniz.",
  bodyDevice:
    "Cihazınıza ve bağlantınıza uygun olarak basit mod açıldı. Sayfalara kartlardan ulaşabilirsiniz; 3D meydanı istediğinizde açabilirsiniz.",
  openScene: "3D'yi aç",
  home: { title: "Ana Sayfa", description: "Berkan Şahin ve kişisel web sitesi" },
  descriptions: {
    about: "Ben kimim ve neler yapıyorum.",
    cv: "Eğitim, deneyim ve yetenekler.",
    posts: "Yazılarım ve notlarım.",
    contact: "Bana mesaj gönderin.",
  } satisfies Record<HouseId, string>,
} as const;
