import { ALL_CONTROLS } from "../constants/controls";
import type {
  ColorPalette,
  RandomTargets,
  SketchParameters,
} from "../types/sketch";
import type { RandomSource } from "../utils/random";
import { applyPalette } from "./palette";

/** 選んだ項目だけを、それぞれの範囲の中でランダムに変える */
export function randomizeParameters(
  params: SketchParameters,
  targets: RandomTargets,
  palettes: readonly ColorPalette[],
  random: RandomSource,
): SketchParameters {
  const changes: Record<string, number | string | boolean> = {
    randomSeedValue: Math.floor(random() * 999999999),
  };
  for (const control of ALL_CONTROLS) {
    if (!targets[control.key]) continue;
    if (control.kind === "slider") {
      const [min, max] = control.randomRange ?? [control.min, control.max];
      const stepCount = Math.round((max - min) / control.step);
      const value =
        min + Math.floor(random() * (stepCount + 1)) * control.step;
      changes[control.key] = Number(value.toFixed(4));
    } else if (control.kind === "toggle") {
      changes[control.key] = random() < 0.5;
    } else {
      const { options } = control;
      changes[control.key] =
        options[Math.floor(random() * options.length)].value;
    }
  }
  const next: SketchParameters = { ...params, ...changes };
  if (!targets.paletteColors) return next;
  return applyPalette(
    next,
    palettes,
    Math.floor(random() * palettes.length),
    null,
    random,
  );
}
