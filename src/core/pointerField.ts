import { FRAME_RATE } from "../constants/parameters";
import type { PlacedGlyph } from "../types/sketch";
import { createSeededRandom } from "../utils/random";

const STEP_MS = 1000 / FRAME_RATE;
/** 画面が止まったあとに、まとめて進める計算の上限 */
const MAX_STEPS = 4;
/** 目標の位置へ引く強さと、1ステップで残る速さ。小さく弾んで止まる */
const STIFFNESS = 0.06;
const DAMPING = 0.84;
/** ずれと速さがこれより小さければ、止まったとみなす (円の半径に対する比) */
const REST_THRESHOLD = 0.0002;
const REST_ANGLE_THRESHOLD = 0.004;
/** 強さが最大のとき、中心の文字が動く距離 (届く範囲に対する比) */
const MAX_PUSH_RATIO = 0.5;
/** 強さが最大のとき、飛び散る文字の1ステップの速さ (円の半径に対する比) */
const BURST_SPEED = 0.18;
/** クリックした場所から離れるほど勢いを弱める距離 (円の半径に対する比) */
const BURST_REACH = 1;
/** 飛ぶ向きのばらつきと、1ステップで回る角度の上限 (ラジアン) */
const BURST_SPREAD = 0.8;
const BURST_SPIN = 0.5;
/** 飛び散った直後に、ばねがゆるんでいる割合の減り方と、その間の減速 */
const LOOSENESS_DECAY = 0.97;
const LOOSE_DAMPING = 0.95;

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

interface Burst {
  x: number;
  y: number;
  strength: number;
}

/** カーソルに押された文字と、クリックで飛び散った文字の動きを計算する */
export class PointerField {
  offsetX = new Float32Array(0);
  offsetY = new Float32Array(0);
  angle = new Float32Array(0);
  /** ずれた文字を囲む範囲。すべて元の位置にあればnull */
  region: Region | null = null;
  private velocityX = new Float32Array(0);
  private velocityY = new Float32Array(0);
  private spin = new Float32Array(0);
  /** 1なら元の位置に戻る力が働かず、0ならふつうのばねとして動く */
  private looseness = new Float32Array(0);
  private pendingBursts: Burst[] = [];
  private readonly random = createSeededRandom(709);
  private lastMs = 0;

  /** すべての文字を元の位置に戻す */
  reset(): void {
    for (const values of this.getBuffers()) values.fill(0);
    this.region = null;
    this.pendingBursts = [];
  }

  /** 指定した位置から文字を飛び散らせる。次に動きを進めるときに反映する */
  burst(x: number, y: number, strength: number): void {
    this.pendingBursts.push({ x, y, strength });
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
    const isIdle =
      !settings.position && !this.region && !this.pendingBursts.length;
    if (isIdle || steps <= 0) return;
    this.ensureCapacity(glyphs.length);
    for (const burst of this.pendingBursts) this.launch(glyphs, burst);
    this.pendingBursts = [];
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
      rotation: glyph.rotation + (this.angle[index] ?? 0),
    }));
  }

  /** クリックした場所から離れる向きに、文字へ勢いと回転を与える */
  private launch(
    glyphs: readonly PlacedGlyph[],
    { x, y, strength }: Burst,
  ): void {
    for (let index = 0; index < glyphs.length; index++) {
      const deltaX = glyphs[index].x + this.offsetX[index] - x;
      const deltaY = glyphs[index].y + this.offsetY[index] - y;
      const falloff = Math.exp(
        -((Math.hypot(deltaX, deltaY) / BURST_REACH) ** 2),
      );
      const speed =
        BURST_SPEED * strength * falloff * (0.4 + this.random() * 0.6);
      const direction =
        Math.atan2(deltaY, deltaX) + (this.random() - 0.5) * BURST_SPREAD;
      this.velocityX[index] += Math.cos(direction) * speed;
      this.velocityY[index] += Math.sin(direction) * speed;
      this.spin[index] +=
        (this.random() * 2 - 1) * BURST_SPIN * strength * falloff;
      this.looseness[index] = 1;
    }
  }

  /** 1ステップ分だけ動かし、ずれた文字の範囲を求め直す */
  private advance(
    glyphs: readonly PlacedGlyph[],
    settings: PointerSettings,
  ): void {
    const { offsetX, offsetY, velocityX, velocityY } = this;
    const { angle, spin, looseness } = this;
    let left = Number.POSITIVE_INFINITY;
    let top = Number.POSITIVE_INFINITY;
    let right = Number.NEGATIVE_INFINITY;
    let bottom = Number.NEGATIVE_INFINITY;
    for (let index = 0; index < glyphs.length; index++) {
      const { x, y, size } = glyphs[index];
      const [targetX, targetY] = getPush(x, y, settings);
      const loose = looseness[index];
      const stiffness = STIFFNESS * (1 - loose) ** 2;
      const damping = DAMPING + (LOOSE_DAMPING - DAMPING) * loose;
      looseness[index] = loose < 0.01 ? 0 : loose * LOOSENESS_DECAY;
      velocityX[index] =
        (velocityX[index] + (targetX - offsetX[index]) * stiffness) *
        damping;
      velocityY[index] =
        (velocityY[index] + (targetY - offsetY[index]) * stiffness) *
        damping;
      spin[index] = (spin[index] - angle[index] * stiffness) * damping;
      offsetX[index] += velocityX[index];
      offsetY[index] += velocityY[index];
      angle[index] += spin[index];
      if (
        targetX === 0 &&
        targetY === 0 &&
        Math.abs(offsetX[index]) + Math.abs(offsetY[index]) <
          REST_THRESHOLD &&
        Math.abs(velocityX[index]) + Math.abs(velocityY[index]) <
          REST_THRESHOLD &&
        Math.abs(angle[index]) + Math.abs(spin[index]) <
          REST_ANGLE_THRESHOLD
      ) {
        offsetX[index] = 0;
        offsetY[index] = 0;
        velocityX[index] = 0;
        velocityY[index] = 0;
        angle[index] = 0;
        spin[index] = 0;
        looseness[index] = 0;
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
    const grow = (values: Float32Array) => {
      const grown = new Float32Array(count * 2);
      grown.set(values);
      return grown;
    };
    this.offsetX = grow(this.offsetX);
    this.offsetY = grow(this.offsetY);
    this.angle = grow(this.angle);
    this.velocityX = grow(this.velocityX);
    this.velocityY = grow(this.velocityY);
    this.spin = grow(this.spin);
    this.looseness = grow(this.looseness);
  }

  /** 文字ごとの値を持つ配列をまとめて返す */
  private getBuffers(): Float32Array[] {
    return [
      this.offsetX,
      this.offsetY,
      this.angle,
      this.velocityX,
      this.velocityY,
      this.spin,
      this.looseness,
    ];
  }
}
