import { useSetAtom } from "jotai";
import type React from "react";
import { useMemo, useRef } from "react";
import { ControlPanel } from "./components/ControlPanel";
import { RecordingOverlay } from "./components/RecordingOverlay";
import { Toast } from "./components/Toast";
import { useIdleCollapse } from "./hooks/useIdleCollapse";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useSketchController } from "./hooks/useSketchController";
import { useWheelRangeSlider } from "./hooks/useWheelRangeSlider";
import { isPanelOpenAtom } from "./state/sketchStore";

export const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const controller = useSketchController(containerRef);
  const setIsPanelOpen = useSetAtom(isPanelOpenAtom);

  const shortcutHandlers = useMemo(
    () => ({
      onRandomize: controller.randomize,
      onUndo: controller.undo,
      onRedo: controller.redo,
      onTogglePanel: () => setIsPanelOpen((previous) => !previous),
      onToggleDebug: controller.toggleDebug,
      onStartRecord: () => void controller.startRecording(),
      onStopRecord: () => void controller.stopRecording(),
      onExportImage: () => void controller.exportHighRes(),
    }),
    [controller, setIsPanelOpen],
  );

  useKeyboardShortcuts(shortcutHandlers);
  useWheelRangeSlider();
  useIdleCollapse();

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-zinc-950">
      <div ref={containerRef} className="absolute inset-0 touch-none" />
      <ControlPanel controller={controller} />
      <RecordingOverlay
        onStopRecord={() => void controller.stopRecording()}
      />
      <Toast />
    </div>
  );
};
