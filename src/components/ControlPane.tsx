import { open } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { resolvedWatermarkSize } from "../lib/watermarkSize";
import { watermarkCanvas, type CanvasBorder } from "../lib/watermarkCanvas";
import { basename } from "../lib/format";
import { cancelBatchExport, exportBatch } from "../lib/ipc";
import type { EditorStore } from "../stores/editorStore";
import type { ExportStore } from "../stores/exportStore";
import type { LibraryStore } from "../stores/libraryStore";
import type { TemplateStore } from "../stores/templateStore";
import type { BatchExportProgress } from "../types/export";
import type { ImageAsset } from "../types/image";
import type { MetadataPolicy, NamingRule } from "../types/output";
import type { WatermarkAnchor, WatermarkSizeMode } from "../types/watermark";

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

const NAMING_RULES: Array<{ id: NamingRule; label: string }> = [
  { id: "name-watermark", label: "{name}_watermark.{ext}" },
  { id: "watermark-name", label: "watermark_{name}.{ext}" },
  { id: "watermark-index", label: "watermark_{index}.{ext}" },
  { id: "custom-prefix-index", label: "Custom prefix + sequence" },
];

const METADATA_POLICIES: Array<{ id: MetadataPolicy; label: string }> = [
  { id: "clear-description", label: "Clear" },
  { id: "rewrite-description", label: "Rewrite" },
  { id: "preserve", label: "Preserve" },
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
  const border = exportStore.outputRules.canvasBorder;
  const [templateName, setTemplateName] = useState("Default watermark");
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const visibleWatermarks = editor.watermarks.filter(
    (item) => item.visible && item.text.trim().length > 0,
  );
  const realAssets = library.assets.filter((item) => !item.previewSrc);
  const asset = library.selectedAsset?.previewSrc
    ? realAssets[0] ?? library.selectedAsset
    : library.selectedAsset;
  const outputName = useMemo(() => {
    return previewOutputName(asset, exportStore.outputRules.namingRule, exportStore.outputRules.customPrefix);
  }, [asset, exportStore.outputRules.customPrefix, exportStore.outputRules.namingRule]);
  const canvas = asset ? watermarkCanvas(asset.width, asset.height, border) : null;
  const imageHeight = asset?.height ?? 1456;
  const relativeSize = watermark.fontSizeMode === "relative";
  const resolvedSize = resolvedWatermarkSize(watermark, imageHeight);
  const sizePercent = relativeSize ? watermark.fontSizePercent : resolvedSize / imageHeight * 100;
  const sizeValue = relativeSize ? watermark.fontSizePercent : watermark.fontSizePx;
  const minSize = relativeSize ? Math.min(0.01, sizeValue) : 8;
  const maxSize = relativeSize
    ? Math.max(16, Math.ceil(sizeValue))
    : Math.max(24, Math.round(imageHeight * 0.16), sizeValue);

  function changeSize(value: number) {
    if (relativeSize) editor.setFontSizePercent(value);
    else editor.setFontSizePx(value, imageHeight);
  }

  const canExport =
    realAssets.length > 0 && visibleWatermarks.length > 0 && !exportStore.isExporting;
  const changeSignature = JSON.stringify({
    assetId: asset?.id ?? null,
    assetCount: realAssets.length,
    outputRules: exportStore.outputRules,
    templateName,
    watermarks: editor.watermarks,
  });

  useEffect(() => {
    if (editor.watermarks.length !== 1) return;
    if (exportStore.outputRules.customPrefix !== watermark.text) {
      exportStore.setCustomPrefix(watermark.text);
    }
  }, [editor.watermarks.length, exportStore, watermark.text]);

  useEffect(() => {
    setExportNotice(null);
  }, [changeSignature]);

  const progressHandler = useRef(exportStore.recordProgress);
  progressHandler.current = exportStore.recordProgress;
  const progressPercent = Math.min(100, exportStore.results.length / Math.max(1, exportStore.total) * 100);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    let isMounted = true;
    let unlisten: (() => void) | undefined;
    listen<BatchExportProgress>("batch_export_progress", (event) => {
      if (isMounted) progressHandler.current(event.payload);
    }).then((cleanup) => {
      if (isMounted) unlisten = cleanup;
      else cleanup();
    }).catch(() => {
      // The browser-only preview has no Tauri event bridge.
    });
    return () => {
      isMounted = false;
      unlisten?.();
    };
  }, []);

  async function chooseOutputFolder() {
    const selection = await open({
      directory: true,
      multiple: false,
    });

    if (!selection || Array.isArray(selection)) return;
    exportStore.setOutputFolder(selection);
  }

  async function handleBatchExport() {
    if (!canExport) return;

    setExportNotice(null);
    exportStore.startExport(realAssets.length);

    try {
      const result = await exportBatch({
        outputRules:
          editor.watermarks.length === 1
            ? { ...exportStore.outputRules, customPrefix: watermark.text }
            : exportStore.outputRules,
        sourcePaths: realAssets.map((item) => item.path),
        watermarks: editor.watermarks,
      });
      exportStore.finishExport(result.results);
      setExportNotice(
        `Export complete: ${result.completed} succeeded, ${result.failed} failed.`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      exportStore.failExport(message);
      setExportNotice(`Export failed: ${message}`);
    }
  }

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

  async function handleCancelExport() {
    await cancelBatchExport();
    exportStore.markCancelling();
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

      <InspectorSection title="Canvas & Border">
        <CanvasBorderControls border={border} onChange={exportStore.setCanvasBorder} />
        {border.enabled && canvas && (
          <div className="collision-note">
            Output: {canvas.width} × {canvas.height} px for selected image
          </div>
        )}
      </InspectorSection>

      <InspectorSection title="Export">
        <label>
          Output folder
          <span className="folder-row">
            <input
              value={exportStore.outputRules.outputFolder ?? "Default: Watermark export beside each source"}
              readOnly
            />
            <button type="button" onClick={chooseOutputFolder} disabled={exportStore.isExporting}>
              Choose
            </button>
          </span>
        </label>
        <label>
          Naming
          <select
            value={exportStore.outputRules.namingRule}
            onChange={(event) =>
              exportStore.setNamingRule(event.currentTarget.value as NamingRule)
            }
            disabled={exportStore.isExporting}
          >
            {NAMING_RULES.map((rule) => (
              <option key={rule.id} value={rule.id}>
                {rule.label}
              </option>
            ))}
          </select>
        </label>
        {exportStore.outputRules.namingRule === "custom-prefix-index" && (
          <label>
            Prefix
            <span className="folder-row">
              <input
                value={exportStore.outputRules.customPrefix}
                onChange={(event) => exportStore.setCustomPrefix(event.currentTarget.value)}
              />
              <button
                type="button"
                onClick={() => exportStore.setCustomPrefix(watermark.text)}
                disabled={exportStore.isExporting}
              >
                Use selected
              </button>
            </span>
          </label>
        )}
        <label>
          Preview
          <input value={outputName} readOnly />
        </label>
        <div className="collision-note">Existing files get -2, -3, ...</div>
        <div className="progress-track" role="progressbar" aria-label="Batch export progress"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPercent)}>
          <span style={{ width: `${progressPercent}%` }} />
        </div>
        <p className="export-status">{exportStore.statusMessage}</p>
      </InspectorSection>

      <InspectorSection title="Metadata">
        <div className="metadata-buttons">
          {METADATA_POLICIES.map((policy) => (
            <button
              className={exportStore.outputRules.metadataPolicy === policy.id ? "active" : ""}
              key={policy.id}
              type="button"
              onClick={() => exportStore.setMetadataPolicy(policy.id)}
            >
              {policy.label}
            </button>
          ))}
        </div>
        {exportStore.outputRules.metadataPolicy === "rewrite-description" && (
          <label>
            Description
            <textarea
              value={exportStore.outputRules.description}
              onChange={(event) => exportStore.setDescription(event.currentTarget.value)}
              placeholder="Custom image description"
            />
          </label>
        )}
        <div className="collision-note">
          {metadataCopy(exportStore.outputRules.metadataPolicy)}
        </div>
      </InspectorSection>

      <button
        className="export-button"
        type="button"
        disabled={!canExport}
        onClick={handleBatchExport}
      >
        Export
      </button>
      {exportNotice && (
        <div
          className={`export-toast ${
            exportNotice.startsWith("Export failed") ? "error" : "success"
          }`}
          role="status"
        >
          {exportNotice}
        </div>
      )}
      {exportStore.isExporting && (
        <div className="export-overlay" role="status" aria-live="polite">
          <div className="export-spinner" />
          <strong>Exporting images...</strong>
          <span>{exportStore.statusMessage}</span>
          <progress aria-label="Export progress" max={Math.max(1, exportStore.total)} value={exportStore.results.length} />
          <span>{exportStore.results.length} / {exportStore.total} · {Math.round(progressPercent)}%</span>
          <button type="button" onClick={handleCancelExport}>
            Cancel
          </button>
        </div>
      )}
    </aside>
  );
}

