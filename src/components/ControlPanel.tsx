import { AnimatePresence, motion } from "framer-motion";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import {
  BugIcon,
  DicesIcon,
  Redo2Icon,
  SettingsIcon,
  SlidersHorizontalIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import type React from "react";
import { useEffect, useRef } from "react";
import { PANEL_ORDER } from "../constants/controls";
import type { SketchController } from "../hooks/useSketchController";
import {
  historyAtom,
  isDebugModeAtom,
  isIdleCollapsedAtom,
  isPanelOpenAtom,
  isRandomTargetsDrawerOpenAtom,
} from "../state/sketchStore";
import { RandomTargetsDrawer } from "./drawers/RandomTargetsDrawer";
import { ColorPaletteSection } from "./sections/ColorPaletteSection";
import { ControlGroupSection } from "./sections/ControlGroupSection";
import { ExportSection } from "./sections/ExportSection";
import { LoopSection } from "./sections/LoopSection";
import { ShortcutsSection } from "./sections/ShortcutsSection";

interface Props {
  controller: SketchController;
}

const iconButton =
  "bg-white/70 hover:bg-white/95 disabled:opacity-40 text-gray-800 border border-gray-300/80 px-2 py-1.5 rounded transition flex items-center justify-center cursor-pointer disabled:cursor-not-allowed text-xs font-medium shadow-xs";

export const ControlPanel: React.FC<Props> = ({ controller }) => {
  const [isOpen, setIsOpen] = useAtom(isPanelOpenAtom);
  const setIdleCollapsed = useSetAtom(isIdleCollapsedAtom);
  const [isDrawerOpen, setIsDrawerOpen] = useAtom(
    isRandomTargetsDrawerOpenAtom,
  );
  const [isDebug] = useAtom(isDebugModeAtom);
  const history = useAtomValue(historyAtom);
  const panelRef = useRef<HTMLDivElement>(null);

  const canUndo = history.undo.length > 0;
  const canRedo = history.redo.length > 0;

  const closePanel = () => {
    setIsOpen(false);
    setIsDrawerOpen(false);
    setIdleCollapsed(false);
  };

  // 外側を押したら、パネルとランダム対象を閉じる
  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (panelRef.current?.contains(e.target as Node)) return;
      setIsOpen(false);
      setIsDrawerOpen(false);
    };
    window.addEventListener("pointerdown", handleOutside);
    return () => window.removeEventListener("pointerdown", handleOutside);
  }, [isOpen, setIsOpen, setIsDrawerOpen]);

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          title="ツール設定 (H)"
          aria-label="ツール設定を開く"
          className="absolute top-4 left-4 z-50 bg-white/70 hover:bg-white/90 text-gray-800 hover:text-gray-950 p-2.5 rounded-md shadow-lg backdrop-blur-md border border-white/50 transition-all flex items-center justify-center cursor-pointer active:scale-95"
        >
          <SettingsIcon className="w-5 h-5" />
        </button>
      )}

      <AnimatePresence>
        {isOpen && (
          <div
            ref={panelRef}
            className="absolute top-4 left-4 bottom-4 flex items-start gap-3 z-40 pointer-events-none"
          >
            <motion.div
              initial={{ x: -400, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -400, opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="w-96 max-w-[calc(100vw-2rem)] h-full bg-white/65 backdrop-blur-xl text-gray-900 rounded-md shadow-2xl border border-white/50 flex flex-col overflow-hidden pointer-events-auto"
            >
              <div className="p-3.5 border-b border-gray-200/50 flex items-center justify-between bg-white/40 backdrop-blur-md flex-shrink-0">
                <div className="flex items-center gap-2">
                  <SettingsIcon className="w-4 h-4 text-gray-800" />
                  {import.meta.env.DEV && (
                    <span className="bg-amber-100/90 text-amber-800 border border-amber-300 font-bold px-1.5 py-0.5 rounded text-[10px] leading-none select-none">
                      DEV
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closePanel}
                  className="text-gray-500 hover:text-gray-900 p-1 rounded hover:bg-gray-200/50 transition cursor-pointer"
                  title="パネルを閉じる"
                >
                  <XIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-white/40 backdrop-blur-md border-b border-gray-200/50 space-y-2 flex-shrink-0">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={controller.randomize}
                    title="選んだ項目をランダムに変えます (Space)"
                    className="flex-1 bg-gray-900/90 hover:bg-gray-900 active:scale-[0.99] text-white py-2 px-3 rounded font-bold transition flex items-center justify-center gap-2 cursor-pointer text-xs shadow-sm"
                  >
                    <DicesIcon className="w-4 h-4" />
                    <span>ランダム実行</span>
                  </button>
                  <div className="flex gap-1 flex-shrink-0">
                    <button
                      type="button"
                      disabled={!canUndo}
                      onClick={controller.undo}
                      title="元に戻す (Z / Ctrl+Z)"
                      className={iconButton}
                    >
                      <Undo2Icon className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!canRedo}
                      onClick={controller.redo}
                      title="やり直す (Y / Ctrl+Y)"
                      className={iconButton}
                    >
                      <Redo2Icon className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={controller.toggleDebug}
                      title="デバッグ表示 (D)"
                      aria-pressed={isDebug}
                      className={`${iconButton} ${isDebug ? "!bg-gray-900 !text-white !border-gray-900" : ""}`}
                    >
                      <BugIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen((prev) => !prev)}
                  className={`w-full py-1.5 rounded border transition flex items-center justify-center gap-1.5 cursor-pointer text-xs ${
                    isDrawerOpen
                      ? "bg-gray-200/80 border-gray-400 text-gray-900 font-semibold shadow-inner"
                      : "bg-white/70 hover:bg-white/95 text-gray-700 border-gray-300/80 shadow-xs font-medium"
                  }`}
                >
                  <SlidersHorizontalIcon className="w-3.5 h-3.5" />
                  <span>ランダム対象</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar text-xs">
                {PANEL_ORDER.map((id) =>
                  id === "color" ? (
                    <ColorPaletteSection
                      key={id}
                      controller={controller}
                    />
                  ) : (
                    <ControlGroupSection
                      key={id}
                      groupId={id}
                      controller={controller}
                    />
                  ),
                )}
                <LoopSection controller={controller} />
                <ExportSection controller={controller} />
                <ShortcutsSection />
              </div>
            </motion.div>

            <RandomTargetsDrawer />
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
