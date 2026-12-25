import { BASELINE_OFFSET, FONTS } from "../constants/parameters";
import type {
  PlacedGlyph,
  SketchParameters,
  TextRole,
} from "../types/sketch";
import { createSeededRandom } from "../utils/random";
import type { PointerField, Region } from "./pointerField";

const GRAIN_TILE_SIZE = 256;
let grainTile: HTMLCanvasElement | null = null;

/** 画面の大きさから、円の中心と半径を求める */
export function getCircle(
  width: number,
  height: number,
  circleScale: number,
) {
  return {
    centerX: width / 2,
    centerY: height / 2,
    radius: (Math.min(width, height) * circleScale) / 2,
  };
}

/** 役割ごとの色を返す */
function getRoleColors(
  params: SketchParameters,
): Record<TextRole, string> {
  return {
    body: params.bodyColorHex,
    heading: params.headingColorHex,
    subject: params.subjectColorHex,
    norm: params.normColorHex,
  };
}

/** 縦書きで、句読点と小書きの仮名を文字枠の右上に寄せる量を返す */
function getVerticalOffset(character: string): [number, number] {
  if (/[、。，．]/.test(character)) return [0.62, -0.62];
  if (/[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]/.test(character)) {
    return [0.1, -0.1];
  }
  return [0, 0];
}

/** 縦書きで横に倒す約物の角度を返す */
function getVerticalRotation(character: string): number {
  return /[「」『』（）〔〕ー―]/.test(character) ? Math.PI / 2 : 0;
}

/** 指定した範囲の文字を描く。背景は塗らない。fieldを渡すと、ずれた文字の周りだけを描く */
export function drawGlyphs(
  context: CanvasRenderingContext2D,
  glyphs: readonly PlacedGlyph[],
  startIndex: number,
  endIndex: number,
  params: SketchParameters,
  width: number,
  height: number,
  field?: PointerField,
): void {
  const { centerX, centerY, radius } = getCircle(
    width,
    height,
    params.circleScale,
  );
  const { family, weight } = FONTS[params.fontKey];
  const colors = getRoleColors(params);
  const isVertical =
    params.layoutMode === "lines" &&
    params.writingDirection === "vertical";
  let currentSize = -1;

  context.save();
  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  for (let index = startIndex; index < endIndex; index++) {
    const glyph = glyphs[index];
    const shiftedX = glyph.x + (field?.offsetX[index] ?? 0);
    const shiftedY = glyph.y + (field?.offsetY[index] ?? 0);
    if (
      field?.region &&
      !isNearRegion(shiftedX, shiftedY, glyph.size, field.region)
    ) {
      continue;
    }
    const size = glyph.size * radius;
    if (size !== currentSize) {
      context.font = `${weight} ${size}px "${family}", serif`;
      currentSize = size;
    }
    context.fillStyle = colors[glyph.role];
    const x = centerX + shiftedX * radius;
    const y = centerY + shiftedY * radius;
    const rotation =
      glyph.rotation +
      (field?.angle[index] ?? 0) +
      (isVertical ? getVerticalRotation(glyph.character) : 0);
    const [offsetX, offsetY] = isVertical
      ? getVerticalOffset(glyph.character)
      : [0, 0];
    if (rotation !== 0) {
      context.save();
      context.translate(x, y);
      context.rotate(rotation);
      context.fillText(
        glyph.character,
        offsetX * size,
        (offsetY + BASELINE_OFFSET) * size,
      );
      context.restore();
    } else {
      context.fillText(
        glyph.character,
        x + offsetX * size,
        y + (offsetY + BASELINE_OFFSET) * size,
      );
    }
  }
  context.restore();
}

/** 文字が範囲にかかるかを調べる */
function isNearRegion(
  x: number,
  y: number,
  size: number,
  { left, top, right, bottom }: Region,
): boolean {
  return (
    x + size > left &&
    x - size < right &&
    y + size > top &&
    y - size < bottom
  );
}

