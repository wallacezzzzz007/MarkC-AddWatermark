import { useEffect, useState } from "react";
import { resolvedWatermarkSize } from "../lib/watermarkSize";
import type { EditorStore } from "../stores/editorStore";
import type { ExportStore } from "../stores/exportStore";
import type { LibraryStore } from "../stores/libraryStore";
import type { TemplateStore } from "../stores/templateStore";
import type { WatermarkAnchor, WatermarkSizeMode } from "../types/watermark";
import { BatchExportControls } from "./BatchExportControls";
import { InspectorSection } from "./InspectorSection";

type ControlPaneProps = {
  editor: EditorStore;
  exportStore: ExportStore;
  library: LibraryStore;
  templateStore: TemplateStore;
};

const ANCHORS: Array<{ id: WatermarkAnchor; label: string }> = [
  { id: "top-left", label: "Top left" },
  { id: "top-center", label: "Top center" },
  { id: "top-right", label: "Top right" },
  { id: "center-left", label: "Center left" },
  { id: "center", label: "Center" },
  { id: "center-right", label: "Center right" },
  { id: "bottom-left", label: "Bottom left" },
  { id: "bottom-center", label: "Bottom center" },
  { id: "bottom-right", label: "Bottom right" },
];

const FONT_OPTIONS = [
  "Arial",
  "Snell Roundhand",
  "Brush Script MT",
  "Zapfino",
  "Georgia",
  "Times New Roman",
  "Baskerville",
  "Didot",
  "Hoefler Text",
  "Palatino",
  "Optima",
  "Futura",
  "Copperplate",
  "Courier New",
  "Verdana",
  "Trebuchet MS",
  "Comic Sans MS",
  "Noteworthy",
  "Marker Felt",
  "Chalkduster",
  "Papyrus",
];

