import { BASELINE_OFFSET } from "../constants/parameters";
import {
  type GlyphFootprint,
  type GlyphRasterizer,
  findCounters,
} from "./packingLayout";

const ALPHA_THRESHOLD = 60;

/** キャンバスの文字を格子に写す関数を作る。同じ形は使い回す */
export function createGlyphRasterizer(
  weight: number,
  family: string,
): GlyphRasterizer {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("2Dキャンバスを使えません");
  const cache = new Map<string, GlyphFootprint>();

  /** 今の描画内容から、塗られたマスを集める */
  const readCells = (sideLength: number): Int16Array => {
    const { data } = context.getImageData(0, 0, sideLength, sideLength);
    const half = sideLength / 2;
    const cells: number[] = [];
    for (let index = 0; index < sideLength * sideLength; index++) {
      if (data[index * 4 + 3] > ALPHA_THRESHOLD) {
        cells.push(
          (index % sideLength) - half,
          Math.floor(index / sideLength) - half,
        );
      }
    }
    return Int16Array.from(cells);
  };

  return (character, sizeInCells, rotation, gapInCells) => {
    const cacheKey = `${character}|${sizeInCells}`;
    const cached = rotation === 0 ? cache.get(cacheKey) : undefined;
    if (cached) return cached;

    const sideLength =
      2 * Math.ceil((sizeInCells * 1.5) / 2 + gapInCells + 1);
    if (canvas.width < sideLength) {
      canvas.width = sideLength;
      canvas.height = sideLength;
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, sideLength, sideLength);
    context.translate(sideLength / 2, sideLength / 2);
    context.rotate(rotation);
    context.font = `${weight} ${sizeInCells}px "${family}"`;
    context.textAlign = "center";
    context.lineJoin = "round";
    context.lineWidth = gapInCells * 2;
    const baseline = sizeInCells * BASELINE_OFFSET;
    context.fillText(character, 0, baseline);
    const solid = readCells(sideLength);
    context.strokeText(character, 0, baseline);
    const footprint = {
      solid,
      padded: readCells(sideLength),
      counters: findCounters(solid, sideLength),
    };
    if (rotation === 0) cache.set(cacheKey, footprint);
    return footprint;
  };
}
