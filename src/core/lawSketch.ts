import p5 from "p5";
import { FONTS, FRAME_RATE } from "../constants/parameters";
import type { PlacedGlyph, SketchParameters } from "../types/sketch";
import { createSeededRandom } from "../utils/random";
import { isFontReady, loadFont } from "./fontLoader";
import { createGlyphRasterizer } from "./glyphRasterizer";
import {
  buildSvg,
  drawDisplacedGlyphs,
  drawGlyphs,
  drawGrain,
  getCircle,
} from "./glyphRenderer";
import {
  filterKanji,
  filterPunctuation,
  getLawCharacters,
  getRepeatCount,
} from "./lawText";
import { type CircleRow, layoutLines } from "./lineLayout";
import { type GlyphRasterizer, packGlyphs } from "./packingLayout";
import { PointerField } from "./pointerField";
import { VideoRecorder } from "./recorder";
import {
  getLoopFrameCount,
  getRecordingTimeMs,
  getRevealCount,
} from "./timeline";

/** 1フレームのうち、文字を詰める計算に使う時間 */
const PACKING_BUDGET_MS = 20;
/** 周期ランダムのとき、周期のこの割合までに表示を終える */
const PERIODIC_REVEAL_RATIO = 0.6;

const LAYOUT_KEYS: (keyof SketchParameters)[] = [
  "layoutMode",
  "textScope",
  "repeatCount",
  "writingDirection",
  "lineHeight",
  "largestGlyph",
  "smallestGlyph",
  "glyphGap",
  "rotationRange",
  "kanjiOnly",
  "avoidCounters",
  "fontKey",
  "randomSeedValue",
];
const STYLE_KEYS: (keyof SketchParameters)[] = [
  "circleScale",
  "bodyColorHex",
  "headingColorHex",
  "subjectColorHex",
  "normColorHex",
];

interface SketchCallbacks {
  getParams: () => SketchParameters;
  isDebug: () => boolean;
  /** 周期が終わったら、次のパラメータに変える */
  onPeriodEnd: () => void;
  onLoopChange: (currentLoop: number) => void;
  onRecordingTime: (elapsedMs: number) => void;
  onRecordingComplete: () => void;
}

/** 指定した項目の値をつなげて、変化を調べるための文字列にする */
const buildKey = (
  params: SketchParameters,
  keys: (keyof SketchParameters)[],
) => keys.map((key) => params[key]).join("|");

/** p5のインスタンスと、時刻・配置・描画の状態をまとめて持つ */
export class LawSketch {
  readonly recorder: VideoRecorder;
  private readonly instance: p5;
  private canvas!: HTMLCanvasElement;
  private layer!: p5.Graphics;

  private glyphs: PlacedGlyph[] = [];
  private rows: CircleRow[] = [];
  private packer: Generator<PlacedGlyph, void, void> | null = null;
  private packingMs = 0;
  private layoutKey = "";
  private layerKey = "";
  private drawnCount = 0;
  private readonly rasterizers = new Map<string, GlyphRasterizer>();

  private readonly pointerField = new PointerField();
  /** キャンバス上のカーソルの位置 (CSSピクセル) */
  private pointer: { x: number; y: number } | null = null;
  private readonly pointerListeners = new AbortController();

  private cycleStartMs = 0;
  private frozenElapsedMs: number | null = null;
  private recordingStartMs = 0;
  private targetFrames = Number.POSITIVE_INFINITY;
  private periodMs: number | null = null;
  private currentLoop = 1;
  private lastReportedSecond = -1;

  constructor(
    container: HTMLElement,
    private readonly callbacks: SketchCallbacks,
  ) {
    this.recorder = new VideoRecorder(() => this.canvas);
    this.instance = new p5((p: p5) => {
      p.setup = () => {
        const renderer = p.createCanvas(p.windowWidth, p.windowHeight);
        this.canvas = renderer.elt as HTMLCanvasElement;
        this.layer = p.createGraphics(p.windowWidth, p.windowHeight);
        p.frameRate(FRAME_RATE);
        this.cycleStartMs = performance.now();
      };
      p.windowResized = () => {
        // 録画中に大きさが変わると、動画が壊れる
        if (!this.recorder.isRecording) this.resize();
      };
      p.draw = () => this.draw();
    }, container);
    this.listenToPointer(container);
  }

