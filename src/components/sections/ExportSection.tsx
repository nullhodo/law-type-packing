import { useAtom, useAtomValue } from "jotai";
import {
  FileCodeIcon,
  FileDownIcon,
  ImageDownIcon,
  PenToolIcon,
  SquareIcon,
  VideoIcon,
} from "lucide-react";
import type React from "react";
import {
  HIRES_PRESETS,
  type HiResPreset,
} from "../../constants/parameters";
import type { SketchController } from "../../hooks/useSketchController";
import {
  hiResPresetAtom,
  recordingStateAtom,
} from "../../state/sketchStore";
import { Section, buttonPrimary, buttonSecondary } from "../ui/Section";

interface Props {
  controller: SketchController;
}

export const ExportSection: React.FC<Props> = ({ controller }) => {
  const [preset, setPreset] = useAtom(hiResPresetAtom);
  const recording = useAtomValue(recordingStateAtom);

  return (
    <Section
      icon={<FileCodeIcon className="w-4 h-4 text-gray-700" />}
      title="書き出し"
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-gray-600 font-medium">
          <span>画像の大きさ</span>
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value as HiResPreset)}
            className="bg-white/70 border border-gray-300/80 rounded px-1.5 py-0.5 text-[11px] text-gray-900 cursor-pointer max-w-[170px]"
          >
            {HIRES_PRESETS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => void controller.exportHighRes()}
          title="今の絵を高解像度のJPGにし、同じ名前のJSONと一緒に保存します (P)"
          className={`${buttonPrimary} w-full py-2`}
        >
          <ImageDownIcon className="w-4 h-4" /> 画像を保存
        </button>
        <button
          type="button"
          onClick={() => void controller.exportSvg()}
          title="拡大しても荒れないSVGを保存します。文字の表示には同じ書体が必要です"
          className={`${buttonSecondary} w-full py-2`}
        >
          <PenToolIcon className="w-4 h-4" /> SVGを保存
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-200/60">
        <button
          type="button"
          disabled={recording.isRecording}
          onClick={() => void controller.startRecording()}
          title="60fpsのMP4で録画します (R)"
          className={`${buttonSecondary} py-2`}
        >
          <VideoIcon className="w-4 h-4" /> 録画を開始
        </button>
        <button
          type="button"
          disabled={!recording.isRecording}
          onClick={() => void controller.stopRecording()}
          title="録画を止めて動画とJSONを保存します (S)"
          className={`${buttonSecondary} py-2`}
        >
          <SquareIcon className="w-4 h-4" /> 録画を停止
        </button>
      </div>

      <div className="pt-2 border-t border-gray-200/60 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-gray-700 font-semibold text-xs">
            設定ファイル
          </span>
          <button
            type="button"
            onClick={controller.exportJson}
            title="今の設定をJSONに保存します"
            className={`${buttonSecondary} px-2.5 py-1`}
          >
            <FileDownIcon className="w-3.5 h-3.5" /> JSONを保存
          </button>
        </div>
        <input
          type="file"
          accept=".json,application/json"
          title="保存したJSONを読み込んで同じ状態を再現します"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void controller.importJson(file);
            e.target.value = "";
          }}
          className="w-full text-xs text-gray-600 file:mr-2 file:py-1 file:px-3 file:rounded file:border file:border-gray-300/80 file:text-xs file:font-semibold file:bg-white/80 file:text-gray-800 hover:file:bg-white cursor-pointer"
        />
      </div>
    </Section>
  );
};
