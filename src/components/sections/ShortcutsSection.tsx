import { KeyboardIcon } from "lucide-react";
import type React from "react";
import { Section } from "../ui/Section";

const SHORTCUTS: [string, string][] = [
  ["Space", "ランダム実行"],
  ["H", "パネルの開閉"],
  ["Z", "元に戻す"],
  ["Y", "やり直す"],
  ["R", "録画を開始"],
  ["S", "録画を停止"],
  ["P", "画像を保存"],
  ["D", "デバッグ表示"],
];

export const ShortcutsSection: React.FC = () => (
  <Section
    icon={<KeyboardIcon className="w-4 h-4 text-gray-700" />}
    title="ショートカット"
  >
    <div className="grid grid-cols-2 gap-y-1.5 gap-x-3 text-[10.5px] text-gray-600">
      {SHORTCUTS.map(([key, label]) => (
        <div key={key} className="flex items-center justify-between gap-2">
          <span>{label}</span>
          <kbd className="px-1.5 py-0.5 rounded border border-gray-300 bg-white/80 font-mono text-[10px] text-gray-800">
            {key}
          </kbd>
        </div>
      ))}
    </div>
  </Section>
);
