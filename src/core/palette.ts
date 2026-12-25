import type {
  ColorPalette,
  ColorParamKey,
  Rgb,
  SketchParameters,
} from "../types/sketch";
import { hexToRgb, hslToHex, rgbToHsl } from "../utils/color";
import { type RandomSource, shuffle } from "../utils/random";

/** 本文と背景に求めるコントラスト比 */
const READABLE_CONTRAST = 4;
/** 見出しや強調の色と背景に求めるコントラスト比 */
const VISIBLE_CONTRAST = 2;

const ACCENT_KEYS: ColorParamKey[] = [
  "headingColorHex",
  "subjectColorHex",
  "normColorHex",
];

/** WCAGの相対輝度を求める */
function getLuminance([red, green, blue]: Rgb): number {
  const [linearRed, linearGreen, linearBlue] = [red, green, blue].map(
    (channel) => {
      const ratio = channel / 255;
      return ratio <= 0.04045
        ? ratio / 12.92
        : ((ratio + 0.055) / 1.055) ** 2.4;
    },
  );
  return 0.2126 * linearRed + 0.7152 * linearGreen + 0.0722 * linearBlue;
}

/** 2色のコントラスト比 (1から21) を求める */
export function getContrast(firstHex: string, secondHex: string): number {
  const first = getLuminance(hexToRgb(firstHex));
  const second = getLuminance(hexToRgb(secondHex));
  return (
    (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
  );
}

/** 背景以外の色を、背景とのコントラストが高い順に並べる */
function sortByContrast(
  hexes: readonly string[],
  background: string,
): string[] {
  return hexes
    .filter((hex) => hex !== background)
    .sort(
      (first, second) =>
        getContrast(second, background) - getContrast(first, background),
    );
}

/** 背景に埋もれない色だけを残す。1色もなければ、本文の色を使う */
function pickAccentPool(
  hexes: readonly string[],
  background: string,
  body: string,
): string[] {
  const visible = sortByContrast(hexes, background).filter(
    (hex) =>
      hex !== body && getContrast(hex, background) >= VISIBLE_CONTRAST,
  );
  return visible.length === 0 ? [body] : visible;
}

/**
 * パレットの色を背景と文字に割り当てる。背景色は文字に使わない。
 * 本文には、背景との差がいちばん大きい色を使う
 */
export function applyPalette(
  params: SketchParameters,
  palettes: readonly ColorPalette[],
  paletteIndex: number,
  preferredBackground: string | null = null,
  random: RandomSource | null = null,
): SketchParameters {
  const index = Math.max(0, Math.min(palettes.length - 1, paletteIndex));
  const hexes = [
    ...new Set(palettes[index].colors.map(({ hex }) => hex.toUpperCase())),
  ];
  const bestContrastOf = (hex: string) =>
    getContrast(sortByContrast(hexes, hex)[0], hex);

  let background = preferredBackground?.toUpperCase() ?? "";
  if (!hexes.includes(background)) {
    const readable = hexes.filter(
      (hex) => bestContrastOf(hex) >= READABLE_CONTRAST,
    );
    if (readable.length === 0) {
      background = hexes.reduce((best, hex) =>
        bestContrastOf(hex) > bestContrastOf(best) ? hex : best,
      );
    } else {
      background = random
        ? readable[Math.floor(random() * readable.length)]
        : readable[0];
    }
  }

  const [body] = sortByContrast(hexes, background);
  const accents = pickAccentPool(hexes, background, body);
  const ordered = random ? shuffle(accents, random) : accents;
  return {
    ...params,
    paletteIndex: index,
    backgroundColorHex: background,
    bodyColorHex: body,
    headingColorHex: ordered[0],
    subjectColorHex: ordered[1 % ordered.length],
    normColorHex: ordered[2 % ordered.length],
  };
}

/** 背景と本文はそのままで、残りの役割の色を入れ替える */
export function shuffleAccentColors(
  params: SketchParameters,
  palettes: readonly ColorPalette[],
  random: RandomSource,
): SketchParameters {
  const candidates = pickAccentPool(
    palettes[params.paletteIndex].colors.map(({ hex }) =>
      hex.toUpperCase(),
    ),
    params.backgroundColorHex.toUpperCase(),
    params.bodyColorHex.toUpperCase(),
  );
  const next = { ...params };
  const shuffled = shuffle(candidates, random);
  ACCENT_KEYS.forEach((key, index) => {
    next[key] = shuffled[index % shuffled.length];
  });
  return next;
}

/** 1色の色相・彩度・明度を少しずつ変えて、まとまりのあるパレットを作る */
export function generateGradientPalette(
  seedHex: string,
  hueSpreadDegrees: number,
): ColorPalette {
  const [hue, saturation] = rgbToHsl(...hexToRgb(seedHex));
  const steps = [
    { name: "PAPER", shift: 0, saturationScale: 0.35, lightness: 95 },
    { name: "INK", shift: -0.4, saturationScale: 0.6, lightness: 12 },
    { name: "DEEP", shift: -1, saturationScale: 0.9, lightness: 34 },
    { name: "VIVID", shift: 0, saturationScale: 1, lightness: 45 },
    { name: "BRIGHT", shift: 1, saturationScale: 1, lightness: 52 },
  ];
  return {
    title: `1色から生成 ${seedHex.toUpperCase()}`,
    comment: "選んだ色の濃淡と近い色相",
    isCustomGradient: true,
    colors: steps.map(({ name, shift, saturationScale, lightness }) => {
      const hex = hslToHex(
        hue + shift * hueSpreadDegrees,
        saturation * saturationScale,
        lightness,
      );
      return { name, hex, rgb: hexToRgb(hex) };
    }),
  };
}

/** 1色から作ったパレットを追加する。すでにあれば置き換える */
export function upsertCustomPalette(
  palettes: readonly ColorPalette[],
  palette: ColorPalette,
): { palettes: ColorPalette[]; index: number } {
  const presets = palettes.filter((item) => !item.isCustomGradient);
  return { palettes: [...presets, palette], index: presets.length };
}

/** パレットの色を等幅の帯で並べたCSSグラデーションを作る */
export function getPaletteBandGradient(palette: ColorPalette): string {
  const count = palette.colors.length;
  const stops = palette.colors.map(
    ({ hex }, index) =>
      `${hex} ${(index / count) * 100}% ${((index + 1) / count) * 100}%`,
  );
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}
