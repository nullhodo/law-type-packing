import { useStore } from "jotai";
import { type MutableRefObject, useMemo } from "react";
import {
  buildConfigFile,
  buildFilenameBase,
  parseConfigFile,
  resolveExportSize,
} from "../core/config";
import type { LawSketch } from "../core/lawSketch";
import { upsertCustomPalette } from "../core/palette";
import {
  hiResPresetAtom,
  palettesAtom,
  randomTargetsAtom,
} from "../state/sketchStore";
import type { SketchConfigFile, SketchParameters } from "../types/sketch";
import { downloadBlob } from "../utils/download";
import { useToast } from "./useToast";

export interface ConfigIO {
  /** 今の状態を、保存できる形にまとめる */
  captureConfig: (
    resolution: { width: number; height: number },
    elapsedMs: number,
  ) => SketchConfigFile;
  saveJson: (filenameBase: string, config: SketchConfigFile) => void;
  exportJson: () => void;
  exportHighRes: () => Promise<void>;
  exportSvg: () => Promise<void>;
  importJson: (file: File) => Promise<void>;
}

/** 画像・SVG・JSONの書き出しと、JSONの読み込みを扱う */
export function useConfigIO(
  sketchRef: MutableRefObject<LawSketch | null>,
  paramsRef: MutableRefObject<SketchParameters>,
  commit: (next: SketchParameters, recordUndo: boolean) => void,
): ConfigIO {
  const store = useStore();
  const toast = useToast();

  return useMemo(() => {
    const captureConfig: ConfigIO["captureConfig"] = (
      resolution,
      elapsedMs,
    ) =>
      buildConfigFile(
        paramsRef.current,
        store.get(palettesAtom),
        resolution,
        elapsedMs,
        store.get(randomTargetsAtom),
      );
    const saveJson: ConfigIO["saveJson"] = (filenameBase, config) =>
      downloadBlob(
        new Blob([JSON.stringify(config, null, 2)], {
          type: "application/json",
        }),
        `${filenameBase}.json`,
      );

    return {
      captureConfig,
      saveJson,
      exportJson: () => {
        const sketch = sketchRef.current;
        if (!sketch) return;
        const size = sketch.getCanvasSize();
        saveJson(
          buildFilenameBase(size.width, size.height),
          captureConfig(size, sketch.getElapsedMs()),
        );
      },
      exportHighRes: async () => {
        const sketch = sketchRef.current;
        if (!sketch) return;
        const canvas = sketch.getCanvasSize();
        const size = resolveExportSize(
          store.get(hiResPresetAtom),
          canvas.width,
          canvas.height,
        );
        const base = buildFilenameBase(size.width, size.height);
        try {
          const config = captureConfig(size, 0);
          const { blob, elapsedMs } = await sketch.renderHighResolution(
            size.width,
            size.height,
          );
          downloadBlob(blob, `${base}.jpg`);
          saveJson(base, { ...config, elapsedMs });
          toast(`${base}.jpg を保存しました`);
        } catch (error) {
          console.error("[law-type-packing] 画像の書き出しに失敗", error);
          toast("画像を書き出せませんでした");
        }
      },
      exportSvg: async () => {
        const sketch = sketchRef.current;
        if (!sketch) return;
        const { width, height } = sketch.getCanvasSize();
        const base = buildFilenameBase(width, height);
        const svg = await sketch.renderSvg(width, height);
        downloadBlob(
          new Blob([svg], { type: "image/svg+xml" }),
          `${base}.svg`,
        );
        toast(`${base}.svg を保存しました`);
      },
      importJson: async (file) => {
        const result = parseConfigFile(await file.text());
        if (!result.ok) {
          toast(result.error);
          return;
        }
        let paletteIndex = 0;
        if (result.customPalette) {
          const updated = upsertCustomPalette(
            store.get(palettesAtom),
            result.customPalette,
          );
          store.set(palettesAtom, updated.palettes);
          paletteIndex = updated.index;
        } else {
          paletteIndex = Math.max(
            0,
            store
              .get(palettesAtom)
              .findIndex(({ title }) => title === result.paletteTitle),
          );
        }
        store.set(randomTargetsAtom, {
          ...store.get(randomTargetsAtom),
          ...result.randomTargets,
        });
        commit({ ...result.parameters, paletteIndex }, true);
        if (result.elapsedMs !== null) {
          sketchRef.current?.freezeAt(result.elapsedMs);
        }
        toast(`${file.name} を読み込みました`);
      },
    };
  }, [commit, paramsRef, sketchRef, store, toast]);
}
