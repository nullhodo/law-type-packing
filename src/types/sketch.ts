export type Rgb = [number, number, number];

export interface PaletteColor {
  name: string;
  hex: string;
  rgb: Rgb;
}

export interface ColorPalette {
  title: string;
  comment: string;
  colors: PaletteColor[];
  isCustomGradient?: boolean;
}

/** 条文の中での役割。役割ごとに色を変える */
export type TextRole = "body" | "heading" | "subject" | "norm";

export interface LawCharacter {
  character: string;
  role: TextRole;
}

/** 半径1の円を原点に置いた座標での、1文字の配置 */
export interface PlacedGlyph extends LawCharacter {
  x: number;
  y: number;
  size: number;
  rotation: number;
}

export type LayoutMode = "lines" | "packing";
export type WritingDirection = "horizontal" | "vertical";
export type FontKey = "mincho" | "gothic" | "round" | "dot";

/** 作品のすべてのパラメータ。JSONに保存し、元に戻す対象にもなる */
export interface SketchParameters {
  layoutMode: LayoutMode;
  textScope: string;
  repeatCount: number;
  writingDirection: WritingDirection;
  lineHeight: number;
  largestGlyph: number;
  smallestGlyph: number;
  glyphGap: number;
  rotationRange: number;
  kanjiOnly: boolean;
  avoidCounters: boolean;
  fontKey: FontKey;
  circleScale: number;
  paletteIndex: number;
  backgroundColorHex: string;
  bodyColorHex: string;
  headingColorHex: string;
  subjectColorHex: string;
  normColorHex: string;
  grainEnabled: boolean;
  grainIntensity: number;
  revealEnabled: boolean;
  revealMs: number;
  pointerEnabled: boolean;
  pointerRadius: number;
  pointerStrength: number;
  burstEnabled: boolean;
  burstStrength: number;
  randomSeedValue: number;
}

export type ColorParamKey =
  | "backgroundColorHex"
  | "bodyColorHex"
  | "headingColorHex"
  | "subjectColorHex"
  | "normColorHex";

export type ControlKey = Exclude<
  keyof SketchParameters,
  ColorParamKey | "paletteIndex" | "randomSeedValue"
>;

export type RandomTargetKey = ControlKey | "paletteColors";
export type RandomTargets = Record<RandomTargetKey, boolean>;

export interface SketchConfigFile {
  sketchTitle: string;
  exportedAt: string;
  resolution: { width: number; height: number };
  elapsedMs: number;
  paletteTitle: string;
  customPalette?: ColorPalette;
  parameters: SketchParameters;
  randomTargets?: RandomTargets;
}
