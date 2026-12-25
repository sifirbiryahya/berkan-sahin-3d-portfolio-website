/**
 * The balloon game of the fun fair (stage 18, docs/adr/0020): its rules and its words, apart from the
 * stall's measures (`balloonStall.ts`) so that the page reads them without the 3D numbers. Plain data
 * with no imports.
 */

/** The games of the fun fair, by id (the id of a `{ kind: "game" }` target and of the usable). */
export type GameId = "balloon";

export const BALLOON_RULES = {
  rows: 3,
  columns: 6,
  darts: 8,
  /** This many popped balloons win the prize. */
  toWin: 6,
  /** The clock starts with the first dart; the visitor may also play without it. */
  seconds: 45,
  /** Said once when this many seconds are left. */
  warnAtS: 10,
} as const;

export const BALLOON_COUNT = BALLOON_RULES.rows * BALLOON_RULES.columns;

/** The balloons' colours with their Turkish names (the names of the buttons), dealt out in turn. */
export const BALLOON_COLORS = [
  { color: "#c8302a", name: "kırmızı" },
  { color: "#f2b23a", name: "sarı" },
  { color: "#2f5f9e", name: "mavi" },
  { color: "#f1ece0", name: "beyaz" },
  { color: "#3f8a4c", name: "yeşil" },
] as const;

/** The colour of a balloon: each row starts two further on, so no two neighbours are alike. */
export function balloonColor(index: number): (typeof BALLOON_COLORS)[number] {
  const row = Math.floor(index / BALLOON_RULES.columns);
  const shift = 2;
  return (
    BALLOON_COLORS[((index % BALLOON_RULES.columns) + row * shift) % BALLOON_COLORS.length] ??
    BALLOON_COLORS[0]
  );
}

export const BALLOON_GAME = {
  id: "balloon",
  /** Turkish name, said in the status and the "Aletler" menu. */
  label: "Balon vurma",
} as const satisfies { id: GameId; label: string };

/** Everything the game says. The name of a button starts with its visible text (WCAG 2.5.3). */
export const BALLOON_TEXT = {
  started: `Balon vurma tezgâhına gelindi. Bir balon seçerek ok atılır. İlk okla ${BALLOON_RULES.seconds} saniye başlar; süresiz oynamak için balonlardan önceki "Süresiz oyna" kutusunu işaretle.`,
  left: "Balon vurma oyunundan çıkıldı.",
  leave: "Çık",
  leaveLabel: "Çık: karakter oyundan çıkar",
  panelLabel: "Balon vurma oyunu",
  gridLabel: "Balonlar",
  time: "Süre",
  untimedValue: "yok",
  darts: "Ok",
  hits: "Vurulan",
  /** How to throw; left out on a low window, where the panel would cover the balloons. */
  hintControls: "Balonlara tıkla, dokun ya da yön tuşları ve Enter ile seç.",
  hintGoal: `${BALLOON_RULES.seconds} saniyede ${BALLOON_RULES.darts} okla ${BALLOON_RULES.toWin} balon vurursan ayıcık senin.`,
  /** Opens what a tight screen leaves out of the panel: how to play and the clock switch. */
  details: "Nasıl oynanır ve süre ayarı",
  untimed: "Süresiz oyna",
  won: "Tebrikler! Peluş ayıcık kazandın.",
  lostDarts: "Oklar bitti. Yeniden dene!",
  lostTime: "Süre bitti. Yeniden dene!",
  again: "Yeniden oyna",
  hit: "Vuruldu.",
  missed: "Iskaladı.",
  hurry: `${BALLOON_RULES.warnAtS} saniye kaldı.`,
  popped: "patladı",
} as const;

/** What is said after a dart: how it went, how many are popped and how many darts are left. */
export function shotText(hit: boolean, hits: number, dartsLeft: number): string {
  const how = hit ? BALLOON_TEXT.hit : BALLOON_TEXT.missed;
  return `${how} Vurulan ${hits}/${BALLOON_RULES.toWin}, ${dartsLeft} ok kaldı.`;
}

/** The accessible name of a balloon's button ("Balon 4, 1. sıra, kırmızı"). */
export function balloonLabel(index: number, popped: boolean): string {
  const row = Math.floor(index / BALLOON_RULES.columns) + 1;
  const name = `Balon ${index + 1}, ${row}. sıra, ${balloonColor(index).name}`;
  return popped ? `${name}, ${BALLOON_TEXT.popped}` : name;
}
