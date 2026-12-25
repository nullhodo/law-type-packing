import { useAtomValue } from "jotai";
import {
  LayersIcon,
  type LucideIcon,
  PlayIcon,
  ScaleIcon,
  ShapesIcon,
  SparklesIcon,
} from "lucide-react";
import type React from "react";
import {
  type ChoiceControl,
  type Control,
  type ControlGroup,
  getControlGroup,
} from "../../constants/controls";
import type { SketchController } from "../../hooks/useSketchController";
import { sketchParamsAtom } from "../../state/sketchStore";
import { RangeSlider } from "../ui/RangeSlider";
import { Section, buttonSecondary } from "../ui/Section";

interface Props {
  groupId: ControlGroup["id"];
  controller: SketchController;
}

const GROUP_ICONS: Record<ControlGroup["id"], LucideIcon> = {
  layout: ShapesIcon,
  text: ScaleIcon,
  texture: LayersIcon,
  motion: SparklesIcon,
};

type ChoiceOption = ChoiceControl["options"][number];

/** 選択肢を、並び順のまま見出しごとに分ける */
function groupOptions(options: ChoiceOption[]) {
  const groups: { group?: string; options: ChoiceOption[] }[] = [];
  for (const option of options) {
    const last = groups[groups.length - 1];
    if (last && last.group === option.group) last.options.push(option);
    else groups.push({ group: option.group, options: [option] });
  }
  return groups;
}

/** 選択欄の1項目を表示する */
const renderOption = ({ value, label }: ChoiceOption) => (
  <option key={value} value={value}>
    {label}
  </option>
);

/** 1つのパラメータを、種類に合った入力欄で表示する */
const ControlField: React.FC<{
  control: Control;
  controller: SketchController;
}> = ({ control, controller }) => {
  const params = useAtomValue(sketchParamsAtom);
  const { key, label, tooltip } = control;
  const value = params[key];
  const setValue = (next: string | number | boolean) =>
    controller.setParam(key, next as never);

  if (control.kind === "slider") {
    return (
      <RangeSlider
        label={label}
        value={value as number}
        display={control.format(value as number, params)}
        min={control.min}
        max={control.max}
        step={control.step}
        tooltip={tooltip}
        onChange={setValue}
      />
    );
  }

  if (control.kind === "toggle") {
    return (
      <label
        title={tooltip}
        className="flex items-center justify-between text-[11px] text-gray-600 font-medium cursor-pointer"
      >
        {label}
        <input
          type="checkbox"
          checked={value as boolean}
          onChange={(event) => setValue(event.target.checked)}
          className="w-4 h-4 accent-red-600 cursor-pointer"
        />
      </label>
    );
  }

  if (control.kind === "select") {
    return (
      <label
        title={tooltip}
        className="flex items-center justify-between gap-3 text-[11px] text-gray-600 font-medium"
      >
        {label}
        <select
          value={value as string}
          onChange={(event) => setValue(event.target.value)}
          className="bg-white/70 border border-gray-300/80 rounded px-2 py-1 text-xs text-gray-900 cursor-pointer w-56"
        >
          {groupOptions(control.options).map(({ group, options }) =>
            group ? (
              <optgroup key={group} label={group}>
                {options.map(renderOption)}
              </optgroup>
            ) : (
              options.map(renderOption)
            ),
          )}
        </select>
      </label>
    );
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      title={tooltip}
      className="flex rounded border border-gray-300/80 overflow-hidden"
    >
      {control.options.map((option) => {
        const isSelected = option.value === value;
        return (
          <label
            key={option.value}
            className={`flex-1 py-1.5 text-center text-xs font-medium cursor-pointer transition focus-within:ring-2 focus-within:ring-inset focus-within:ring-red-600 ${
              isSelected
                ? "bg-gray-900/90 text-white"
                : "bg-white/70 hover:bg-white/95 text-gray-700"
            }`}
          >
            <input
              type="radio"
              name={key}
              checked={isSelected}
              onChange={() => setValue(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
};

/** 分類ごとの設定をまとめたカード */
export const ControlGroupSection: React.FC<Props> = ({
  groupId,
  controller,
}) => {
  const params = useAtomValue(sketchParamsAtom);
  const { title, controls } = getControlGroup(groupId);
  const Icon = GROUP_ICONS[groupId];

  return (
    <Section
      icon={<Icon className="w-4 h-4 text-gray-700" />}
      title={title}
      action={
        groupId === "motion" &&
        params.revealEnabled && (
          <button
            type="button"
            onClick={controller.replay}
            title="先頭の文字から表示し直します"
            className={`${buttonSecondary} px-2 py-1`}
          >
            <PlayIcon className="w-3.5 h-3.5" /> 再生
          </button>
        )
      }
    >
      {controls
        .filter(({ isVisible }) => isVisible?.(params) ?? true)
        .map((control) => (
          <ControlField
            key={control.key}
            control={control}
            controller={controller}
          />
        ))}
    </Section>
  );
};
