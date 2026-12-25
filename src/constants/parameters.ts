import type {
  FontKey,
  RandomTargets,
  SketchParameters,
} from "../types/sketch";

/** 書き出すファイル名とJSONに使う */
export const SKETCH_TITLE = "law-type-packing";

/** 操作がないとき、パネルを閉じるまでの時間 */
export const UI_IDLE_TIMEOUT_MS = 12000;

export const MAX_HISTORY_DEPTH = 40;
export const FRAME_RATE = 60;

export const FONTS: Record<
  FontKey,
  { label: string; family: string; weight: number }
> = {
  mincho: {
    label: "明朝 (Shippori Mincho)",
    family: "Shippori Mincho",
    weight: 800,
  },
  gothic: {
    label: "ゴシック (Noto Sans JP)",
    family: "Noto Sans JP",
    weight: 700,
  },
  round: {
    label: "丸ゴシック (Zen Maru Gothic)",
    family: "Zen Maru Gothic",
    weight: 700,
  },
  dot: {
    label: "ドット (DotGothic16)",
    family: "DotGothic16",
    weight: 400,
  },
};

/** 文字枠の中心からベースラインまでの距離 (文字サイズに対する比) */
export const BASELINE_OFFSET = 0.38;

export const DEFAULT_PARAMETERS: SketchParameters = {
  layoutMode: "lines",
  textScope: "chapter3",
  repeatCount: 1,
  writingDirection: "horizontal",
  lineHeight: 1.08,
  largestGlyph: 0.3,
  smallestGlyph: 0.016,
  glyphGap: 0.003,
  rotationRange: 0,
  kanjiOnly: true,
  avoidCounters: true,
  fontKey: "mincho",
  circleScale: 0.88,
  paletteIndex: 0,
  backgroundColorHex: "#F6F4EF",
  bodyColorHex: "#17161A",
  headingColorHex: "#E5391F",
  subjectColorHex: "#C8186A",
  normColorHex: "#6A35C9",
  grainEnabled: false,
  grainIntensity: 0.2,
  revealEnabled: true,
  revealMs: 4000,
  pointerEnabled: true,
  pointerRadius: 0.6,
  pointerStrength: 0.5,
  burstEnabled: true,
  burstStrength: 0.5,
  randomSeedValue: 19470503,
};

export const DEFAULT_RANDOM_TARGETS: RandomTargets = {
  layoutMode: true,
  textScope: true,
  repeatCount: true,
  writingDirection: true,
  lineHeight: true,
  largestGlyph: true,
  smallestGlyph: true,
  glyphGap: true,
  rotationRange: true,
  kanjiOnly: true,
  avoidCounters: false,
  fontKey: true,
  circleScale: false,
  grainEnabled: false,
  grainIntensity: false,
  revealEnabled: false,
  revealMs: false,
  pointerEnabled: false,
  pointerRadius: false,
  pointerStrength: false,
  burstEnabled: false,
  burstStrength: false,
  paletteColors: true,
};

export const HIRES_PRESETS = [
  { value: "auto", label: "画面の比率のまま" },
  { value: "2880x3840", label: "2880 × 3840 (3:4)" },
  { value: "3840x2880", label: "3840 × 2880 (4:3)" },
  { value: "2880x2880", label: "2880 × 2880 (1:1)" },
  { value: "3840x2160", label: "3840 × 2160 (16:9)" },
] as const;

export type HiResPreset = (typeof HIRES_PRESETS)[number]["value"];
