import { FRAME_RATE } from "../constants/parameters";
import type { PlacedGlyph } from "../types/sketch";

const STEP_MS = 1000 / FRAME_RATE;
/** 画面が止まったあとに、まとめて進める計算の上限 */
const MAX_STEPS = 4;
/** 目標の位置へ引く強さと、1ステップで残る速さ。小さく弾んで止まる */
const STIFFNESS = 0.06;
const DAMPING = 0.84;
/** ずれと速さがこれより小さければ、止まったとみなす (円の半径に対する比) */
const REST_THRESHOLD = 0.0002;
/** 強さが最大のとき、中心の文字が動く距離 (届く範囲に対する比) */
const MAX_PUSH_RATIO = 0.5;

interface PointerSettings {
  /** 円の中心を原点、半径を1とするカーソルの位置。なければnull */
  position: { x: number; y: number } | null;
  radius: number;
  strength: number;
}

/** 半径1の円の座標で表した範囲 */
export interface Region {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** カーソルから離れる向きに、文字をずらす量を求める */
export function getPush(
  x: number,
  y: number,
  { position, radius, strength }: PointerSettings,
): [number, number] {
  if (!position) return [0, 0];
  const deltaX = x - position.x;
  const deltaY = y - position.y;
  const distance = Math.hypot(deltaX, deltaY);
  if (distance >= radius) return [0, 0];
  const push =
    radius * strength * MAX_PUSH_RATIO * (1 - distance / radius) ** 2;
  if (distance === 0) return [0, -push];
  return [(deltaX / distance) * push, (deltaY / distance) * push];
}

/** カーソルに押された文字のずれを、ばねの動きで計算する */
export class PointerField {
  offsetX = new Float32Array(0);
  offsetY = new Float32Array(0);
  /** ずれた文字を囲む範囲。すべて元の位置にあればnull */
  region: Region | null = null;
  private velocityX = new Float32Array(0);
  private velocityY = new Float32Array(0);
  private lastMs = 0;

  /** すべての文字を元の位置に戻す */
  reset(): void {
    for (const values of this.getBuffers()) values.fill(0);
    this.region = null;
  }

  /** 指定した時刻まで動きを進める */
  update(
    glyphs: readonly PlacedGlyph[],
    settings: PointerSettings,
    nowMs: number,
  ): void {
    // 小数の誤差で、録画の1フレームが0ステップになるのを防ぐ
    const steps = Math.floor((nowMs - this.lastMs) / STEP_MS + 0.001);
    if (steps < 0 || steps > MAX_STEPS) this.lastMs = nowMs;
    else this.lastMs += steps * STEP_MS;
    if (!settings.position && !this.region) return;
    this.ensureCapacity(glyphs.length);
    const stepCount = Math.min(MAX_STEPS, steps);
    for (let step = 0; step < stepCount; step++) {
      this.advance(glyphs, settings);
    }
  }

  /** ずれを反映した配置を返す */
  displace(glyphs: readonly PlacedGlyph[]): readonly PlacedGlyph[] {
    if (!this.region) return glyphs;
    return glyphs.map((glyph, index) => ({
      ...glyph,
      x: glyph.x + (this.offsetX[index] ?? 0),
      y: glyph.y + (this.offsetY[index] ?? 0),
    }));
  }

  /** 1ステップ分だけ動かし、ずれた文字の範囲を求め直す */
  private advance(
    glyphs: readonly PlacedGlyph[],
    settings: PointerSettings,
  ): void {
    const { offsetX, offsetY, velocityX, velocityY } = this;
    let left = Number.POSITIVE_INFINITY;
    let top = Number.POSITIVE_INFINITY;
    let right = Number.NEGATIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (let index = 0; index < glyphs.length; index++) {
      const { x, y, size } = glyphs[index];
      const [targetX, targetY] = getPush(x, y, settings);
      velocityX[index] =
        (velocityX[index] + (targetX - offsetX[index]) * STIFFNESS) *
        DAMPING;
      velocityY[index] =
        (velocityY[index] + (targetY - offsetY[index]) * STIFFNESS) *
        DAMPING;
      offsetX[index] += velocityX[index];
      offsetY[index] += velocityY[index];
      if (
        targetX === 0 &&
        targetY === 0 &&
        Math.abs(offsetX[index]) + Math.abs(offsetY[index]) <
          REST_THRESHOLD &&
        Math.abs(velocityX[index]) + Math.abs(velocityY[index]) <
          REST_THRESHOLD
      ) {
        offsetX[index] = 0;
        offsetY[index] = 0;
        velocityX[index] = 0;
        velocityY[index] = 0;
        continue;
      }
      // 回転した文字と、縦書きで寄せた句読点も収まる余白をとる
      left = Math.min(left, x + Math.min(0, offsetX[index]) - size);
      right = Math.max(right, x + Math.max(0, offsetX[index]) + size);
      top = Math.min(top, y + Math.min(0, offsetY[index]) - size);
      bottom = Math.max(bottom, y + Math.max(0, offsetY[index]) + size);
    }
    this.region = left < right ? { left, top, right, bottom } : null;
  }

  /** 文字が増えたら、今の動きを保ったまま配列を広げる */
  private ensureCapacity(count: number): void {
    if (this.offsetX.length >= count) return;
    const [offsetX, offsetY, velocityX, velocityY] = this.getBuffers().map(
      (values) => {
        const grown = new Float32Array(count * 2);
        grown.set(values);
        return grown;
      },
    );
    this.offsetX = offsetX;
    this.offsetY = offsetY;
    this.velocityX = velocityX;
    this.velocityY = velocityY;
  }

  /** 文字ごとの値を持つ配列をまとめて返す */
  private getBuffers() {
    return [this.offsetX, this.offsetY, this.velocityX, this.velocityY];
  }
}
