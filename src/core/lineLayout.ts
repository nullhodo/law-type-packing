import type {
  LawCharacter,
  PlacedGlyph,
  WritingDirection,
} from "../types/sketch";

const LINE_START_PROHIBITED =
  /[、。，．・」』）)ぁぃぅぇぉっゃゅょゎ々ー]/;
const LINE_END_PROHIBITED = /[「『（(]/;
const HALF_WIDTH_AT_END = /[、。，．」』）]/;
/** 弦の長さに比例した改行位置から、前後にずらして試す文字数 */
const BREAK_WINDOW = 7;
/** 字間が文字サイズのこの割合より狭い行は、重なって見えるので避ける */
const COMFORTABLE_ADVANCE = 0.95;
const TIGHTNESS_PENALTY = 30;
/** 最も少ない行数から、増やして試す行数 */
const EXTRA_ROWS = 3;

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

/** すべての文字が収まる、最も少ない行数を探す */
function findRowCount(characterCount: number, lineHeight: number): number {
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
  return enough;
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

/** 約物の空白を除いた、行の両端の文字の中心を求める */
function getLineEdges(
  row: CircleRow,
  fontSize: number,
  lastCharacter: string,
): { first: number; last: number } {
  const first = -row.chord / 2 + fontSize / 2;
  // 行末の約物は右半分が空白なので、その分だけ外へ出して端をそろえる
  const overhang = HALF_WIDTH_AT_END.test(lastCharacter)
    ? fontSize / 2
    : 0;
  return { first, last: -first + overhang };
}

/** 1行の字間が、文字サイズどおりの間隔からどれだけ離れているかを測る */
function getLineCost(
  row: CircleRow,
  fontSize: number,
  count: number,
  lastCharacter: string,
): number {
  const { first, last } = getLineEdges(row, fontSize, lastCharacter);
  const advance =
    count > 1
      ? (last - first) / (count - 1) / fontSize
      : row.chord / fontSize;
  const tightness = Math.max(0, COMFORTABLE_ADVANCE - advance);
  return (advance - 1) ** 2 + TIGHTNESS_PENALTY * tightness ** 2;
}

/** 禁則を守りながら、全行の字間が最もそろう改行位置を動的計画法で探す */
function breakLines(
  characters: readonly LawCharacter[],
  rows: readonly CircleRow[],
  fontSize: number,
): { lineEnds: number[]; cost: number } {
  const totalChord = rows.reduce((sum, row) => sum + row.chord, 0);
  const total = characters.length;
  // 各行の終わりの候補ごとに、そこまでの最小の費用と、前の行の終わりを持つ
  const steps: Map<number, { cost: number; previousEnd: number }>[] = [];
  let reachable = new Map([[0, { cost: 0, previousEnd: 0 }]]);
  let accumulatedChord = 0;

  rows.forEach((row, rowIndex) => {
    accumulatedChord += row.chord;
    const isLast = rowIndex === rows.length - 1;
    const center = isLast
      ? total
      : Math.round((total * accumulatedChord) / totalChord);
    const shift = isLast ? 0 : BREAK_WINDOW;
    const next = new Map<number, { cost: number; previousEnd: number }>();
    for (let end = center - shift; end <= center + shift; end++) {
      if (end < 1 || end > total) continue;
      if (!isLast && (end === total || !canBreakAt(characters, end))) {
        continue;
      }
      for (const [previousEnd, { cost }] of reachable) {
        if (previousEnd >= end) continue;
        const nextCost =
          cost +
          getLineCost(
            row,
            fontSize,
            end - previousEnd,
            characters[end - 1].character,
          );
        if (nextCost < (next.get(end)?.cost ?? Number.POSITIVE_INFINITY)) {
          next.set(end, { cost: nextCost, previousEnd });
        }
      }
    }
    steps.push(next);
    reachable = next;
  });

  const cost = reachable.get(total)?.cost ?? Number.POSITIVE_INFINITY;
  const lineEnds: number[] = [];
  let end = total;
  for (let rowIndex = rows.length - 1; rowIndex >= 0; rowIndex--) {
    lineEnds.unshift(end);
    end = steps[rowIndex].get(end)?.previousEnd ?? 0;
  }
  return { lineEnds, cost };
}

/** 行数を少しずつ変えて、字間が最も自然な組み方を選ぶ */
function fitLines(
  characters: readonly LawCharacter[],
  lineHeight: number,
) {
  const minimumRowCount = findRowCount(characters.length, lineHeight);
  const candidates = Array.from({ length: EXTRA_ROWS + 1 }, (_, extra) => {
    const { rows, fontSize } = buildCircleRows(
      minimumRowCount + extra,
      lineHeight,
    );
    const { lineEnds, cost } = breakLines(characters, rows, fontSize);
    return { rows, fontSize, lineEnds, averageCost: cost / rows.length };
  });
  return candidates.reduce((best, candidate) =>
    candidate.averageCost < best.averageCost ? candidate : best,
  );
}

/** 条文を円の輪郭に沿って改行し、両端をそろえて並べる */
export function layoutLines(
  characters: readonly LawCharacter[],
  lineHeight: number,
  direction: WritingDirection,
): LineLayout {
  const { rows, fontSize, lineEnds } = fitLines(characters, lineHeight);
  const glyphs: PlacedGlyph[] = [];
  let lineStart = 0;

  rows.forEach((row, rowIndex) => {
    const lineEnd = lineEnds[rowIndex];
    const count = lineEnd - lineStart;
    if (count <= 0) return;
    const { first, last } = getLineEdges(
      row,
      fontSize,
      characters[lineEnd - 1].character,
    );
    const span = last - first;
    // 上端と下端の短い行は、字が重ならないよう円から少しはみ出させる
    const advance =
      count > 1
        ? Math.max(span / (count - 1), fontSize * COMFORTABLE_ADVANCE)
        : 0;
    const start = first - (advance * (count - 1) - span) / 2;

    for (let index = 0; index < count; index++) {
      const along = count > 1 ? start + advance * index : 0;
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
