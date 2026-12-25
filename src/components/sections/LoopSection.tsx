import { useAtom, useAtomValue } from "jotai";
import { RepeatIcon, VideoIcon } from "lucide-react";
import type React from "react";
import type { SketchController } from "../../hooks/useSketchController";
import {
  isPeriodicRandomActiveAtom,
  randomPeriodMsAtom,
  recordingStateAtom,
  targetLoopsCountAtom,
} from "../../state/sketchStore";
import { RangeSlider } from "../ui/RangeSlider";
import { Section, buttonSecondary } from "../ui/Section";

interface Props {
  controller: SketchController;
}

const LOOP_COUNT_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20];

export const LoopSection: React.FC<Props> = ({ controller }) => {
  const isPeriodic = useAtomValue(isPeriodicRandomActiveAtom);
  const periodMs = useAtomValue(randomPeriodMsAtom);
  const [targetLoops, setTargetLoops] = useAtom(targetLoopsCountAtom);
  const recording = useAtomValue(recordingStateAtom);

  return (
    <Section
      icon={<RepeatIcon className="w-4 h-4 text-gray-700" />}
      title="自動ランダム"
    >
      <label
        className="flex items-center justify-between text-[11px] text-gray-700 font-medium cursor-pointer"
        title="指定した周期ごとにパラメータを自動でランダムに切り替えます"
      >
        周期ごとに変える
        <input
          type="checkbox"
          checked={isPeriodic}
          disabled={recording.isRecording}
          onChange={(e) =>
            controller.togglePeriodicRandom(e.target.checked)
          }
          className="w-4 h-4 accent-red-600 cursor-pointer"
        />
      </label>

      <RangeSlider
        label="周期"
        value={periodMs}
        display={`${periodMs} ms`}
        min={500}
        max={12000}
        step={100}
        disabled={recording.isRecording}
        tooltip="1回の変化から次の変化までの時間"
        onChange={controller.setPeriodMs}
      />

      <div className="flex items-center justify-between text-xs pt-1">
        <span className="text-gray-700 font-semibold">
          録画するループ数
        </span>
        <select
          value={targetLoops}
          disabled={recording.isRecording}
          onChange={(e) => setTargetLoops(Number(e.target.value))}
          className="bg-white/70 border border-gray-300/80 rounded px-2 py-0.5 text-xs text-gray-900 cursor-pointer"
        >
          {LOOP_COUNT_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n} ループ
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        disabled={recording.isRecording}
        onClick={() => void controller.startLoopRecording()}
        title="指定したループ数ちょうどで録画を止め、動画とJSONを保存します"
        className={`${buttonSecondary} w-full py-2`}
      >
        <VideoIcon className="w-4 h-4" />
        {((periodMs * targetLoops) / 1000).toFixed(1)} 秒を録画
      </button>
    </Section>
  );
};
