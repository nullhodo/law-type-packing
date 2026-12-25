import { useEffect } from "react";

interface Handlers {
  onRandomize: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onTogglePanel: () => void;
  onToggleDebug: () => void;
  onStartRecord: () => void;
  onStopRecord: () => void;
  onExportImage: () => void;
}

/** 画面全体のキー操作を受け付ける */
export function useKeyboardShortcuts(handlers: Handlers): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        ((target instanceof HTMLInputElement &&
          !["range", "checkbox", "radio", "color"].includes(
            target.type,
          )) ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      const hasModifier = e.ctrlKey || e.metaKey;

      if (e.key === " ") {
        e.preventDefault();
        if (!e.repeat) handlers.onRandomize();
      } else if (hasModifier && key === "z") {
        e.preventDefault();
        if (e.shiftKey) handlers.onRedo();
        else handlers.onUndo();
      } else if (hasModifier && key === "y") {
        e.preventDefault();
        handlers.onRedo();
      } else if (!hasModifier && !e.altKey) {
        const actions: Record<string, () => void> = {
          h: handlers.onTogglePanel,
          d: handlers.onToggleDebug,
          z: handlers.onUndo,
          y: handlers.onRedo,
          r: handlers.onStartRecord,
          s: handlers.onStopRecord,
          p: handlers.onExportImage,
        };
        const action = actions[key];
        if (action) {
          e.preventDefault();
          action();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlers]);
}
