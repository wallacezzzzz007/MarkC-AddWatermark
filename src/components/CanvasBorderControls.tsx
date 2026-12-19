import { useState } from "react";
import type { CanvasBorder } from "../lib/watermarkCanvas";

const BORDER_RATIOS = ["1:1", "2:1", "1:2", "16:9", "9:16", "4:3", "3:4"];

export function CanvasBorderControls({ border, onChange }: {
  border: CanvasBorder;
  onChange: (border: CanvasBorder) => void;
}) {
  const ratio = `${border.ratioWidth}:${border.ratioHeight}`;
  const [custom, setCustom] = useState(false);
  const update = (value: Partial<CanvasBorder>) => onChange({ ...border, ...value });
  return <>
      <label>Canvas ratio
        <select value={custom || !BORDER_RATIOS.includes(ratio) ? "custom" : ratio}
          onChange={(event) => {
            const selected = event.target.value;
            setCustom(selected === "custom");
            if (selected !== "custom") {
              const [ratioWidth, ratioHeight] = selected.split(":").map(Number);
              update({ ratioWidth, ratioHeight });
            }
          }}>
          {BORDER_RATIOS.map((value) => <option key={value}>{value}</option>)}
          <option value="custom">Custom</option>
        </select>
      </label>
      {(custom || !BORDER_RATIOS.includes(ratio)) && (
        <div className="coordinate-inputs">
          {(["ratioWidth", "ratioHeight"] as const).map((key) => (
            <label key={key}>{key === "ratioWidth" ? "Ratio width" : "Ratio height"}
              <input type="number" min={1} max={1000} step={1} value={border[key]}
                onChange={(event) => {
                  const value = event.target.valueAsNumber;
                  if (Number.isFinite(value)) update({ [key]: Math.min(1000, Math.max(1, Math.trunc(value))) });
                }} />
            </label>
          ))}
        </div>
      )}
      <label>Border color
        <input type="color" value={border.color} onChange={(event) => update({ color: event.target.value })} />
      </label>
      <label>Image alignment
        <select value={border.alignment} onChange={(event) => update({ alignment: event.target.value as CanvasBorder["alignment"] })}>
          <option value="start">Left / Top</option>
          <option value="center">Center</option>
          <option value="end">Right / Bottom</option>
        </select>
      </label>
      <div className="collision-note">Applies to all imported images at their original size.</div>
  </>;
}
