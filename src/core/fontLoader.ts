import { FONTS } from "../constants/parameters";
import type { FontKey } from "../types/sketch";
import { getUniqueCharacters } from "./lawText";

/** オフラインなどで届かないとき、代わりの書体で描き始めるまでの時間 */
const FONT_TIMEOUT_MS = 8000;

const fontPromises = new Map<FontKey, Promise<void>>();
const readyFonts = new Set<FontKey>();

/** 条文の文字がそろっている書体か */
export function isFontReady(fontKey: FontKey): boolean {
  return readyFonts.has(fontKey);
}

/** 条文に出てくる文字の分だけ、書体を読み込む */
export function loadFont(fontKey: FontKey): Promise<void> {
  const existing = fontPromises.get(fontKey);
  if (existing) return existing;
  const { family, weight } = FONTS[fontKey];
  const promise = Promise.race([
    document.fonts
      .load(`${weight} 32px "${family}"`, getUniqueCharacters())
      .then((faces) =>
        console.log(
          `[law-type-packing] ${family}: ${faces.length}分割を読込`,
        ),
      ),
    new Promise<void>((resolve) => setTimeout(resolve, FONT_TIMEOUT_MS)),
  ])
    .catch((error) =>
      console.warn(`[law-type-packing] ${family}を読み込めません`, error),
    )
    .then(() => {
      readyFonts.add(fontKey);
    });
  fontPromises.set(fontKey, promise);
  return promise;
}
