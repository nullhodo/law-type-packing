import { describe, expect, it } from "vitest";
import type { PlacedGlyph } from "../types/sketch";
import { createSeededRandom } from "../utils/random";
import { getCircle } from "./glyphRenderer";
import { LAW_SECTIONS, filterKanji, getLawCharacters } from "./lawText";
import { layoutLines } from "./lineLayout";
import {
  type GlyphRasterizer,
  findCounters,
  packGlyphs,
} from "./packingLayout";

const SCOPES = ["all", ...LAW_SECTIONS.map(({ id }) => id)];

/** 文字の並びを、比べやすい文字列に戻す */
const joinCharacters = (glyphs: { character: string }[]) =>
  glyphs.map(({ character }) => character).join("");

describe("条文", () => {
  it("見出し・主体・規範の役割が付く", () => {
    const characters = getLawCharacters("chapter2");
    const textOf = (role: string) =>
      joinCharacters(characters.filter((item) => item.role === role));
    expect(joinCharacters(characters)).toMatch(/^第二章戦争の放棄第九条/);
    expect(textOf("heading")).toContain("第九条");
    expect(textOf("subject")).toContain("日本国民");
    expect(textOf("norm")).toContain("放棄する");
  });
});

describe("改行", () => {
  it.each(SCOPES)("%s: 全文字が順番どおり円に収まる", (scope) => {
    const characters = getLawCharacters(scope);
    for (const direction of ["horizontal", "vertical"] as const) {
      const { glyphs } = layoutLines(characters, 1.08, direction);
      expect(joinCharacters(glyphs)).toBe(joinCharacters(characters));
      for (const { x, y, size, character } of glyphs) {
        const isPunctuation = /[、。]/.test(character);
        // 句読点は枠の右半分や下半分が空白なので、中心だけを見る
        const half = isPunctuation ? 0 : size / 2;
        expect(
          Math.hypot(Math.abs(x) + half, Math.abs(y) + half),
        ).toBeLessThanOrEqual(1.0001);
      }
    }
  });

  it.each(SCOPES)(
    "%s: 行頭に句読点が来ず、字間が詰まりすぎない",
    (scope) => {
      const { glyphs, fontSize } = layoutLines(
        getLawCharacters(scope),
        1.08,
        "horizontal",
      );
      for (let index = 1; index < glyphs.length; index++) {
        if (glyphs[index].y !== glyphs[index - 1].y) {
          expect(glyphs[index].character).not.toMatch(/[、。]/);
        } else {
          expect(glyphs[index].x - glyphs[index - 1].x).toBeGreaterThan(
            fontSize * 0.75,
          );
        }
      }
    },
  );
});

describe("パッキング", () => {
  /** 文字を正方形とみなす、テスト用の写し方 */
  const rasterizeSquare: GlyphRasterizer = (_, size, __, gap) => {
    const buildSquare = (half: number) => {
      const cells: number[] = [];
      for (let row = -half; row <= half; row++) {
        for (let column = -half; column <= half; column++) {
          cells.push(column, row);
        }
      }
      return Int16Array.from(cells);
    };
    const half = Math.floor(size / 2);
    return {
      solid: buildSquare(half),
      padded: buildSquare(half + Math.ceil(gap)),
      counters: new Int16Array(0),
    };
  };
  const pack = (seed: number): PlacedGlyph[] => [
    ...packGlyphs(
      filterKanji(getLawCharacters("chapter2")),
      {
        largestGlyph: 0.3,
        smallestGlyph: 0.04,
        glyphGap: 0.004,
        rotationRange: 0,
        avoidCounters: true,
      },
      rasterizeSquare,
      createSeededRandom(seed),
      300,
    ),
  ];

  it("重ならず、円からはみ出さず、条文の順に並ぶ", () => {
    const glyphs = pack(1);
    expect(glyphs.length).toBeGreaterThan(30);
    expect(joinCharacters(glyphs)).toMatch(/^第二章戦争放棄第九条/);
    glyphs.forEach((glyph, index) => {
      const half = glyph.size / 2;
      expect(
        Math.hypot(Math.abs(glyph.x) + half, Math.abs(glyph.y) + half),
      ).toBeLessThan(1.02);
      for (const other of glyphs.slice(0, index)) {
        const distance = Math.max(
          Math.abs(glyph.x - other.x),
          Math.abs(glyph.y - other.y),
        );
        expect(distance).toBeGreaterThan(
          (glyph.size + other.size) / 2 - 0.01,
        );
      }
    });
  });

  it("閉じた部分だけをカウンターとみなす", () => {
    /** #を塗ったマスとして、相対位置の配列にする */
    const parse = (rows: string[]) =>
      Int16Array.from(
        rows.flatMap((text, row) =>
          [...text].flatMap((mark, column) =>
            mark === "#" ? [column - 3, row - 3] : [],
          ),
        ),
      );
    const closed = ["......", ".####.", ".#..#.", ".#..#.", ".####."];
    const open = ["......", ".####.", ".#..#.", ".#....", ".####."];
    expect([...findCounters(parse(closed), 6)]).toEqual([
      -1, -1, 0, -1, -1, 0, 0, 0,
    ]);
    expect(findCounters(parse(open), 6)).toHaveLength(0);
  });

  it("カウンターを空ける設定で、枠の中に文字が入らない", () => {
    /** 文字を「口」の形の枠とみなす写し方 */
    const rasterizeFrame: GlyphRasterizer = (_, size, __, gap) => {
      const half = Math.floor(size / 2);
      const { solid, padded } = rasterizeSquare("口", size, 0, gap);
      const thickness = Math.max(1, Math.floor(size * 0.1));
      const isInside = (cells: Int16Array, index: number) =>
        Math.max(
          Math.abs(cells[index - (index % 2)]),
          Math.abs(cells[index - (index % 2) + 1]),
        ) <=
        half - thickness;
      const frame = solid.filter((_, index) => !isInside(solid, index));
      return {
        solid: frame,
        padded: padded.filter((_, index) => !isInside(padded, index)),
        counters: findCounters(frame, 2 * half + 4),
      };
    };
    const countNested = (avoidCounters: boolean) => {
      const glyphs = [
        ...packGlyphs(
          [{ character: "口", role: "body" }],
          {
            largestGlyph: 0.4,
            smallestGlyph: 0.04,
            glyphGap: 0.004,
            rotationRange: 0,
            avoidCounters,
          },
          rasterizeFrame,
          createSeededRandom(3),
          300,
        ),
      ];
      return glyphs.filter((inner, index) =>
        glyphs
          .slice(0, index)
          .some(
            (outer) =>
              Math.max(
                Math.abs(inner.x - outer.x),
                Math.abs(inner.y - outer.y),
              ) <
              outer.size / 2,
          ),
      ).length;
    };
    expect(countNested(true)).toBe(0);
    expect(countNested(false)).toBeGreaterThan(0);
  });

  it("同じシードなら同じ配置になる", () => {
    expect(pack(7)).toEqual(pack(7));
    expect(pack(7)).not.toEqual(pack(8));
  });
});

describe("画面への配置", () => {
  it.each([
    [1920, 1080],
    [390, 844],
    [1000, 1000],
  ])("%i x %i に円が収まる", (width, height) => {
    const { centerX, centerY, radius } = getCircle(width, height, 0.98);
    expect(radius).toBeLessThanOrEqual(Math.min(centerX, centerY));
  });
});
