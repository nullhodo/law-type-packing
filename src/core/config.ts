import { ALL_CONTROLS } from "../constants/controls";
import {
  DEFAULT_PARAMETERS,
  type HiResPreset,
  SKETCH_TITLE,
} from "../constants/parameters";
import type {
  ColorPalette,
  RandomTargets,
  SketchConfigFile,
  SketchParameters,
} from "../types/sketch";
import { getFormattedDate } from "../utils/date";
import { clamp } from "../utils/math";

const MIN_EXPORT_DIMENSION = 1980;
const AUTO_EXPORT_DIMENSION = 2880;

/** 書き出す画像の大きさを決める。縦横とも1980px以上にする */
export function resolveExportSize(
  preset: HiResPreset,
  canvasWidth: number,
  canvasHeight: number,
): { width: number; height: number } {
  if (preset !== "auto") {
    const [width, height] = preset.split("x").map(Number);
    return { width, height };
  }
  const shortSide = Math.max(1, Math.min(canvasWidth, canvasHeight));
  // 極端に細長い画面では、長辺が大きくなりすぎないようにする
  const longSide = Math.max(canvasWidth, canvasHeight);
  const scale = Math.max(
    MIN_EXPORT_DIMENSION / shortSide,
    Math.min(AUTO_EXPORT_DIMENSION / shortSide, 5120 / longSide),
  );
  return {
    width: Math.round(canvasWidth * scale),
    height: Math.round(canvasHeight * scale),
  };
}

/** 書き出すファイルの、拡張子を除いた名前を作る */
export function buildFilenameBase(
  width: number,
  height: number,
  date = new Date(),
): string {
  return `${SKETCH_TITLE}_${getFormattedDate(date)}_${width}x${height}`;
}

/** 同じ絵を再現するための設定をまとめる */
export function buildConfigFile(
  params: SketchParameters,
  palettes: readonly ColorPalette[],
  resolution: { width: number; height: number },
  elapsedMs: number,
  randomTargets?: RandomTargets,
): SketchConfigFile {
  const palette = palettes[params.paletteIndex] ?? palettes[0];
  return {
    sketchTitle: SKETCH_TITLE,
    exportedAt: getFormattedDate(),
    resolution,
    elapsedMs,
    paletteTitle: palette.title,
    customPalette: palette.isCustomGradient ? palette : undefined,
    parameters: { ...params },
    randomTargets,
  };
}

/** 読み込んだ値を点検し、足りない値や範囲外の値を直す */
function sanitizeParameters(
  source: Record<string, unknown>,
): SketchParameters {
  const result: Record<string, unknown> = { ...DEFAULT_PARAMETERS };
  for (const control of ALL_CONTROLS) {
    const value = source[control.key];
    if (control.kind === "slider") {
      if (typeof value === "number" && Number.isFinite(value)) {
        result[control.key] = clamp(value, control.min, control.max);
      }
    } else if (control.kind === "toggle") {
      if (typeof value === "boolean") result[control.key] = value;
    } else if (control.options.some((option) => option.value === value)) {
      result[control.key] = value;
    }
  }
  for (const key of Object.keys(DEFAULT_PARAMETERS)) {
    const value = source[key];
    if (key.endsWith("ColorHex")) {
      if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
        result[key] = value.toUpperCase();
      }
    } else if (key === "paletteIndex" || key === "randomSeedValue") {
      if (Number.isInteger(value) && (value as number) >= 0) {
        result[key] = value;
      }
    }
  }
  return result as unknown as SketchParameters;
}

type ParsedConfig =
  | {
      ok: true;
      parameters: SketchParameters;
      elapsedMs: number | null;
      customPalette: ColorPalette | null;
      paletteTitle: string;
      randomTargets: Partial<RandomTargets>;
    }
  | { ok: false; error: string };

/** 保存したJSONを読み取る */
export function parseConfigFile(jsonText: string): ParsedConfig {
  let file: Partial<SketchConfigFile> | null;
  try {
    file = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: "JSONファイルを読み取れませんでした" };
  }
  if (!file?.parameters || typeof file.parameters !== "object") {
    return { ok: false, error: "この作品の設定ファイルではありません" };
  }
  return {
    ok: true,
    parameters: sanitizeParameters({ ...file.parameters }),
    elapsedMs: typeof file.elapsedMs === "number" ? file.elapsedMs : null,
    customPalette: file.customPalette?.colors?.length
      ? { ...file.customPalette, isCustomGradient: true }
      : null,
    paletteTitle: file.paletteTitle ?? "",
    randomTargets: file.randomTargets ?? {},
  };
}
