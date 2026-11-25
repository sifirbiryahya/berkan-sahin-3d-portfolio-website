import type { ShelfSpec } from "@/config/roomModels";
import { ROOM_PROPS, type RoomItem } from "@/config/rooms";
import { degToRad } from "@/lib/geometry";

import { between, type Random } from "@/three/geometry/rng";

import { layoutBooks } from "../../roomLayout";

import type { RoomKit } from "./kit";

export type BookcaseItem = Extract<RoomItem, { kind: "bookcase" }>;

const HALF = 2;
const SHELF_HEIGHT_MARGIN = 0.05;
const MAX_PULL = 0.04;
const TRINKET_MIN_GAP = 0.2;
const CORK_HEIGHT = 0.025;
const JAR_SEGMENTS = 7;
const BOX_TRINKET = { width: 0.16, height: 0.1, depth: 0.12 };
const JAR_CORK = 0.8;
/** A bookcase model's boards are about this thick, and a row of books starts this far in from its sides. */
const MODEL_BOARD_THICKNESS = 0.03;
const MODEL_BOOK_INSET = 0.04;

/**
 * A bookcase against its back (local z = -depth / 2): a dark carcass, `shelves` boards, rows of books
 * and now and then a jar or a box on the free end of a shelf.
 */
export function buildBookcase(kit: RoomKit, item: BookcaseItem, random: Random): void {
  const { bookcase } = ROOM_PROPS;
  const { width, height, shelves } = item;
  const depth = bookcase.depth;
  const innerWidth = width - bookcase.side * HALF;
  const bodyBottom = bookcase.plinth;
  const bodyTop = height - bookcase.cornice.height;

  kit.box("timber", {
    size: { x: width, y: bookcase.plinth, z: depth - bookcase.cornice.proud },
    at: { x: 0, y: bookcase.plinth / HALF, z: 0 },
    color: bookcase.woodDark,
    omit: ["ny"],
  });
  for (const side of [-1, 1]) {
    kit.box("timber", {
      size: { x: bookcase.side, y: bodyTop - bodyBottom, z: depth },
      at: { x: (side * (width - bookcase.side)) / HALF, y: (bodyTop + bodyBottom) / HALF, z: 0 },
      color: bookcase.wood,
    });
  }
  kit.box("timber", {
    size: { x: innerWidth, y: bodyTop - bodyBottom, z: bookcase.back },
    at: { x: 0, y: (bodyTop + bodyBottom) / HALF, z: -depth / HALF + bookcase.back / HALF },
    color: bookcase.inside,
  });
  kit.box("timber", {
    size: {
      x: width + bookcase.cornice.proud * HALF,
      y: bookcase.cornice.height,
      z: depth + bookcase.cornice.proud,
    },
    at: { x: 0, y: height - bookcase.cornice.height / HALF, z: bookcase.cornice.proud / HALF },
    color: bookcase.woodDark,
  });

  // Shelf boards: the bottom one rests on the plinth, the top one is under the cornice.
  const pitch = (bodyTop - bodyBottom - bookcase.board) / shelves;
  for (let i = 0; i <= shelves; i += 1) {
    const y = bodyBottom + bookcase.board / HALF + i * pitch;
    kit.box("timber", {
      size: { x: innerWidth, y: bookcase.board, z: depth - bookcase.back },
      at: { x: 0, y, z: bookcase.back / HALF },
      color: bookcase.wood,
    });
  }

  for (let i = 0; i < shelves; i += 1) {
    fillShelf(kit, random, {
      innerWidth,
      floorY: bodyBottom + bookcase.board + i * pitch,
      clear: pitch - bookcase.board - SHELF_HEIGHT_MARGIN,
      bookDepth: depth * bookcase.bookDepthShare,
      frontZ: depth / HALF,
      edgeInset: bookcase.board,
    });
  }
}

/** One shelf's worth of books (and now and then a jar or a box on its free end), standing on `floorY`. */
interface ShelfRow {
  /** Width between the two sides. */
  innerWidth: number;
  floorY: number;
  /** Free height above the board. */
  clear: number;
  bookDepth: number;
  /** Where the fronts of the books stand (local z). */
  frontZ: number;
  /** The row starts this far in from each side. */
  edgeInset: number;
}

function fillShelf(kit: RoomKit, random: Random, row: ShelfRow): void {
  const { bookcase } = ROOM_PROPS;
  const { innerWidth, floorY, clear, bookDepth, frontZ, edgeInset } = row;
  const rules = { ...bookcase.books, colorCount: bookcase.books.colors.length };
  const books = layoutBooks(random, innerWidth - edgeInset, clear, rules);
  let edge = 0;
  for (const book of books) {
    const tilt = degToRad(book.tiltDeg);
    const foot = -innerWidth / HALF + edgeInset / HALF + book.x + book.width / HALF;
    kit.box("flat", {
      size: { x: book.width, y: book.height, z: bookDepth },
      at: {
        x: foot + (Math.sin(tilt) * book.height) / HALF,
        y: floorY + bookcase.books.lift + (Math.cos(tilt) * book.height) / HALF,
        z: frontZ - bookDepth / HALF - between(random, 0, MAX_PULL),
      },
      rotation: { x: 0, y: 0, z: -tilt },
      color: bookcase.books.colors[book.colorIndex] ?? "#fff",
    });
    edge = book.x + book.width + Math.sin(tilt) * book.height;
  }
  const free = innerWidth - edgeInset - edge;
  if (free >= TRINKET_MIN_GAP && random() < bookcase.trinketChance) {
    const x = -innerWidth / HALF + edgeInset / HALF + edge + free / HALF;
    const z = frontZ - bookDepth / HALF;
    if (random() < 1 / HALF) {
      const { jars } = bookcase;
      const color =
        jars.colors[Math.floor(random() * jars.colors.length)] ?? jars.colors[0] ?? "#fff";
      kit.cylinder("flat", {
        radiusTop: jars.radius,
        radiusBottom: jars.radius,
        height: jars.height,
        segments: JAR_SEGMENTS,
        at: { x, y: floorY, z },
        color,
      });
      kit.cylinder("flat", {
        radiusTop: jars.radius * JAR_CORK,
        radiusBottom: jars.radius * JAR_CORK,
        height: CORK_HEIGHT,
        segments: JAR_SEGMENTS,
        at: { x, y: floorY + jars.height, z },
        color: jars.cork,
      });
    } else {
      kit.box("timber", {
        size: { x: BOX_TRINKET.width, y: BOX_TRINKET.height, z: BOX_TRINKET.depth },
        at: { x, y: floorY + BOX_TRINKET.height / HALF, z },
        color: bookcase.woodDark,
      });
    }
  }
}

/** Books on every board of a bookcase model (`ROOM_MODEL_SHELVES`): the shelves of the model are bare. */
export function addShelfBooks(kit: RoomKit, random: Random, spec: ShelfSpec): void {
  spec.boardTops.forEach((floorY, index) => {
    const ceiling = spec.boardTops[index + 1] ?? spec.topHeight;
    fillShelf(kit, random, {
      innerWidth: spec.innerWidth,
      floorY,
      clear: ceiling - floorY - SHELF_HEIGHT_MARGIN - MODEL_BOARD_THICKNESS,
      bookDepth: spec.bookDepth,
      frontZ: spec.frontZ,
      edgeInset: MODEL_BOOK_INSET,
    });
  });
}
