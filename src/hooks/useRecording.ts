import { useStore } from "jotai";
import { type MutableRefObject, useMemo, useRef } from "react";
import { buildFilenameBase } from "../core/config";
import type { LawSketch } from "../core/lawSketch";
import {
  isPeriodicRandomActiveAtom,
  randomPeriodMsAtom,
  recordingStateAtom,
  targetLoopsCountAtom,
} from "../state/sketchStore";
import type { SketchConfigFile } from "../types/sketch";
import type { ConfigIO } from "./useConfigIO";
import { useToast } from "./useToast";

export interface Recording {
  startRecording: () => Promise<void>;
  startLoopRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  togglePeriodicRandom: (enabled: boolean) => void;
  setPeriodMs: (periodMs: number) => void;
}

/** 動画の録画と、周期ランダムの開始・停止を扱う */
export function useRecording(
  sketchRef: MutableRefObject<LawSketch | null>,
  { captureConfig, saveJson }: ConfigIO,
): Recording {
  const store = useStore();
  const toast = useToast();
  const sessionRef = useRef<{
    base: string;
    config: SketchConfigFile;
  } | null>(null);
  const isStartingRef = useRef(false);

  return useMemo(() => {
    const togglePeriodicRandom = (enabled: boolean) => {
      store.set(isPeriodicRandomActiveAtom, enabled);
      sketchRef.current?.setPeriod(
        enabled ? store.get(randomPeriodMsAtom) : null,
      );
    };

    /** 録画を始める。JSONには、動画を再現できるよう開始時の状態を残す */
    const start = async (loopCount: number | null) => {
      const sketch = sketchRef.current;
      if (
        !sketch ||
        sketch.recorder.isRecording ||
        isStartingRef.current
      ) {
        return;
      }
      isStartingRef.current = true;
      try {
        if (loopCount !== null) togglePeriodicRandom(true);
        if (!(await sketch.startRecording(loopCount))) {
          toast("録画を開始できませんでした");
          return;
        }
        const size = sketch.recorder.getRecordingSize();
        sessionRef.current = {
          base: buildFilenameBase(size.width, size.height),
          config: captureConfig(size, 0),
        };
        store.set(recordingStateAtom, {
          isRecording: true,
          elapsedMs: 0,
          isLoopMode: loopCount !== null,
          currentLoop: 1,
          totalLoops: loopCount ?? 1,
          periodMs: store.get(randomPeriodMsAtom),
        });
      } finally {
        isStartingRef.current = false;
      }
    };

    return {
      togglePeriodicRandom,
      setPeriodMs: (periodMs) => {
        store.set(randomPeriodMsAtom, periodMs);
        if (store.get(isPeriodicRandomActiveAtom)) {
          sketchRef.current?.setPeriod(periodMs);
        }
      },
      startRecording: () => start(null),
      startLoopRecording: () => start(store.get(targetLoopsCountAtom)),
      stopRecording: async () => {
        const sketch = sketchRef.current;
        const session = sessionRef.current;
        if (!sketch?.recorder.isRecording || !session) return;
        const state = store.get(recordingStateAtom);
        sessionRef.current = null;
        const saving = sketch.stopRecording(session.base);
        if (state.isLoopMode) togglePeriodicRandom(false);
        store.set(recordingStateAtom, { ...state, isRecording: false });
        const filename = await saving;
        if (!filename) {
          toast("動画を保存できませんでした");
          return;
        }
        saveJson(session.base, session.config);
        toast(`${filename} を保存しました`);
      },
    };
  }, [captureConfig, saveJson, sketchRef, store, toast]);
}