export function ControlPane({
  editor,
  exportStore,
  library,
  templateStore,
}: ControlPaneProps) {
  const { watermark } = editor;
  const [templateName, setTemplateName] = useState("Default watermark");
  const realAssets = library.assets.filter((item) => !item.previewSrc);
  const asset = library.selectedAsset?.previewSrc
    ? realAssets[0] ?? library.selectedAsset
    : library.selectedAsset;
  const imageHeight = asset?.height ?? 1456;
  const relativeSize = watermark.fontSizeMode === "relative";
  const resolvedSize = resolvedWatermarkSize(watermark, imageHeight);
  const sizePercent = relativeSize ? watermark.fontSizePercent : resolvedSize / imageHeight * 100;
  const sizeValue = relativeSize ? watermark.fontSizePercent : watermark.fontSizePx;
  const minSize = relativeSize ? Math.min(0.01, sizeValue) : 8;
  const maxSize = relativeSize
    ? Math.max(50, Math.ceil(sizeValue))
    : Math.max(24, Math.round(imageHeight * 0.5), sizeValue);

  function changeSize(value: number) {
    if (relativeSize) editor.setFontSizePercent(value);
    else editor.setFontSizePx(value, imageHeight);
  }

  useEffect(() => {
    if (editor.watermarks.length !== 1) return;
    if (exportStore.outputRules.customPrefix !== watermark.text) {
      exportStore.setCustomPrefix(watermark.text);
    }
  }, [editor.watermarks.length, exportStore, watermark.text]);

  function handleSelectTemplate(id: string) {
    templateStore.selectTemplate(id || null);
    const template = templateStore.templates.find((item) => item.id === id);
    if (template) {
      editor.applyWatermarks(template.watermarks);
      exportStore.applyOutputRules(template.outputRules);
      setTemplateName(template.name);
    }
  }

  function handleSaveTemplate() {
    const template = templateStore.saveTemplate(
      templateName,
      editor.watermarks,
      editor.watermarks.length === 1
        ? { ...exportStore.outputRules, customPrefix: watermark.text }
        : exportStore.outputRules,
    );
    setTemplateName(template.name);
  }

  function handleDeleteTemplate() {
    if (!templateStore.selectedTemplateId) return;
    templateStore.deleteTemplate(templateStore.selectedTemplateId);
    templateStore.selectTemplate(null);
  }

  function handleRenameTemplate() {
    if (!templateStore.selectedTemplateId) return;
    templateStore.renameTemplate(templateStore.selectedTemplateId, templateName);
  }

  function handleSetDefaultTemplate() {
    templateStore.setDefaultTemplate(templateStore.selectedTemplateId);
  }

  return (
    <aside className="pane control-pane" aria-label="Watermark controls">
      <div className="pane-header">
        <div>
          <h2>Watermark Controls</h2>
        </div>
      </div>

      <InspectorSection title="Template">
        <label>
          Saved templates
          <select
            value={templateStore.selectedTemplateId ?? ""}
            onChange={(event) => handleSelectTemplate(event.currentTarget.value)}
          >
            <option value="">Current unsaved watermark</option>
            {templateStore.templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Name
          <input
            value={templateName}
            onChange={(event) => setTemplateName(event.currentTarget.value)}
          />
        </label>
        <div className="template-actions">
          <button type="button" onClick={handleSaveTemplate}>
            Save
          </button>
          <button
            type="button"
            onClick={handleRenameTemplate}
            disabled={!templateStore.selectedTemplateId}
          >
            Rename
          </button>
          <button
            type="button"
            onClick={handleSetDefaultTemplate}
            disabled={!templateStore.selectedTemplateId}
          >
            Set default
          </button>
          <button
            type="button"
            onClick={handleDeleteTemplate}
            disabled={!templateStore.selectedTemplateId}
          >
            Delete
          </button>
        </div>
        <div className="collision-note">
          Default:{" "}
          {templateStore.templates.find((item) => item.id === templateStore.defaultTemplateId)
            ?.name ?? "None"}
        </div>
      </InspectorSection>

      <InspectorSection title="Watermarks">
        <div className="watermark-list">
          {editor.watermarks.map((layer, index) => (
            <button
              className={`watermark-layer-row ${
                layer.id === editor.selectedWatermarkId ? "active" : ""
              }`}
              key={layer.id}
              type="button"
              onClick={() => editor.selectWatermark(layer.id)}
            >
              <span className="layer-index">{index + 1}</span>
              <span className="layer-main">
                <strong>{layer.name}</strong>
                <span>{layer.text.trim() || "Empty text"}</span>
              </span>
              <span className={`layer-state ${layer.visible ? "visible" : ""}`}>
                {layer.visible ? "Shown" : "Hidden"}
              </span>
            </button>
          ))}
        </div>
        <div className="template-actions">
          <button type="button" onClick={editor.addTextWatermark}>
            Add text
          </button>
          <button type="button" onClick={editor.duplicateSelectedWatermark}>
            Copy
          </button>
          <button
            type="button"
            onClick={() => editor.toggleWatermarkVisibility(editor.selectedWatermarkId)}
          >
            {watermark.visible ? "Hide" : "Show"}
          </button>
          <button
            type="button"
            onClick={() => editor.removeWatermark(editor.selectedWatermarkId)}
            disabled={editor.watermarks.length <= 1}
          >
            Delete
          </button>
        </div>
      </InspectorSection>

      <InspectorSection title="Selected watermark">
        <label>
          Layer name
          <input
            value={watermark.name}
            onChange={(event) =>
              editor.setLayerName(watermark.id, event.currentTarget.value)
            }
          />
        </label>
        <label>
          Text
          <input
            value={watermark.text}
            onChange={(event) => editor.setText(event.currentTarget.value)}
            placeholder="@test"
          />
        </label>
      </InspectorSection>

      <InspectorSection title="Style">
        <label>
          Font
          <select
            value={watermark.fontFamily}
            onChange={(event) => editor.setFontFamily(event.currentTarget.value)}
          >
            {FONT_OPTIONS.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </select>
        </label>
        <label>
          Thickness
          <span className="range-row">
            <input
              type="range"
              min={0}
              max={6}
              step={0.5}
              value={watermark.thicknessPercent}
              onChange={(event) => editor.setThicknessPercent(event.currentTarget.valueAsNumber)}
            />
            <span>{watermark.thicknessPercent}%</span>
          </span>
        </label>
        <label>
          Size mode
          <select value={watermark.fontSizeMode}
            onChange={(event) => editor.setFontSizeMode(event.target.value as WatermarkSizeMode, imageHeight)}>
            <option value="relative">Relative (%)</option>
            <option value="fixed">Fixed (px)</option>
          </select>
        </label>
        <label>
          Size
          <span className="range-row size-row">
            <input
              max={maxSize}
              min={minSize}
              step={relativeSize ? 0.01 : 1}
              type="range"
              value={sizeValue}
              onChange={(event) => changeSize(event.currentTarget.valueAsNumber)}
            />
            <span className="number-with-unit">
              <input
                aria-label={relativeSize ? "Watermark size in percent" : "Watermark size in pixels"}
                inputMode={relativeSize ? "decimal" : "numeric"}
                max={relativeSize ? 100 : Math.max(maxSize, imageHeight, 512)}
                min={minSize}
                step={relativeSize ? 0.01 : 1}
                type="number"
                value={relativeSize ? Number(sizeValue.toFixed(2)) : sizeValue}
                onChange={(event) => changeSize(event.currentTarget.valueAsNumber)}
              />
              <strong>{relativeSize ? "%" : "px"}</strong>
            </span>
          </span>
        </label>
        <div className="collision-note">
          {relativeSize ? `${Math.round(resolvedSize)} px on selected image` : `${sizePercent.toFixed(2)}% of selected image height`}
        </div>
        <label>
          Opacity
          <span className="range-row">
            <input
              max="1"
              min="0"
              step="0.01"
              type="range"
              value={watermark.opacity}
              onChange={(event) => editor.setOpacity(Number(event.currentTarget.value))}
            />
            <strong>{Math.round(watermark.opacity * 100)}%</strong>
          </span>
        </label>
        <label>
          Rotation
          <span className="range-row size-row">
            <input
              max="180"
              min="-180"
              step="1"
              type="range"
              value={watermark.rotationDegrees}
              onChange={(event) =>
                editor.setRotationDegrees(Number(event.currentTarget.value))
              }
            />
            <span className="number-with-unit">
              <input
                aria-label="Watermark rotation in degrees"
                max="180"
                min="-180"
                step="1"
                type="number"
                value={watermark.rotationDegrees}
                onChange={(event) =>
                  editor.setRotationDegrees(Number(event.currentTarget.value))
                }
              />
              <strong>deg</strong>
            </span>
          </span>
        </label>
        <div className="rotation-presets">
          {[-45, 0, 45, 90].map((degrees) => (
            <button
              key={degrees}
              type="button"
              className={watermark.rotationDegrees === degrees ? "active" : ""}
              onClick={() => editor.setRotationDegrees(degrees)}
            >
              {degrees}°
            </button>
          ))}
        </div>
        <label>
          Color
          <span className="color-row">
            <input
              type="color"
              value={watermark.color}
              onChange={(event) => editor.setColor(event.currentTarget.value)}
            />
            <strong>{watermark.color.toUpperCase()}</strong>
          </span>
        </label>
      </InspectorSection>

      <InspectorSection title="Position">
        <div className="anchor-buttons">
          {ANCHORS.map((anchor) => (
            <button
              className={watermark.anchor === anchor.id ? "active" : ""}
              key={anchor.id}
              type="button"
              onClick={() => editor.setAnchor(anchor.id)}
            >
              {anchor.label}
            </button>
          ))}
        </div>
        {watermark.anchor === "custom" && <div className="custom-position-label">Custom</div>}
        <div className="coordinate-inputs">
          <label>
            X %
            <input
              type="number"
              step="0.1"
              value={(watermark.x * 100).toFixed(1)}
              onChange={(event) =>
                editor.setPosition(
                  Number(event.currentTarget.value) / 100,
                  watermark.y,
                )
              }
            />
          </label>
          <label>
            Y %
            <input
              type="number"
              step="0.1"
              value={(watermark.y * 100).toFixed(1)}
              onChange={(event) =>
                editor.setPosition(
                  watermark.x,
                  Number(event.currentTarget.value) / 100,
                )
              }
            />
          </label>
        </div>
      </InspectorSection>

      <BatchExportControls mode="watermark" library={library} exportStore={exportStore}
        watermarks={editor.watermarks} selectedWatermarkText={watermark.text} />
    </aside>
  );
}
