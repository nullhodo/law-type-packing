import { useAtomValue, useStore } from "jotai";
import { type RefObject, useEffect, useMemo, useRef } from "react";
import { LawSketch } from "../core/lawSketch";
import {
  isDebugModeAtom,
  recordingStateAtom,
  sketchParamsAtom,
} from "../state/sketchStore";
import { type ConfigIO, useConfigIO } from "./useConfigIO";
import { type ParamEditing, useParamEditing } from "./useParamEditing";
import { type Recording, useRecording } from "./useRecording";

export interface SketchController
  extends Omit<ParamEditing, "commit" | "randomizeFromSeed">,
    Omit<ConfigIO, "captureConfig" | "saveJson">,
    Recording {
  toggleDebug: () => void;
  replay: () => void;
}

/** p5のスケッチと状態をつなぎ、操作をまとめて返す */
export function useSketchController(
  containerRef: RefObject<HTMLDivElement | null>,
): SketchController {
  const store = useStore();
  const params = useAtomValue(sketchParamsAtom);
  const sketchRef = useRef<LawSketch | null>(null);
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const editing = useParamEditing(paramsRef);
  const configIO = useConfigIO(sketchRef, paramsRef, editing.commit);
  const recording = useRecording(sketchRef, configIO);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const sketch = new LawSketch(container, {
      getParams: () => paramsRef.current,
      isDebug: () => store.get(isDebugModeAtom),
      onPeriodEnd: editing.randomizeFromSeed,
      onLoopChange: (currentLoop) =>
        store.set(recordingStateAtom, (previous) => ({
          ...previous,
          currentLoop,
        })),
      onRecordingTime: (elapsedMs) =>
        store.set(recordingStateAtom, (previous) => ({
          ...previous,
          elapsedMs,
        })),
      onRecordingComplete: () => void recording.stopRecording(),
    });
    sketchRef.current = sketch;
    return () => {
      sketch.remove();
      sketchRef.current = null;
    };
  }, [containerRef, editing, recording, store]);

  return useMemo(
    () => ({
      ...editing,
      ...configIO,
      ...recording,
      toggleDebug: () =>
        store.set(isDebugModeAtom, (previous) => !previous),
      randomize: () => {
        editing.randomize();
        sketchRef.current?.release();
      },
      replay: () => sketchRef.current?.replay(),
    }),
    [configIO, editing, recording, store],
  );
}