  /** p5を片付ける */
  remove(): void {
    this.pointerListeners.abort();
    this.instance.remove();
  }

  /** 画面の大きさ (CSSピクセル) を返す */
  getCanvasSize(): { width: number; height: number } {
    return { width: this.instance.width, height: this.instance.height };
  }

  /** 表示を始めてからの経過時間を返す */
  getElapsedMs(): number {
    return this.frozenElapsedMs ?? this.now() - this.cycleStartMs;
  }

  /** 先頭の文字から表示し直す */
  replay(): void {
    this.frozenElapsedMs = null;
    this.cycleStartMs = this.now();
  }

  /** 指定した経過時間の絵で止める */
  freezeAt(elapsedMs: number): void {
    this.frozenElapsedMs = elapsedMs;
  }

  /** 止めていた表示を、その時点から動かす */
  release(): void {
    if (this.frozenElapsedMs === null) return;
    this.cycleStartMs = this.now() - this.frozenElapsedMs;
    this.frozenElapsedMs = null;
  }

  /** 周期ランダムを始める。nullなら止める */
  setPeriod(periodMs: number | null): void {
    if (periodMs !== null && this.periodMs === null) this.replay();
    this.periodMs = periodMs;
  }

  /** 録画を始める。ループ数を指定すると、ちょうどの長さで止まる */
  async startRecording(loopCount: number | null): Promise<boolean> {
    await loadFont(this.callbacks.getParams().fontKey);
    if (loopCount !== null) {
      // 途中で切り替わる書体も、先にそろえておく
      await Promise.all(
        (Object.keys(FONTS) as (keyof typeof FONTS)[]).map(loadFont),
      );
    }
    this.finishLayout(this.callbacks.getParams());
    const startedAt = performance.now();
    if (!(await this.recorder.start())) return false;
    this.recordingStartMs = startedAt;
    this.targetFrames =
      loopCount !== null && this.periodMs !== null
        ? getLoopFrameCount(this.periodMs, loopCount)
        : Number.POSITIVE_INFINITY;
    this.currentLoop = 1;
    this.lastReportedSecond = -1;
    this.replay();
    return true;
  }

  /** 録画を止めて保存する */
  async stopRecording(filenameBase: string): Promise<string | null> {
    const elapsedMs = this.getElapsedMs();
    const saving = this.recorder.stop(filenameBase);
    this.targetFrames = Number.POSITIVE_INFINITY;
    this.cycleStartMs = this.now() - elapsedMs;
    this.resize();
    return saving;
  }

