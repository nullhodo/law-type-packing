import { TEXT_SCOPES, getRepeatCount } from "../core/lawText";
import type { ControlKey, SketchParameters } from "../types/sketch";
import { FONTS } from "./parameters";

interface ControlBase {
  key: ControlKey;
  label: string;
  tooltip: string;
  /** 今の設定で効かない項目を隠す */
  isVisible?: (params: SketchParameters) => boolean;
}

export interface SliderControl extends ControlBase {
  kind: "slider";
  min: number;
  max: number;
  step: number;
  /** ランダム実行で使う範囲。省略時はスライダーと同じ */
  randomRange?: [number, number];
  format: (value: number, params: SketchParameters) => string;
}

export interface ChoiceControl extends ControlBase {
  kind: "choice" | "select";
  /** groupが同じ選択肢を、1つの見出しにまとめる */
  options: { value: string; label: string; group?: string }[];
}

export interface ToggleControl extends ControlBase {
  kind: "toggle";
}

export type Control = SliderControl | ChoiceControl | ToggleControl;

export interface ControlGroup {
  id: "text" | "layout" | "texture" | "motion";
  title: string;
  controls: Control[];
}

const isLines = (params: SketchParameters) =>
  params.layoutMode === "lines";
const isPacking = (params: SketchParameters) =>
  params.layoutMode === "packing";

