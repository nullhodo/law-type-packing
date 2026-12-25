import { useStore } from "jotai";
import {
  type MutableRefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { MAX_HISTORY_DEPTH } from "../constants/parameters";
import { recordHistory, redoHistory, undoHistory } from "../core/history";
import {
  applyPalette,
  generateGradientPalette,
  shuffleAccentColors,
  upsertCustomPalette,
} from "../core/palette";
import { randomizeParameters } from "../core/randomizer";
import {
  historyAtom,
  palettesAtom,
  randomTargetsAtom,
  sketchParamsAtom,
} from "../state/sketchStore";
import type { SketchParameters } from "../types/sketch";
import { createSeededRandom } from "../utils/random";
import { useToast } from "./useToast";

/** ホイールやキーでの変更は、この間隔より短ければ1つの履歴にまとめる */
const EDIT_GROUP_MS = 600;

export interface ParamEditing {
  commit: (next: SketchParameters, recordUndo: boolean) => void;
  setParam: <K extends keyof SketchParameters>(
    key: K,
    value: SketchParameters[K],
  ) => void;
  applyPalette: (index: number, backgroundHex?: string | null) => void;
  pickRandomPalette: () => void;
  shuffleColors: () => void;
  generateGradientTheme: (seedHex: string, hueSpread: number) => void;
  randomize: () => void;
  randomizeFromSeed: () => void;
  undo: () => void;
  redo: () => void;
}

/** パラメータの変更と、元に戻す・やり直すの履歴を扱う */
export function useParamEditing(
  paramsRef: MutableRefObject<SketchParameters>,
): ParamEditing {
  const store = useStore();
  const toast = useToast();
  const lastEditRef = useRef({ time: 0, key: "", gesture: -1 });
  const gestureRef = useRef({ id: 0, isDown: false });

  // スライダーを押してから離すまでを、1回の操作として数える
  useEffect(() => {
    const handleDown = () => {
      gestureRef.current.id++;
      gestureRef.current.isDown = true;
    };
    const handleUp = () => {
      gestureRef.current.isDown = false;
    };
    window.addEventListener("pointerdown", handleDown, true);
    window.addEventListener("pointerup", handleUp, true);
    window.addEventListener("pointercancel", handleUp, true);
    return () => {
      window.removeEventListener("pointerdown", handleDown, true);
      window.removeEventListener("pointerup", handleUp, true);
      window.removeEventListener("pointercancel", handleUp, true);
    };
  }, []);

  const commit = useCallback<ParamEditing["commit"]>(
    (next, recordUndo) => {
      if (recordUndo) {
        store.set(
          historyAtom,
          recordHistory(
            store.get(historyAtom),
            paramsRef.current,
            MAX_HISTORY_DEPTH,
          ),
        );
      }
      paramsRef.current = next;
      store.set(sketchParamsAtom, next);
    },
    [paramsRef, store],
  );

  const setParam = useCallback<ParamEditing["setParam"]>(
    (key, value) => {
      const time = performance.now();
      const last = lastEditRef.current;
      const { id, isDown } = gestureRef.current;
      const isSameEdit =
        last.key === key &&
        last.gesture === id &&
        (isDown || time - last.time < EDIT_GROUP_MS);
      lastEditRef.current = { time, key, gesture: id };
      commit({ ...paramsRef.current, [key]: value }, !isSameEdit);
    },
    [commit, paramsRef],
  );

  return useMemo(() => {
    /** 今のシードから次のパラメータを作る。同じ状態からは同じ順に変わる */
    const randomizeWith = (seed: number, recordUndo: boolean) =>
      commit(
        randomizeParameters(
          paramsRef.current,
          store.get(randomTargetsAtom),
          store.get(palettesAtom),
          createSeededRandom(seed),
        ),
        recordUndo,
      );
    /** 履歴を1つ動かす */
    const moveHistory = (
      move: typeof undoHistory,
      emptyMessage: string,
    ) => {
      const result = move(store.get(historyAtom), paramsRef.current);
      if (!result) {
        toast(emptyMessage);
        return;
      }
      store.set(historyAtom, result.history);
      commit(result.state, false);
    };

    return {
      commit,
      setParam,
      applyPalette: (index, backgroundHex = null) =>
        commit(
          applyPalette(
            paramsRef.current,
            store.get(palettesAtom),
            index,
            backgroundHex,
          ),
          true,
        ),
      pickRandomPalette: () => {
        const palettes = store.get(palettesAtom);
        const index = Math.floor(Math.random() * palettes.length);
        commit(
          applyPalette(
            paramsRef.current,
            palettes,
            index,
            null,
            Math.random,
          ),
          true,
        );
      },
      shuffleColors: () =>
        commit(
          shuffleAccentColors(
            paramsRef.current,
            store.get(palettesAtom),
            Math.random,
          ),
          true,
        ),
      generateGradientTheme: (seedHex, hueSpread) => {
        const { palettes, index } = upsertCustomPalette(
          store.get(palettesAtom),
          generateGradientPalette(seedHex, hueSpread),
        );
        store.set(palettesAtom, palettes);
        commit(applyPalette(paramsRef.current, palettes, index), true);
      },
      randomize: () => randomizeWith(Math.random() * 2 ** 32, true),
      randomizeFromSeed: () =>
        randomizeWith(paramsRef.current.randomSeedValue, false),
      undo: () => moveHistory(undoHistory, "これ以上は元に戻せません"),
      redo: () => moveHistory(redoHistory, "やり直せる操作がありません"),
    };
  }, [commit, paramsRef, setParam, store, toast]);
}