  /** 今の瞬間の絵を、指定した大きさで描き直してJPGにする */
  async renderHighResolution(
    width: number,
    height: number,
  ): Promise<{ blob: Blob; elapsedMs: number }> {
    const params = this.callbacks.getParams();
    const elapsedMs = this.getElapsedMs();
    await loadFont(params.fontKey);
    this.finishLayout(params);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("2Dキャンバスを使えません");
    context.fillStyle = params.backgroundColorHex;
    context.fillRect(0, 0, width, height);
    drawGlyphs(
      context,
      this.pointerField.displace(this.glyphs),
      0,
      this.getVisibleCount(params, elapsedMs),
      params,
      width,
      height,
    );
    this.applyGrain(context, params, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.95),
    );
    if (!blob) throw new Error("画像を作れませんでした");
    return { blob, elapsedMs };
  }

  /** 今の絵をSVGにする */
  async renderSvg(width: number, height: number): Promise<string> {
    const params = this.callbacks.getParams();
    await loadFont(params.fontKey);
    this.finishLayout(params);
    return buildSvg(
      this.pointerField
        .displace(this.glyphs)
        .slice(0, this.getVisibleCount(params, this.getElapsedMs())),
      params,
      width,
      height,
    );
  }

  /** 録画中はフレーム数から、それ以外は実時間から時刻を求める */
  private now(): number {
    return this.recorder.isRecording
      ? getRecordingTimeMs(
          this.recorder.capturedFrames,
          this.recordingStartMs,
        )
      : performance.now();
  }

  /** カーソルや指の位置を追う。操作パネルの上にあるときは、離れたとみなす */
  private listenToPointer(container: HTMLElement): void {
    const { signal } = this.pointerListeners;
    const track = ({ clientX, clientY }: PointerEvent) => {
      const { left, top } = container.getBoundingClientRect();
      this.pointer = { x: clientX - left, y: clientY - top };
    };
    const release = () => {
      this.pointer = null;
    };
    container.addEventListener("pointermove", track, { signal });
    container.addEventListener(
      "pointerdown",
      (event) => {
        track(event);
        if (event.button === 0) this.burstAtPointer();
      },
      { signal },
    );
    container.addEventListener("pointerleave", release, { signal });
    container.addEventListener("pointercancel", release, { signal });
  }

  /** カーソルの位置を、円の中心を原点、半径を1とする座標で返す */
  private getPointerPosition(params: SketchParameters) {
    if (!this.pointer) return null;
    const { centerX, centerY, radius } = getCircle(
      this.instance.width,
      this.instance.height,
      params.circleScale,
    );
    return {
      x: (this.pointer.x - centerX) / radius,
      y: (this.pointer.y - centerY) / radius,
    };
  }

  /** クリックした場所から文字を飛び散らせる */
  private burstAtPointer(): void {
    const params = this.callbacks.getParams();
    const position = this.getPointerPosition(params);
    if (!position || !params.burstEnabled) return;
    this.pointerField.burst(position.x, position.y, params.burstStrength);
  }

  /** カーソルやクリックによる文字の動きを、今の時刻まで進める */
  private updatePointerField(params: SketchParameters): void {
    this.pointerField.update(
      this.glyphs,
      {
        position: params.pointerEnabled
          ? this.getPointerPosition(params)
          : null,
        radius: params.pointerRadius,
        strength: params.pointerStrength,
      },
      this.now(),
    );
  }

  /** キャンバスを画面の大きさに合わせる */
  private resize(): void {
    const { windowWidth, windowHeight, width, height } = this.instance;
    if (windowWidth === width && windowHeight === height) return;
    this.instance.resizeCanvas(windowWidth, windowHeight);
    this.layer.resizeCanvas(windowWidth, windowHeight);
    this.layerKey = "";
  }

  /** パラメータが変わっていれば、配置を作り直し始める */
  private updateLayout(params: SketchParameters): void {
    const key = buildKey(params, LAYOUT_KEYS);
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    this.layerKey = "";
    this.glyphs = [];
    this.rows = [];
    this.packer = null;
    this.pointerField.reset();
    const characters = getLawCharacters(params.textScope);

    if (params.layoutMode === "lines") {
      const repeated = Array.from(
        { length: getRepeatCount(params) },
        () => characters,
      ).flat();
      const layout = layoutLines(
        repeated,
        params.lineHeight,
        params.writingDirection,
      );
      this.glyphs = layout.glyphs;
      this.rows = layout.rows;
      console.log(
        `[law-type-packing] 改行: ${this.glyphs.length}文字 / ${this.rows.length}行`,
      );
      return;
    }

    this.packingMs = 0;
    const { family, weight } = FONTS[params.fontKey];
    let rasterizer = this.rasterizers.get(family);
    if (!rasterizer) {
      rasterizer = createGlyphRasterizer(weight, family);
      this.rasterizers.set(family, rasterizer);
    }
    this.packer = packGlyphs(
      params.kanjiOnly
        ? filterKanji(characters)
        : filterPunctuation(characters),
      params,
      rasterizer,
      createSeededRandom(params.randomSeedValue),
    );
  }

  /** 文字を詰める計算を、指定した時間だけ進める */
  private advancePacking(budgetMs: number): void {
    if (!this.packer) return;
    const startedAt = performance.now();
    const deadline = startedAt + budgetMs;
    do {
      const result = this.packer.next();
      if (result.done) {
        this.packer = null;
        this.packingMs += performance.now() - startedAt;
        console.log(
          `[law-type-packing] パッキング: ${this.glyphs.length}文字 (計算 ${Math.round(this.packingMs)}ms)`,
        );
        return;
      }
      this.glyphs.push(result.value);
    } while (performance.now() < deadline);
    this.packingMs += performance.now() - startedAt;
  }

  /** 配置の計算を最後まで終わらせる */
  private finishLayout(params: SketchParameters): void {
    this.updateLayout(params);
    this.advancePacking(Number.POSITIVE_INFINITY);
  }

  /** 今の時刻で見えている文字数を返す */
  private getVisibleCount(
    params: SketchParameters,
    elapsedMs: number,
  ): number {
    if (!params.revealEnabled) return this.glyphs.length;
    const revealMs =
      this.periodMs === null
        ? params.revealMs
        : Math.min(params.revealMs, this.periodMs * PERIODIC_REVEAL_RATIO);
    if (elapsedMs >= revealMs) return this.glyphs.length;
    return getRevealCount(this.glyphs.length, elapsedMs, revealMs);
  }

  /** 周期が終わっていれば、次のループへ進める */
  private advancePeriod(): void {
    if (this.periodMs === null) return;
    // 小数の誤差で、切り替わりが1フレーム遅れるのを防ぐ
    const elapsed = this.now() - this.cycleStartMs + 0.001;
    if (elapsed < this.periodMs) return;
    const loops = Math.floor(elapsed / this.periodMs);
    this.cycleStartMs += loops * this.periodMs;
    this.frozenElapsedMs = null;
    this.currentLoop += loops;
    this.callbacks.onPeriodEnd();
    this.callbacks.onLoopChange(this.currentLoop);
  }

  /** ざらつきを、画面と同じ細かさで重ねる */
  private applyGrain(
    context: CanvasRenderingContext2D,
    params: SketchParameters,
    width: number,
    height: number,
  ): void {
    if (!params.grainEnabled) return;
    const canvas = this.getCanvasSize();
    const scale =
      Math.min(width, height) / Math.min(canvas.width, canvas.height);
    drawGrain(context, width, height, params.grainIntensity, scale);
  }

  /** 1フレームを描く */
  private draw(): void {
    const p = this.instance;
    if (!p || !this.layer) return;
    this.advancePeriod();
    const params = this.callbacks.getParams();
    p.background(params.backgroundColorHex);
    if (!isFontReady(params.fontKey)) {
      void loadFont(params.fontKey);
      // 書体がそろうまでの時間を、表示の時間に含めない
      if (this.frozenElapsedMs === null && this.periodMs === null) {
        this.cycleStartMs = this.now();
      }
      return;
    }

    const elapsedMs = this.getElapsedMs();
    const isRevealing =
      params.revealEnabled && elapsedMs < params.revealMs;
    if (this.recorder.isRecording || isRevealing) {
      this.finishLayout(params);
    } else {
      this.updateLayout(params);
      this.advancePacking(PACKING_BUDGET_MS);
    }

    const visibleCount = this.getVisibleCount(params, elapsedMs);
    const layerKey = `${this.layoutKey}|${buildKey(params, STYLE_KEYS)}`;
    if (layerKey !== this.layerKey || visibleCount < this.drawnCount) {
      this.layer.clear(0, 0, 0, 0);
      this.layerKey = layerKey;
      this.drawnCount = 0;
    }
    if (visibleCount > this.drawnCount) {
      drawGlyphs(
        this.layer.drawingContext as CanvasRenderingContext2D,
        this.glyphs,
        this.drawnCount,
        visibleCount,
        params,
        p.width,
        p.height,
      );
      this.drawnCount = visibleCount;
    }
    p.image(this.layer, 0, 0);
    this.updatePointerField(params);
    drawDisplacedGlyphs(
      p.drawingContext as CanvasRenderingContext2D,
      this.glyphs,
      visibleCount,
      params,
      p.width,
      p.height,
      this.pointerField,
    );
    this.applyGrain(
      p.drawingContext as CanvasRenderingContext2D,
      params,
      p.width,
      p.height,
    );

    if (this.recorder.isRecording) {
      this.captureFrame();
    } else if (this.callbacks.isDebug()) {
      this.drawDebug(params, visibleCount);
    }
  }

  /** 描いたフレームを録画し、決めた長さに達したら知らせる */
  private captureFrame(): void {
    if (this.recorder.hasFailed) {
      this.callbacks.onRecordingComplete();
      return;
    }
    if (this.recorder.capturedFrames >= this.targetFrames) return;
    this.recorder.captureFrame();
    const recordedMs = getRecordingTimeMs(this.recorder.capturedFrames);
    const second = Math.floor(recordedMs / 1000);
    if (second !== this.lastReportedSecond) {
      this.lastReportedSecond = second;
      this.callbacks.onRecordingTime(recordedMs);
    }
    if (this.recorder.capturedFrames >= this.targetFrames) {
      this.callbacks.onRecordingComplete();
    }
  }

  /** 円、行の弦、文字の枠、文字数を重ねる */
  private drawDebug(params: SketchParameters, visibleCount: number): void {
    const p = this.instance;
    const { centerX, centerY, radius } = getCircle(
      p.width,
      p.height,
      params.circleScale,
    );
    const isVertical = params.writingDirection === "vertical";
    p.push();
    p.noFill();
    for (const [color, weight] of [
      ["#000000", 3],
      ["#FFFFFF", 1],
    ] as const) {
      p.stroke(color);
      p.strokeWeight(weight);
      p.circle(centerX, centerY, radius * 2);
      for (const { center, chord } of this.rows) {
        const half = (chord / 2) * radius;
        const offset = center * radius;
        if (isVertical) {
          p.line(
            centerX - offset,
            centerY - half,
            centerX - offset,
            centerY + half,
          );
        } else {
          p.line(
            centerX - half,
            centerY + offset,
            centerX + half,
            centerY + offset,
          );
        }
      }
      if (params.layoutMode === "packing") {
        for (const glyph of this.glyphs) {
          if (glyph.size < 0.08) break;
          p.push();
          p.translate(
            centerX + glyph.x * radius,
            centerY + glyph.y * radius,
          );
          p.rotate(glyph.rotation);
          p.rectMode(p.CENTER);
          p.square(0, 0, glyph.size * radius);
          p.pop();
        }
      }
    }
    p.stroke("#000000");
    p.strokeWeight(3);
    p.fill("#FFFFFF");
    p.textSize(13);
    p.textAlign(p.RIGHT, p.TOP);
    const largest = this.glyphs[0]?.size ?? 0;
    const smallest = this.glyphs[this.glyphs.length - 1]?.size ?? 0;
    p.text(
      [
        `${Math.round(p.frameRate())} fps`,
        `文字 ${visibleCount} / ${this.glyphs.length}`,
        this.rows.length ? `行 ${this.rows.length}` : "",
        `文字サイズ ${(smallest * radius).toFixed(1)}–${(largest * radius).toFixed(1)} px`,
        `経過 ${(this.getElapsedMs() / 1000).toFixed(1)} 秒`,
        `シード ${params.randomSeedValue}`,
      ]
        .filter(Boolean)
        .join("\n"),
      p.width - 20,
      20,
    );
    p.pop();
  }
}
