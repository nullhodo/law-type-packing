import type { LawCharacter, PlacedGlyph } from "../types/sketch";
import type { RandomSource } from "../utils/random";

/** 重なりを調べる格子の、円の直径あたりのマス数 */
const PACKING_GRID_SIZE = 1400;
/** 大きさを1段下げるときの倍率 */
const SIZE_STEP_RATIO = 0.86;
/** 1段の大きさが占めてよい、円の面積に対する割合 */
const STAGE_AREA_QUOTA = 0.1;
const POSITION_ATTEMPTS = 500;
/** 文字の中心の周りに必要な空き (文字サイズに対する比) */
const CENTER_CLEARANCE = 0.24;
/** 続けて置けなければ、次の大きさへ移る */
const MAX_CONSECUTIVE_FAILURES = 24;
/** いちばん小さい文字で、すき間を探し直す最大の回数 */
const MAX_FILL_PASSES = 6;

/** 文字の形が覆うマス。中心からの相対位置をx, yの順に並べる */
export interface GlyphFootprint {
  /** 文字そのもの */
  solid: Int16Array;
  /** すき間の分だけ太らせた形 */
  padded: Int16Array;
  /** 「口」の中のように、線で閉じた部分 (カウンター) */
  counters: Int16Array;
}

/** 文字を指定の大きさと角度で格子に写す */
export type GlyphRasterizer = (
  character: string,
  sizeInCells: number,
  rotation: number,
  gapInCells: number,
) => GlyphFootprint;

interface PackingOptions {
  /** 円の直径に対する比 */
  largestGlyph: number;
  smallestGlyph: number;
  glyphGap: number;
  /** 傾ける最大の角度 (度) */
  rotationRange: number;
  /** カウンターにほかの文字を入れない */
  avoidCounters: boolean;
}

/** 円の外側を埋まった状態にした格子を作る */
function createOccupancy(gridSize: number): Uint8Array {
  const occupancy = new Uint8Array(gridSize * gridSize);
  const radius = gridSize / 2;
  for (let row = 0; row < gridSize; row++) {
    for (let column = 0; column < gridSize; column++) {
      const offsetX = column + 0.5 - radius;
      const offsetY = row + 0.5 - radius;
      if (offsetX * offsetX + offsetY * offsetY > radius * radius) {
        occupancy[row * gridSize + column] = 1;
      }
    }
  }
  return occupancy;
}

/** 各マスから、埋まっているマスまでのおおよその距離を求める */
function updateClearance(
  occupancy: Uint8Array,
  gridSize: number,
  clearance: Float32Array,
): void {
  const diagonal = Math.SQRT2;
  const last = gridSize - 1;
  for (let row = 0; row < gridSize; row++) {
    for (let column = 0; column < gridSize; column++) {
      const cell = row * gridSize + column;
      if (
        occupancy[cell] === 1 ||
        row === 0 ||
        column === 0 ||
        row === last ||
        column === last
      ) {
        clearance[cell] = 0;
        continue;
      }
      clearance[cell] = Math.min(
        clearance[cell - 1] + 1,
        clearance[cell - gridSize] + 1,
        clearance[cell - gridSize - 1] + diagonal,
        clearance[cell - gridSize + 1] + diagonal,
      );
    }
  }
  for (let row = last - 1; row > 0; row--) {
    for (let column = last - 1; column > 0; column--) {
      const cell = row * gridSize + column;
      if (clearance[cell] === 0) continue;
      clearance[cell] = Math.min(
        clearance[cell],
        clearance[cell + 1] + 1,
        clearance[cell + gridSize] + 1,
        clearance[cell + gridSize + 1] + diagonal,
        clearance[cell + gridSize - 1] + diagonal,
      );
    }
  }
}

/** 周りに余裕のあるマスの番号を配列に集め、個数を返す */
function collectCandidates(
  clearance: Float32Array,
  minimumClearance: number,
  candidates: Int32Array,
): number {
  let count = 0;
  for (let cell = 0; cell < clearance.length; cell++) {
    if (clearance[cell] >= minimumClearance) candidates[count++] = cell;
  }
  return count;
}

/** 指定の位置に置いたとき、ほかの文字や円の外と重なるか */
function collides(
  occupancy: Uint8Array,
  gridSize: number,
  padded: Int16Array,
  centerColumn: number,
  centerRow: number,
): boolean {
  // 離れた点から先に調べ、重なりを早く見つける
  const stride = 58;
  for (let start = 0; start < stride; start += 2) {
    for (let index = start; index < padded.length; index += stride) {
      const column = centerColumn + padded[index];
      const row = centerRow + padded[index + 1];
      if (
        column < 0 ||
        row < 0 ||
        column >= gridSize ||
        row >= gridSize ||
        occupancy[row * gridSize + column] === 1
      ) {
        return true;
      }
    }
  }
  return false;
}