const BORDER_RATIOS = ["1:1", "2:1", "1:2", "16:9", "9:16", "4:3", "3:4"];

function CanvasBorderControls({ border, onChange }: {
  border: CanvasBorder;
  onChange: (border: CanvasBorder) => void;
}) {
  const ratio = `${border.ratioWidth}:${border.ratioHeight}`;
  const [custom, setCustom] = useState(false);
  const update = (value: Partial<CanvasBorder>) => onChange({ ...border, ...value });
  return <>
    <label className="border-enable">
      <input type="checkbox" checked={border.enabled}
        onChange={(event) => update({ enabled: event.target.checked })} />
      Enable Border
    </label>
    {border.enabled && <>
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
    </>}
  </>;
}

function isTauriRuntime(): boolean {
  return "__TAURI_INTERNALS__" in window;
}

function metadataCopy(policy: MetadataPolicy): string {
  switch (policy) {
    case "rewrite-description":
      return "Writes a new description where supported.";
    case "preserve":
      return "Preserves metadata where possible.";
    default:
      return "Clears prompt-like description fields when possible.";
  }
}

function previewOutputName(
  asset: ImageAsset | null,
  namingRule: NamingRule,
  customPrefix: string,
): string {
  const extension = asset?.extension ?? "jpg";
  const filename = asset ? basename(asset.path) : "image.jpg";
  const dotIndex = filename.lastIndexOf(".");
  const stem = dotIndex <= 0 ? filename : filename.slice(0, dotIndex);
  const index = "001";
  const prefix = sanitizePrefix(customPrefix);

  switch (namingRule) {
    case "watermark-name":
      return `watermark_${stem}.${extension}`;
    case "watermark-index":
      return `watermark_${index}.${extension}`;
    case "custom-prefix-index":
      return `${prefix}_${index}.${extension}`;
    default:
      return `${stem}_watermark.${extension}`;
  }
}

function sanitizePrefix(prefix: string): string {
  const trimmed = prefix.trim();
  if (!trimmed) return "watermark";

  return Array.from(trimmed)
    .map((character) =>
      /[A-Za-z0-9_@-]/.test(character) ? character : "_",
    )
    .join("");
}

function InspectorSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="inspector-section">
      <div className="section-title">
        <span>{title}</span>
      </div>
      {children}
    </section>
  );
}
