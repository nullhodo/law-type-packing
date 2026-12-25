import { useAtomValue } from "jotai";
import {
  CheckIcon,
  ChevronDownIcon,
  PaletteIcon,
  ShuffleIcon,
  WandSparklesIcon,
} from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { getPaletteBandGradient } from "../../core/palette";
import type { SketchController } from "../../hooks/useSketchController";
import { palettesAtom, sketchParamsAtom } from "../../state/sketchStore";
import type { ColorParamKey } from "../../types/sketch";
import { Section, buttonSecondary } from "../ui/Section";

interface Props {
  controller: SketchController;
}

const ROLE_PICKERS: { key: ColorParamKey; label: string; tip: string }[] =
  [
    { key: "backgroundColorHex", label: "背景", tip: "背景の色" },
    { key: "bodyColorHex", label: "本文", tip: "条文の地の文の色" },
    {
      key: "headingColorHex",
      label: "条番号",
      tip: "章の題名と条・項の番号の色",
    },
    {
      key: "subjectColorHex",
      label: "主体",
      tip: "国民、国会、内閣、裁判所などの色",
    },
    {
      key: "normColorHex",
      label: "規範",
      tip: "「してはならない」「保障する」などの色",
    },
  ];

export const ColorPaletteSection: React.FC<Props> = ({ controller }) => {
  const params = useAtomValue(sketchParamsAtom);
  const palettes = useAtomValue(palettesAtom);
  const [isOpen, setIsOpen] = useState(false);
  const [seedColor, setSeedColor] = useState("#e5391f");
  const [hueSpread, setHueSpread] = useState(28);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const current = palettes[params.paletteIndex] ?? palettes[0];

  useEffect(() => {
    if (!isOpen) return;
    const close = (e: PointerEvent) => {
      if (!dropdownRef.current?.contains(e.target as Node))
        setIsOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [isOpen]);

  return (
    <Section
      icon={<PaletteIcon className="w-4 h-4 text-gray-700" />}
      title="配色"
      action={
        <button
          type="button"
          onClick={controller.pickRandomPalette}
          title="パレットと配色の割り当てをランダムに選択します"
          className={`${buttonSecondary} px-2 py-1`}
        >
          <ShuffleIcon className="w-3.5 h-3.5" /> ランダム配色
        </button>
      }
    >
      {/* Palette dropdown */}
      <div className="space-y-1 relative" ref={dropdownRef}>
        <span className="text-gray-600 font-medium block text-[11px]">
          パレット
        </span>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="w-full border border-gray-300/80 hover:border-gray-400 rounded p-2 text-xs cursor-pointer flex items-center justify-between gap-2 shadow-xs transition relative overflow-hidden"
        >
          <div
            className="absolute inset-0 opacity-40"
            style={{ background: getPaletteBandGradient(current) }}
          />
          <span className="relative font-semibold truncate text-gray-900 text-[11px]">
            {current.title}
          </span>
          <ChevronDownIcon
            className={`relative w-3.5 h-3.5 text-gray-600 transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>

        {isOpen && (
          <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white/90 backdrop-blur-xl border border-gray-200/80 rounded-md shadow-2xl max-h-64 overflow-y-auto custom-scrollbar p-1.5 space-y-1.5">
            {palettes.map((palette, index) => {
              const isSelected = index === params.paletteIndex;
              return (
                <button
                  type="button"
                  key={palette.title}
                  onClick={() => {
                    controller.applyPalette(index);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left p-2.5 rounded-md flex flex-col gap-0.5 cursor-pointer text-xs border relative overflow-hidden transition ${
                    isSelected
                      ? "border-gray-900/60 ring-1 ring-gray-900/30"
                      : "border-gray-200/60 hover:border-gray-400"
                  }`}
                >
                  <div
                    className="absolute inset-0 opacity-30"
                    style={{ background: getPaletteBandGradient(palette) }}
                  />
                  <span className="relative font-bold text-[11px] text-gray-900 flex items-center gap-1">
                    {palette.title}
                    {isSelected && (
                      <CheckIcon className="w-3 h-3 text-red-600" />
                    )}
                  </span>
                  <span className="relative text-[10px] text-gray-600">
                    {palette.comment}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Swatches: click to set the background colour */}
      <div className="space-y-1">
        <div className="flex justify-between text-[11px] text-gray-600 font-medium">
          <span>押した色を背景にする</span>
        </div>
        <div className="flex flex-wrap gap-1.5 p-2 rounded bg-white/50 border border-gray-200/70">
          {current.colors.map((color) => {
            const isBackground =
              color.hex.toUpperCase() ===
              params.backgroundColorHex.toUpperCase();
            return (
              <button
                type="button"
                key={color.hex + color.name}
                title={`${color.name} (${color.hex})`}
                onClick={() =>
                  controller.applyPalette(params.paletteIndex, color.hex)
                }
                style={{ backgroundColor: color.hex }}
                className={`relative w-6 h-6 rounded border cursor-pointer transition-transform hover:scale-110 ${
                  isBackground
                    ? "border-2 border-gray-900 ring-2 ring-gray-900/30"
                    : "border-white/60"
                }`}
              >
                {isBackground && (
                  <span className="absolute inset-0 flex items-center justify-center text-[8px] font-bold bg-black/50 text-white rounded">
                    BG
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Single-seed gradient theme */}
      <div className="pt-2 border-t border-gray-200/60 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-gray-700">
            1色からパレットを作る
          </span>
          <button
            type="button"
            onClick={() =>
              controller.generateGradientTheme(seedColor, hueSpread)
            }
            title="選んだ色の色相・彩度・明度を少しずつ変えたパレットを作ります"
            className={`${buttonSecondary} px-2 py-1`}
          >
            <WandSparklesIcon className="w-3.5 h-3.5" /> 作る
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 items-center">
          <label className="flex items-center gap-1.5 text-[11px] text-gray-600">
            <input
              type="color"
              value={seedColor}
              onChange={(e) => setSeedColor(e.target.value)}
              className="w-7 h-7 rounded cursor-pointer bg-transparent"
            />
            ベース色
          </label>
          <div className="col-span-2 space-y-1">
            <div className="flex justify-between text-[10px] text-gray-600">
              <span>色相の広がり</span>
              <span className="font-mono text-gray-900">{hueSpread}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              step={1}
              value={hueSpread}
              onChange={(e) => setHueSpread(Number(e.target.value))}
              className="w-full accent-red-600 bg-gray-200 rounded h-1.5 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Per-part colour pickers */}
      <div className="pt-2 border-t border-gray-200/60 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-gray-600 font-medium">
          <span>役割ごとの色</span>
          <button
            type="button"
            onClick={controller.shuffleColors}
            title="条番号・主体・規範の色を、パレットの中で入れ替えます"
            className={`${buttonSecondary} px-2 py-1`}
          >
            <ShuffleIcon className="w-3.5 h-3.5" /> 入れ替え
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-[10.5px] text-gray-700">
          {ROLE_PICKERS.map(({ key, label, tip }) => (
            <label
              key={key}
              title={tip}
              className="flex items-center gap-1.5 p-1.5 rounded bg-white/50 border border-gray-200/70 cursor-pointer"
            >
              <input
                type="color"
                value={params[key]}
                onChange={(e) =>
                  controller.setParam(key, e.target.value.toUpperCase())
                }
                className="w-6 h-6 rounded cursor-pointer bg-transparent"
              />
              <span className="truncate">{label}</span>
            </label>
          ))}
        </div>
      </div>
    </Section>
  );
};