/** 指定の位置に置いた形のマスを、埋まった状態にする */
function occupy(
  occupancy: Uint8Array,
  gridSize: number,
  cells: Int16Array,
  centerColumn: number,
  centerRow: number,
): void {
  for (let index = 0; index < cells.length; index += 2) {
    const row = centerRow + cells[index + 1];
    occupancy[row * gridSize + centerColumn + cells[index]] = 1;
  }
}

/** 塗られたマスで閉じ込められ、外側とつながらないマスを集める */
export function findCounters(
  solid: Int16Array,
  sideLength: number,
): Int16Array {
  const half = sideLength / 2;
  const visited = new Uint8Array(sideLength * sideLength);
  for (let index = 0; index < solid.length; index += 2) {
    visited[(solid[index + 1] + half) * sideLength + solid[index] + half] =
      1;
  }
  // 外周から上下左右にたどれるマスは、外側とつながっている
  const stack: number[] = [];
  const visit = (cell: number) => {
    if (visited[cell] === 1) return;
    visited[cell] = 1;
    stack.push(cell);
  };
  const last = sideLength - 1;
  for (let offset = 0; offset < sideLength; offset++) {
    visit(offset);
    visit(last * sideLength + offset);
    visit(offset * sideLength);
    visit(offset * sideLength + last);
  }
  for (let cell = stack.pop(); cell !== undefined; cell = stack.pop()) {
    const column = cell % sideLength;
    if (column > 0) visit(cell - 1);
    if (column < last) visit(cell + 1);
    if (cell >= sideLength) visit(cell - sideLength);
    if (cell < last * sideLength) visit(cell + sideLength);
  }
  const counters: number[] = [];
  for (let cell = 0; cell < visited.length; cell++) {
    if (visited[cell] === 0) {
      counters.push(
        (cell % sideLength) - half,
        Math.floor(cell / sideLength) - half,
      );
    }
  }
  return Int16Array.from(counters);
}

/**
 * 大きい文字から順に、条文の並びのまま円の中へ詰める。
 * 1文字置くごとに中断できるので、計算を複数のフレームに分けられる
 */
export function* packGlyphs(
  characters: readonly LawCharacter[],
  options: PackingOptions,
  rasterize: GlyphRasterizer,
  random: RandomSource,
  gridSize = PACKING_GRID_SIZE,
): Generator<PlacedGlyph, void, void> {
  if (characters.length === 0) return;
  const occupancy = createOccupancy(gridSize);
  const clearance = new Float32Array(gridSize * gridSize);
  const candidates = new Int32Array(gridSize * gridSize);
  const radius = gridSize / 2;
  const circleArea = Math.PI * radius * radius;
  const gapInCells = options.glyphGap * gridSize;
  const smallest = Math.min(options.smallestGlyph, options.largestGlyph);
  const stageCount =
    1 +
    Math.ceil(
      Math.log(smallest / options.largestGlyph) /
        Math.log(SIZE_STEP_RATIO),
    );
  let nextCharacter = 0;

  const passCount = stageCount - 1 + MAX_FILL_PASSES;
  for (let stage = 0; stage < passCount; stage++) {
    const isLastStage = stage >= stageCount - 1;
    const sizeRatio = isLastStage
      ? smallest
      : options.largestGlyph * SIZE_STEP_RATIO ** stage;
    const size = sizeRatio * gridSize;
    const quota = isLastStage
      ? Number.POSITIVE_INFINITY
      : Math.ceil((circleArea * STAGE_AREA_QUOTA) / (size * size));
    updateClearance(occupancy, gridSize, clearance);
    const candidateCount = collectCandidates(
      clearance,
      size * CENTER_CLEARANCE + gapInCells,
      candidates,
    );
    let placedInStage = 0;
    let failures = 0;

    while (
      candidateCount > 0 &&
      placedInStage < quota &&
      failures < MAX_CONSECUTIVE_FAILURES
    ) {
      const source = characters[nextCharacter % characters.length];
      const rotation =
        ((random() * 2 - 1) * options.rotationRange * Math.PI) / 180;
      const { solid, padded, counters } = rasterize(
        source.character,
        size,
        rotation,
        gapInCells,
      );
      let isPlaced = false;

      for (let attempt = 0; attempt < POSITION_ATTEMPTS; attempt++) {
        const cell = candidates[Math.floor(random() * candidateCount)];
        const column = cell % gridSize;
        const row = Math.floor(cell / gridSize);
        if (
          collides(occupancy, gridSize, padded, column, row) ||
          (options.avoidCounters &&
            collides(occupancy, gridSize, counters, column, row))
        ) {
          continue;
        }

        occupy(occupancy, gridSize, solid, column, row);
        if (options.avoidCounters) {
          occupy(occupancy, gridSize, counters, column, row);
        }
        yield {
          ...source,
          x: (column + 0.5) / radius - 1,
          y: (row + 0.5) / radius - 1,
          size: size / radius,
          rotation,
        };
        isPlaced = true;
        break;
      }

      if (isPlaced) {
        nextCharacter++;
        placedInStage++;
        failures = 0;
      } else {
        failures++;
      }
    }
    if (isLastStage && placedInStage === 0) return;
  }
}