/** 描いてある絵のうち、ずれた文字の周りだけを塗り直す */
export function drawDisplacedGlyphs(
  context: CanvasRenderingContext2D,
  glyphs: readonly PlacedGlyph[],
  visibleCount: number,
  params: SketchParameters,
  width: number,
  height: number,
  field: PointerField,
): void {
  if (!field.region) return;
  const { centerX, centerY, radius } = getCircle(
    width,
    height,
    params.circleScale,
  );
  const { left, top, right, bottom } = field.region;
  const x = Math.floor(centerX + left * radius);
  const y = Math.floor(centerY + top * radius);
  context.save();
  context.beginPath();
  context.rect(
    x,
    y,
    Math.ceil(centerX + right * radius) - x,
    Math.ceil(centerY + bottom * radius) - y,
  );
  context.clip();
  context.fillStyle = params.backgroundColorHex;
  context.fillRect(0, 0, width, height);
  drawGlyphs(
    context,
    glyphs,
    0,
    visibleCount,
    params,
    width,
    height,
    field,
  );
  context.restore();
}

/** ざらつきの元になる、毎回同じ模様のタイルを作る */
function getGrainTile(): HTMLCanvasElement {
  if (grainTile) return grainTile;
  grainTile = document.createElement("canvas");
  grainTile.width = GRAIN_TILE_SIZE;
  grainTile.height = GRAIN_TILE_SIZE;
  const context = grainTile.getContext("2d");
  if (!context) return grainTile;
  const image = context.createImageData(GRAIN_TILE_SIZE, GRAIN_TILE_SIZE);
  const random = createSeededRandom(1947);
  for (let index = 0; index < image.data.length; index += 4) {
    const level = random() < 0.5 ? 0 : 255;
    image.data[index] = level;
    image.data[index + 1] = level;
    image.data[index + 2] = level;
    image.data[index + 3] = random() * 110;
  }
  context.putImageData(image, 0, 0);
  return grainTile;
}

/** 動かないざらつきを重ねる */
export function drawGrain(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  intensity: number,
  scale: number,
): void {
  const pattern = context.createPattern(getGrainTile(), "repeat");
  if (!pattern) return;
  context.save();
  context.globalAlpha = intensity;
  context.fillStyle = pattern;
  context.scale(scale, scale);
  context.fillRect(0, 0, width / scale, height / scale);
  context.restore();
}

/** 文字を文字のまま持つSVGを作る */
export function buildSvg(
  glyphs: readonly PlacedGlyph[],
  params: SketchParameters,
  width: number,
  height: number,
): string {
  const { centerX, centerY, radius } = getCircle(
    width,
    height,
    params.circleScale,
  );
  const { family, weight } = FONTS[params.fontKey];
  const colors = getRoleColors(params);
  const isVertical =
    params.layoutMode === "lines" &&
    params.writingDirection === "vertical";
  const round = (value: number) => Number(value.toFixed(2));

  const elements = glyphs.map((glyph) => {
    const size = glyph.size * radius;
    const [offsetX, offsetY] = isVertical
      ? getVerticalOffset(glyph.character)
      : [0, 0];
    const x = centerX + glyph.x * radius;
    const y = centerY + glyph.y * radius;
    const rotation =
      glyph.rotation +
      (isVertical ? getVerticalRotation(glyph.character) : 0);
    const rotate = rotation
      ? ` transform="rotate(${round((rotation * 180) / Math.PI)} ${round(x)} ${round(y)})"`
      : "";
    return `<text x="${round(x + offsetX * size)}" y="${round(y + (offsetY + BASELINE_OFFSET) * size)}" font-size="${round(size)}" fill="${colors[glyph.role]}"${rotate}>${glyph.character}</text>`;
  });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="100%" height="100%" fill="${params.backgroundColorHex}"/>`,
    `<g font-family="'${family}', serif" font-weight="${weight}" text-anchor="middle">`,
    ...elements,
    "</g></svg>",
  ].join("\n");
}
