import { AnimatePresence, motion } from "framer-motion";
import { useAtom } from "jotai";
import { CheckIcon, SlidersHorizontalIcon, XIcon } from "lucide-react";
import type React from "react";
import { PANEL_ORDER, getControlGroup } from "../../constants/controls";
import {
  isRandomTargetsDrawerOpenAtom,
  randomTargetsAtom,
} from "../../state/sketchStore";
import type { RandomTargetKey, RandomTargets } from "../../types/sketch";

/** 操作パネルと同じ並びにした、ランダム対象の一覧 */
const TARGET_GROUPS: {
  title: string;
  items: { key: RandomTargetKey; label: string }[];
}[] = PANEL_ORDER.map((id) => {
  if (id === "color") {
    return {
      title: "配色",
      items: [{ key: "paletteColors", label: "パレットと色の割り当て" }],
    };
  }
  const { title, controls } = getControlGroup(id);
  return { title, items: controls };
});

const TARGET_ITEMS = TARGET_GROUPS.flatMap((group) => group.items);

export const RandomTargetsDrawer: React.FC = () => {
  const [isOpen, setIsOpen] = useAtom(isRandomTargetsDrawerOpenAtom);
  const [targets, setTargets] = useAtom(randomTargetsAtom);

  const setAll = (enable: boolean) =>
    setTargets(
      Object.fromEntries(
        TARGET_ITEMS.map(({ key }) => [key, enable]),
      ) as RandomTargets,
    );

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ x: -20, opacity: 0, scale: 0.96 }}
          animate={{ x: 0, opacity: 1, scale: 1 }}
          exit={{ x: -20, opacity: 0, scale: 0.96 }}
          transition={{ type: "spring", damping: 25, stiffness: 220 }}
          className="w-72 h-full bg-white/65 backdrop-blur-xl border border-white/50 rounded-md shadow-2xl flex flex-col text-gray-900 overflow-hidden pointer-events-auto"
        >
          <div className="p-3.5 border-b border-gray-200/50 flex items-center justify-between bg-white/40 backdrop-blur-md">
            <div className="flex items-center gap-2 font-bold text-xs">
              <SlidersHorizontalIcon className="w-4 h-4 text-gray-700" />
              ランダム対象
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              title="ランダム対象を閉じる"
              className="text-gray-500 hover:text-gray-900 p-1 rounded hover:bg-gray-200/50 transition cursor-pointer"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 p-3.5 space-y-3 overflow-y-auto custom-scrollbar text-xs">
            <div className="flex justify-between items-center pb-2 border-b border-gray-200/50">
              <span className="text-gray-600 text-[11px] font-semibold">
                一括操作
              </span>
              <div className="flex gap-2">
                {[
                  { label: "全選択", enable: true },
                  { label: "全解除", enable: false },
                ].map(({ label, enable }) => (
                  <button
                    type="button"
                    key={label}
                    onClick={() => setAll(enable)}
                    className="px-2 py-0.5 bg-white/70 border border-gray-300/80 hover:bg-white/95 text-gray-800 rounded text-[11px] font-medium transition cursor-pointer shadow-xs"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {TARGET_GROUPS.map(({ title, items }) => (
              <div key={title} className="space-y-1.5">
                <div className="text-[11px] font-bold text-gray-900">
                  {title}
                </div>
                {items.map(({ key, label }) => {
                  const isChecked = targets[key];
                  return (
                    <label
                      key={key}
                      className={`flex items-center gap-2.5 p-2 rounded border transition cursor-pointer select-none ${
                        isChecked
                          ? "bg-white/90 border-gray-400 text-gray-900 ring-1 ring-gray-400/20"
                          : "bg-white/60 border-gray-200/70 text-gray-600 hover:bg-white/80"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() =>
                          setTargets((prev) => ({
                            ...prev,
                            [key]: !prev[key],
                          }))
                        }
                        className="sr-only"
                      />
                      <div
                        className={`w-3.5 h-3.5 rounded border flex items-center justify-center flex-shrink-0 ${
                          isChecked
                            ? "bg-gray-900 border-gray-900 text-white"
                            : "border-gray-300 bg-white"
                        }`}
                      >
                        {isChecked && (
                          <CheckIcon className="w-2.5 h-2.5" />
                        )}
                      </div>
                      <span className="font-semibold text-[11px]">
                        {label}
                      </span>
                    </label>
                  );
                })}
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
