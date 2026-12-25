import { FRAME_RATE } from "../constants/parameters";

/** 録画したフレーム数から、動画の中での時刻 (ms) を求める */
export function getRecordingTimeMs(
  frameIndex: number,
  startTimeMs = 0,
): number {
  return startTimeMs + (frameIndex * 1000) / FRAME_RATE;
}

/** 周期とループ数から、録画するフレーム数を求める */
export function getLoopFrameCount(
  periodMs: number,
  loopCount: number,
): number {
  return Math.round((periodMs * loopCount * FRAME_RATE) / 1000);
}

/** 経過時間に応じて、表示する文字数を求める */
export function getRevealCount(
  glyphCount: number,
  elapsedMs: number,
  revealMs: number,
): number {
  const progress = Math.min(1, Math.max(0, elapsedMs / revealMs));
  return Math.floor(glyphCount * progress);
}
