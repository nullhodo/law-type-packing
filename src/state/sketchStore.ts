import { atom } from "jotai";
import { COLOUR_PALETTES } from "../constants/palettes";
import {
  DEFAULT_PARAMETERS,
  DEFAULT_RANDOM_TARGETS,
  type HiResPreset,
} from "../constants/parameters";
import { type HistoryState, createHistory } from "../core/history";
import type {
  ColorPalette,
  RandomTargets,
  SketchParameters,
} from "../types/sketch";

export const sketchParamsAtom = atom<SketchParameters>(DEFAULT_PARAMETERS);
export const palettesAtom = atom<ColorPalette[]>([...COLOUR_PALETTES]);
export const historyAtom = atom<HistoryState<SketchParameters>>(
  createHistory<SketchParameters>(),
);
export const randomTargetsAtom = atom<RandomTargets>(
  DEFAULT_RANDOM_TARGETS,
);

export const isPanelOpenAtom = atom(true);
/** 操作がなくて自動で閉じたときにtrue */
export const isIdleCollapsedAtom = atom(false);
export const isRandomTargetsDrawerOpenAtom = atom(false);
export const isDebugModeAtom = atom(false);

export const recordingStateAtom = atom({
  isRecording: false,
  elapsedMs: 0,
  isLoopMode: false,
  currentLoop: 1,
  totalLoops: 1,
  periodMs: 0,
});

/** 1周期を1ループとして、パラメータを自動で変える */
export const isPeriodicRandomActiveAtom = atom(false);
export const randomPeriodMsAtom = atom(4000);
export const targetLoopsCountAtom = atom(3);

export const hiResPresetAtom = atom<HiResPreset>("auto");
export const toastAtom = atom<{ id: number; message: string } | null>(
  null,
);
