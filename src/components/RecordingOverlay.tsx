import { AnimatePresence, motion } from "framer-motion";
import { useAtomValue } from "jotai";
import { SquareIcon } from "lucide-react";
import type React from "react";
import { recordingStateAtom } from "../state/sketchStore";

interface Props {
  onStopRecord: () => void;
}

const formatTimer = (secs: number) => {
  const mins = String(Math.floor(secs / 60)).padStart(2, "0");
  const s = String(secs % 60).padStart(2, "0");
  return `${mins}:${s}`;
};

export const RecordingOverlay: React.FC<Props> = ({ onStopRecord }) => {
  const state = useAtomValue(recordingStateAtom);
  const elapsedSeconds = Math.floor(state.elapsedMs / 1000);

  const progressPercent = Math.min(
    100,
    Math.round(
      (state.elapsedMs / Math.max(1, state.totalLoops * state.periodMs)) *
        100,
    ),
  );
  const estimatedSec = Math.round(
    (state.totalLoops * state.periodMs) / 1000,
  );

  return (
    <AnimatePresence>
      {state.isRecording && (
        <motion.div
          initial={{ opacity: 0, y: -10, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          className="fixed top-4 right-4 z-50 pointer-events-auto bg-gray-950/75 text-white rounded-lg p-3 shadow-2xl border border-red-500/40 backdrop-blur-xl min-w-[240px] max-w-sm"
        >
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600" />
              </span>
              <span className="text-xs font-bold tracking-wider text-red-400">
                {state.isLoopMode ? "ループ録画中" : "録画中"}
              </span>
            </div>
            <button
              type="button"
              onClick={onStopRecord}
              title="録画を停止して保存します (S)"
              className="bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold px-2.5 py-1 rounded transition flex items-center gap-1 cursor-pointer shadow-sm active:scale-95"
            >
              <SquareIcon className="w-3 h-3 fill-white" />
              停止
            </button>
          </div>

          {state.isLoopMode ? (
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-gray-300 font-medium text-[11px]">
                <span>進捗:</span>
                <span className="font-bold text-white">
                  {state.currentLoop} / {state.totalLoops} ループ (
                  {progressPercent}%)
                </span>
              </div>
              <div className="w-full bg-gray-800 rounded-full h-1.5 overflow-hidden border border-gray-700">
                <div
                  className="bg-gradient-to-r from-red-500 to-rose-400 h-full rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-gray-400">
                <span>経過: {formatTimer(elapsedSeconds)}</span>
                <span>全体: {formatTimer(estimatedSec)}</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs text-gray-300">
              <span className="text-[11px]">経過時間:</span>
              <span className="font-mono font-bold text-white text-sm">
                {formatTimer(elapsedSeconds)}
              </span>
            </div>
          )}

          <div className="mt-1.5 pt-1.5 border-t border-gray-800/80 text-[9.5px] text-gray-400 flex items-center justify-between">
            <span>60fps MP4 (H.264)</span>
            <span>停止: [S] キー</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
