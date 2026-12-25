import type {
  LawCharacter,
  PlacedGlyph,
  WritingDirection,
} from "../types/sketch";

const LINE_START_PROHIBITED =
  /[、。，．・」』）)ぁぃぅぇぉっゃゅょゎ々ー]/;
const LINE_END_PROHIBITED = /[「『（(]/;
const HALF_WIDTH_AT_END = /[、。，．」』）]/;
/** 禁則のために改行位置をずらせる最大の文字数 */
const MAX_BREAK_SHIFT = 3;

export interface CircleRow {
  /** 行の中心の位置。円の中心が0 */
  center: number;
  /** その行に収まる弦の長さ */
  chord: number;
}

interface LineLayout {
  glyphs: PlacedGlyph[];
  rows: CircleRow[];
  fontSize: number;
}

/** 半径1の円を行数で等分し、文字が円からはみ出さない弦の長さを求める */
function buildCircleRows(
  rowCount: number,
  lineHeight: number,
): { rows: CircleRow[]; fontSize: number } {
  const pitch = 2 / rowCount;
  const fontSize = pitch / lineHeight;
  const rows: CircleRow[] = [];
  for (let index = 0; index < rowCount; index++) {
    const center = -1 + pitch * (index + 0.5);
    const outerEdge = Math.abs(center) + fontSize / 2;
    const chord = 2 * Math.sqrt(Math.max(0, 1 - outerEdge * outerEdge));
    if (chord >= fontSize) rows.push({ center, chord });
  }
  return { rows, fontSize };
}

/** すべての文字がちょうど収まる、最も大きい文字の組み方を探す */
function fitRows(characterCount: number, lineHeight: number) {
  const capacityOf = (rowCount: number) => {
    const { rows, fontSize } = buildCircleRows(rowCount, lineHeight);
    return rows.reduce((sum, row) => sum + row.chord / fontSize, 0);
  };
  let tooFew = 0;
  let enough = 2;
  while (capacityOf(enough) < characterCount) {
    tooFew = enough;
    enough *= 2;
  }
  while (enough - tooFew > 1) {
    const middle = Math.floor((tooFew + enough) / 2);
    if (capacityOf(middle) < characterCount) tooFew = middle;
    else enough = middle;
  }
  return buildCircleRows(enough, lineHeight);
}

/** その位置で改行しても禁則に触れないか */
function canBreakAt(
  characters: readonly LawCharacter[],
  position: number,
): boolean {
  return (
    !LINE_START_PROHIBITED.test(characters[position].character) &&
    !LINE_END_PROHIBITED.test(characters[position - 1].character)
  );
}

/** 弦の長さに比例して文字を配り、各行の終わりの位置を返す */
function breakLines(
  characters: readonly LawCharacter[],
  rows: readonly CircleRow[],
): number[] {
  const totalChord = rows.reduce((sum, row) => sum + row.chord, 0);
  const lineEnds: number[] = [];
  let accumulatedChord = 0;
  let previousEnd = 0;

  rows.forEach((row, rowIndex) => {
    accumulatedChord += row.chord;
    if (rowIndex === rows.length - 1) {
      lineEnds.push(characters.length);
      return;
    }
    const exactEnd = (characters.length * accumulatedChord) / totalChord;
    const roundedEnd = Math.round(exactEnd);
    let bestEnd = roundedEnd;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (
      let candidate = roundedEnd - MAX_BREAK_SHIFT;
      candidate <= roundedEnd + MAX_BREAK_SHIFT;
      candidate++
    ) {
      if (candidate <= previousEnd || candidate >= characters.length) {
        continue;
      }
      const distance = Math.abs(candidate - exactEnd);
      if (distance < bestDistance && canBreakAt(characters, candidate)) {
        bestEnd = candidate;
        bestDistance = distance;
      }
    }
    bestEnd = Math.min(characters.length, Math.max(previousEnd, bestEnd));
    lineEnds.push(bestEnd);
    previousEnd = bestEnd;
  });
  return lineEnds;
}

/** 条文を円の輪郭に沿って改行し、両端をそろえて並べる */
export function layoutLines(
  characters: readonly LawCharacter[],
  lineHeight: number,
  direction: WritingDirection,
): LineLayout {
  const { rows, fontSize } = fitRows(characters.length, lineHeight);
  const lineEnds = breakLines(characters, rows);
  const glyphs: PlacedGlyph[] = [];
  let lineStart = 0;

  rows.forEach((row, rowIndex) => {
    const lineEnd = lineEnds[rowIndex];
    const count = lineEnd - lineStart;
    if (count <= 0) return;
    // 行末の約物は右半分が空白なので、その分だけ外へ出して端をそろえる
    const endsWithPunctuation = HALF_WIDTH_AT_END.test(
      characters[lineEnd - 1].character,
    );
    const first = -row.chord / 2 + fontSize / 2;
    const last = -first + (endsWithPunctuation ? fontSize / 2 : 0);
    const advance = count > 1 ? (last - first) / (count - 1) : 0;

    for (let index = 0; index < count; index++) {
      const along = count > 1 ? first + advance * index : 0;
      glyphs.push({
        ...characters[lineStart + index],
        x: direction === "horizontal" ? along : -row.center,
        y: direction === "horizontal" ? row.center : along,
        size: fontSize,
        rotation: 0,
      });
    }
    lineStart = lineEnd;
  });
  return { glyphs, rows, fontSize };
}
