import { open } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef, useState } from "react";
import { basename } from "../lib/format";
import { cancelBatchExport, exportBatch } from "../lib/ipc";
import type { ExportStore } from "../stores/exportStore";
import type { LibraryStore } from "../stores/libraryStore";
import type { BatchExportProgress, ExportMode } from "../types/export";
import type { ImageAsset } from "../types/image";
import type { MetadataPolicy, NamingRule } from "../types/output";
import type { WatermarkLayer } from "../types/watermark";
import { InspectorSection } from "./InspectorSection";

const METADATA_POLICIES: Array<{ id: MetadataPolicy; label: string }> = [
  { id: "clear-description", label: "Clear" },
  { id: "rewrite-description", label: "Rewrite" },
  { id: "preserve", label: "Preserve" },
];

type Props = {
  mode: ExportMode;
  exportStore: ExportStore;
  library: LibraryStore;
  watermarks?: WatermarkLayer[];
  selectedWatermarkText?: string;
};

export function BatchExportControls({
  mode, exportStore, library, watermarks = [], selectedWatermarkText = "",
}: Props) {
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const realAssets = library.assets.filter((item) => !item.previewSrc);
  const asset = library.selectedAsset?.previewSrc ? realAssets[0] ?? library.selectedAsset : library.selectedAsset;
  const itemIndex = Math.max(1, realAssets.findIndex((item) => item.id === asset?.id) + 1);
  const outputRules = mode === "watermark" && watermarks.length === 1
    ? { ...exportStore.outputRules, customPrefix: watermarks[0].text }
    : exportStore.outputRules;
  const outputName = previewOutputName(asset, outputRules.namingRule, outputRules.customPrefix, mode, itemIndex);
  const namingRules: Array<{ id: NamingRule; label: string }> = [
    { id: "name-watermark", label: `{name}_${mode}.{ext}` },
    { id: "watermark-name", label: `${mode}_{name}.{ext}` },
    { id: "watermark-index", label: `${mode}_{index}.{ext}` },
    { id: "custom-prefix-index", label: "Custom prefix + sequence" },
  ];

  const canExport = realAssets.length > 0 && !exportStore.isExporting &&
    (mode === "border" || watermarks.some((item) => item.visible && item.text.trim().length > 0));
  const changeSignature = JSON.stringify({ assetId: asset?.id, count: realAssets.length, outputRules, watermarks });
  useEffect(() => setExportNotice(null), [changeSignature]);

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
    return () => { isMounted = false; unlisten?.(); };
  }, []);

  async function chooseOutputFolder() {
    const selection = await open({ directory: true, multiple: false });
    if (typeof selection === "string") exportStore.setOutputFolder(selection);
  }

  async function handleBatchExport() {
    if (!canExport) return;
    setExportNotice(null);
    exportStore.startExport(realAssets.length);
    try {
      const result = await exportBatch({
        mode,
        outputRules,
        sourcePaths: realAssets.map((item) => item.path),
        watermarks: mode === "watermark" ? watermarks : [],
      });
      exportStore.finishExport(result.results);
      setExportNotice(`Export complete: ${result.completed} succeeded, ${result.failed} failed.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      exportStore.failExport(message);
      setExportNotice(`Export failed: ${message}`);
    }
  }

  async function handleCancelExport() {
    await cancelBatchExport();
    exportStore.markCancelling();
  }

  return (
    <>
      <InspectorSection title="Export">
        <label>
          Output folder
          <span className="folder-row">
            <input
              value={exportStore.outputRules.outputFolder ?? `Default: ${mode === "border" ? "Border" : "Watermark"} export beside each source`}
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
            {namingRules.map((rule) => (
              <option key={rule.id} value={rule.id}>
                {rule.label}
              </option>
            ))}
          </select>
        </label>
        {exportStore.outputRules.namingRule === "custom-prefix-index" && (
          <label>
            Prefix
            <span className={mode === "watermark" ? "folder-row" : undefined}>
              <input
                value={exportStore.outputRules.customPrefix}
                onChange={(event) => exportStore.setCustomPrefix(event.currentTarget.value)}
              />
              {mode === "watermark" && (
                <button type="button" onClick={() => exportStore.setCustomPrefix(selectedWatermarkText)}
                  disabled={exportStore.isExporting}>Use selected</button>
              )}
            </span>
          </label>
        )}
        <label>
          Preview
          <input value={outputName} readOnly />
        </label>
        <div className="collision-note">Existing files get -2, -3, ...</div>
        {mode === "border" && (
          <div className="border-export-metadata">
            <div className="section-title">Metadata</div>
            <MetadataControls exportStore={exportStore} />
          </div>
        )}
        <div className="progress-track" role="progressbar" aria-label="Batch export progress"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPercent)}>
          <span style={{ width: `${progressPercent}%` }} />
        </div>
        <p className="export-status">{exportStore.statusMessage}</p>
      </InspectorSection>

      {mode === "watermark" && (
        <InspectorSection title="Metadata"><MetadataControls exportStore={exportStore} /></InspectorSection>
      )}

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
    </>
  );
}

function MetadataControls({ exportStore }: { exportStore: ExportStore }) {
  return (
    <>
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
    </>
  );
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
  mode: ExportMode,
  itemIndex: number,
): string {
  const filename = asset ? basename(asset.path) : "image.jpg";
  const dotIndex = filename.lastIndexOf(".");
  const stem = dotIndex <= 0 ? filename : filename.slice(0, dotIndex);
  const extension = dotIndex > 0 ? filename.slice(dotIndex + 1) : asset?.extension ?? "jpg";
  const index = String(itemIndex).padStart(3, "0");
  const prefix = sanitizePrefix(customPrefix, mode);

  switch (namingRule) {
    case "watermark-name":
      return `${mode}_${stem}.${extension}`;
    case "watermark-index":
      return `${mode}_${index}.${extension}`;
    case "custom-prefix-index":
      return `${prefix}_${index}.${extension}`;
    default:
      return `${stem}_${mode}.${extension}`;
  }
}

function sanitizePrefix(prefix: string, fallback: string): string {
  const trimmed = prefix.trim();
  if (!trimmed) return fallback;

  return Array.from(trimmed)
    .map((character) =>
      /[A-Za-z0-9_@-]/.test(character) ? character : "_",
    )
    .join("");
}