/** 操作パネルとランダム対象の両方が、この並び順と分類を使う */
const CONTROL_GROUPS: ControlGroup[] = [
  {
    id: "text",
    title: "条文",
    controls: [
      {
        kind: "select",
        key: "textScope",
        label: "範囲",
        tooltip: "どの法令の、どの条文を使うか",
        options: TEXT_SCOPES.map(({ id, label, lawTitle }) => ({
          value: id,
          label,
          group: lawTitle,
        })),
      },
      {
        kind: "select",
        key: "fontKey",
        label: "書体",
        tooltip: "文字の書体",
        options: Object.entries(FONTS).map(([value, { label }]) => ({
          value,
          label,
        })),
      },
    ],
  },
  {
    id: "layout",
    title: "組み方",
    controls: [
      {
        kind: "choice",
        key: "layoutMode",
        label: "配置",
        tooltip: "改行で円を作るか、大小の文字を詰めて円を作るか",
        options: [
          { value: "lines", label: "改行" },
          { value: "packing", label: "パッキング" },
        ],
      },
      {
        kind: "choice",
        key: "writingDirection",
        label: "文字の向き",
        tooltip: "横書きと縦書きを切り替える",
        options: [
          { value: "horizontal", label: "横書き" },
          { value: "vertical", label: "縦書き" },
        ],
        isVisible: isLines,
      },
      {
        kind: "slider",
        key: "repeatCount",
        label: "繰り返し",
        tooltip: "条文を何回続けて流すか。増やすほど文字が小さくなる",
        min: 1,
        max: 20,
        step: 1,
        randomRange: [1, 4],
        format: (_, params) => `${getRepeatCount(params)} 回`,
        isVisible: isLines,
      },
      {
        kind: "slider",
        key: "lineHeight",
        label: "行の間隔",
        tooltip: "文字の大きさに対する、行と行の間隔",
        min: 1,
        max: 1.8,
        step: 0.02,
        randomRange: [1, 1.4],
        format: (value) => value.toFixed(2),
        isVisible: isLines,
      },
      {
        kind: "slider",
        key: "largestGlyph",
        label: "最大の文字",
        tooltip: "円の直径に対する、いちばん大きい文字の大きさ",
        min: 0.05,
        max: 0.5,
        step: 0.01,
        randomRange: [0.12, 0.42],
        format: (value) => `${Math.round(value * 100)}%`,
        isVisible: isPacking,
      },
      {
        kind: "slider",
        key: "smallestGlyph",
        label: "最小の文字",
        tooltip: "円の直径に対する、いちばん小さい文字の大きさ",
        min: 0.012,
        max: 0.05,
        step: 0.002,
        randomRange: [0.014, 0.026],
        format: (value) => `${(value * 100).toFixed(1)}%`,
        isVisible: isPacking,
      },
      {
        kind: "slider",
        key: "glyphGap",
        label: "文字のすき間",
        tooltip: "円の直径に対する、文字どうしの間隔",
        min: 0.001,
        max: 0.01,
        step: 0.001,
        randomRange: [0.002, 0.004],
        format: (value) => `${(value * 100).toFixed(1)}%`,
        isVisible: isPacking,
      },
      {
        kind: "slider",
        key: "rotationRange",
        label: "回転",
        tooltip: "文字を左右に傾ける最大の角度",
        min: 0,
        max: 180,
        step: 5,
        format: (value) => `±${value}°`,
        isVisible: isPacking,
      },
      {
        kind: "toggle",
        key: "kanjiOnly",
        label: "漢字だけを使う",
        tooltip: "ひらがなを除いて詰める",
        isVisible: isPacking,
      },
      {
        kind: "toggle",
        key: "avoidCounters",
        label: "囲まれた部分を空ける",
        tooltip:
          "「口」の中のように、線で閉じた部分 (カウンター) に文字を入れない",
        isVisible: isPacking,
      },
      {
        kind: "slider",
        key: "circleScale",
        label: "円の大きさ",
        tooltip: "画面の短辺に対する、円の直径",
        min: 0.4,
        max: 0.98,
        step: 0.01,
        randomRange: [0.6, 0.94],
        format: (value) => `${Math.round(value * 100)}%`,
      },
    ],
  },
  {
    id: "texture",
    title: "質感",
    controls: [
      {
        kind: "toggle",
        key: "grainEnabled",
        label: "ざらつき",
        tooltip: "印刷のような細かい粒を重ねる",
      },
      {
        kind: "slider",
        key: "grainIntensity",
        label: "ざらつきの強さ",
        tooltip: "重ねる粒の濃さ",
        min: 0.05,
        max: 0.6,
        step: 0.05,
        format: (value) => value.toFixed(2),
        isVisible: (params) => params.grainEnabled,
      },
    ],
  },
  {
    id: "motion",
    title: "動き",
    controls: [
      {
        kind: "toggle",
        key: "revealEnabled",
        label: "一文字ずつ表示",
        tooltip: "条文を先頭から順に打ち込むように表示する",
      },
      {
        kind: "slider",
        key: "revealMs",
        label: "表示にかける時間",
        tooltip: "最初の文字から最後の文字が出るまでの時間",
        min: 500,
        max: 20000,
        step: 500,
        format: (value) => `${(value / 1000).toFixed(1)} 秒`,
        isVisible: (params) => params.revealEnabled,
      },
      {
        kind: "toggle",
        key: "pointerEnabled",
        label: "マウスで押しのける",
        tooltip: "カーソルの近くの文字が離れ、カーソルが去ると元に戻る",
      },
      {
        kind: "slider",
        key: "pointerRadius",
        label: "届く範囲",
        tooltip: "円の半径に対する、カーソルから文字に届く距離",
        min: 0.1,
        max: 1,
        step: 0.05,
        format: (value) => `${Math.round(value * 100)}%`,
        isVisible: (params) => params.pointerEnabled,
      },
      {
        kind: "slider",
        key: "pointerStrength",
        label: "押す強さ",
        tooltip: "文字がカーソルから離れる距離",
        min: 0.1,
        max: 1,
        step: 0.05,
        format: (value) => `${Math.round(value * 100)}%`,
        isVisible: (params) => params.pointerEnabled,
      },
      {
        kind: "toggle",
        key: "burstEnabled",
        label: "クリックで飛び散る",
        tooltip:
          "クリックした場所から文字が飛び散り、しばらくして元に戻る",
      },
      {
        kind: "slider",
        key: "burstStrength",
        label: "飛び散る強さ",
        tooltip: "クリックしたとき、文字が飛ぶ勢い",
        min: 0.1,
        max: 1,
        step: 0.05,
        format: (value) => `${Math.round(value * 100)}%`,
        isVisible: (params) => params.burstEnabled,
      },
    ],
  },
];

export const ALL_CONTROLS = CONTROL_GROUPS.flatMap(
  (group) => group.controls,
);

type PanelSectionId = ControlGroup["id"] | "color";

/** 操作パネルでの、分類の並び順 */
export const PANEL_ORDER: PanelSectionId[] = [
  "layout",
  "text",
  "color",
  "texture",
  "motion",
];

/** 分類のIDから、項目の一覧を取り出す */
export function getControlGroup(id: ControlGroup["id"]): ControlGroup {
  const group = CONTROL_GROUPS.find((item) => item.id === id);
  if (!group) throw new Error(`分類がありません: ${id}`);
  return group;
}
