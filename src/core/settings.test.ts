import { describe, expect, it } from "vitest";
import { COLOUR_PALETTES } from "../constants/palettes";
import {
  DEFAULT_PARAMETERS,
  DEFAULT_RANDOM_TARGETS,
} from "../constants/parameters";
import type { SketchParameters } from "../types/sketch";
import { createSeededRandom } from "../utils/random";
import {
  buildConfigFile,
  buildFilenameBase,
  parseConfigFile,
  resolveExportSize,
} from "./config";
import {
  applyPalette,
  generateGradientPalette,
  getContrast,
  shuffleAccentColors,
} from "./palette";
import { randomizeParameters } from "./randomizer";
import {
  getLoopFrameCount,
  getRecordingTimeMs,
  getRevealCount,
} from "./timeline";

/** 文字に使う色を集める */
const textColorsOf = (params: SketchParameters) => [
  params.bodyColorHex,
  params.headingColorHex,
  params.subjectColorHex,
  params.normColorHex,
];

describe("書き出しサイズ", () => {
  it.each([
    [1920, 1080],
    [390, 844],
    [1000, 1000],
    [3440, 1440],
  ])("%i x %i の比率を保ち、短辺が1980px以上", (width, height) => {
    const size = resolveExportSize("auto", width, height);
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(1980);
    expect(size.width / size.height).toBeCloseTo(width / height, 2);
  });

  it("ファイル名の形式", () => {
    expect(
      buildFilenameBase(2880, 3840, new Date(2025, 11, 30, 10, 24, 9)),
    ).toBe("law-type-packing_2025_1230_102409_2880x3840");
  });
});

describe("配色", () => {
  const palettes = [
    ...COLOUR_PALETTES,
    generateGradientPalette("#e5391f", 28),
  ];
  it.each(palettes.map(({ title }, index) => [title, index] as const))(
    "%s: 背景色を文字に使わない",
    (_, index) => {
      for (let seed = 0; seed < 20; seed++) {
        const random = createSeededRandom(seed);
        const params = applyPalette(
          DEFAULT_PARAMETERS,
          palettes,
          index,
          null,
          seed === 0 ? null : random,
        );
        const shuffled = shuffleAccentColors(params, palettes, random);
        for (const color of [
          ...textColorsOf(params),
          ...textColorsOf(shuffled),
        ]) {
          expect(color).not.toBe(params.backgroundColorHex);
          expect(
            color === params.bodyColorHex ||
              getContrast(color, params.backgroundColorHex) >= 2,
          ).toBe(true);
        }
      }
    },
  );

  it("初期パレットの割り当てが初期値と合う", () => {
    expect(applyPalette(DEFAULT_PARAMETERS, palettes, 0)).toMatchObject({
      backgroundColorHex: DEFAULT_PARAMETERS.backgroundColorHex,
      bodyColorHex: DEFAULT_PARAMETERS.bodyColorHex,
    });
    expect(
      getContrast(
        DEFAULT_PARAMETERS.bodyColorHex,
        DEFAULT_PARAMETERS.backgroundColorHex,
      ),
    ).toBeGreaterThan(12);
  });
});

describe("JSON", () => {
  it("保存して読み込むと、同じパラメータに戻る", () => {
    for (let seed = 0; seed < 50; seed++) {
      const params = randomizeParameters(
        DEFAULT_PARAMETERS,
        DEFAULT_RANDOM_TARGETS,
        COLOUR_PALETTES,
        createSeededRandom(seed),
      );
      const file = buildConfigFile(
        params,
        COLOUR_PALETTES,
        { width: 10, height: 10 },
        1234,
      );
      const result = parseConfigFile(JSON.stringify(file));
      expect(result).toMatchObject({
        ok: true,
        parameters: params,
        elapsedMs: 1234,
      });
    }
  });

  it("足りない値と不正な値は初期値で補う", () => {
    const result = parseConfigFile(
      '{"parameters":{"layoutMode":"unknown","lineHeight":99}}',
    );
    expect(result).toMatchObject({
      ok: true,
      parameters: { ...DEFAULT_PARAMETERS, lineHeight: 1.8 },
    });
    expect(parseConfigFile("{").ok).toBe(false);
    expect(parseConfigFile("null").ok).toBe(false);
  });
});

describe("録画", () => {
  it("周期とループ数からフレーム数を求める", () => {
    expect(getLoopFrameCount(4000, 3)).toBe(720);
    expect(getLoopFrameCount(2500, 1)).toBe(150);
    expect(getRecordingTimeMs(getLoopFrameCount(4000, 3))).toBeCloseTo(
      12000,
    );
  });

  it("表示の始まりと終わり", () => {
    expect(getRevealCount(100, 0, 1000)).toBe(0);
    expect(getRevealCount(100, 500, 1000)).toBe(50);
    expect(getRevealCount(100, 5000, 1000)).toBe(100);
  });
});
