import { useEffect, useMemo, useRef, useState } from "react";
import { basename } from "../lib/format";
import type { BatchExportItemResult, BatchExportProgress, ExportMode } from "../types/export";
import { defaultCanvasBorder, normalizeCanvasBorder, type CanvasBorder } from "../lib/watermarkCanvas";
import type { NamingRule, OutputRules } from "../types/output";

export type ExportStore = {
  outputRules: OutputRules;
  isExporting: boolean;
  results: BatchExportItemResult[];
  completed: number;
  failed: number;
  statusMessage: string;
  setOutputFolder: (outputFolder: string | null) => void;
  setNamingRule: (namingRule: NamingRule) => void;
  setCustomPrefix: (customPrefix: string) => void;
  setMetadataPolicy: (metadataPolicy: OutputRules["metadataPolicy"]) => void;
  setCanvasBorder: (canvasBorder: CanvasBorder) => void;
  setDescription: (description: string) => void;
  applyOutputRules: (outputRules: OutputRules) => void;
  startExport: (total: number) => void;
  finishExport: (results: BatchExportItemResult[]) => void;
  failExport: (message: string) => void;
  markCancelling: () => void;
  recordProgress: (progress: BatchExportProgress) => void;
  total: number;
  clearResults: () => void;
};

export const WATERMARK_OUTPUT_KEY = "watermark.outputRules.v1";
const BORDER_OUTPUT_KEY = "border.outputRules.v1";

export function normalizeOutputRules(mode: ExportMode, saved?: Partial<OutputRules>): OutputRules {
  return {
    outputFolder: null,
    namingRule: "name-watermark",
    metadataPolicy: "clear-description",
    description: "",
    ...saved,
    customPrefix: saved?.customPrefix ?? mode,
    canvasBorder: {
      ...(mode === "border" ? normalizeCanvasBorder(saved?.canvasBorder) : defaultCanvasBorder),
      enabled: mode === "border",
    },
  };
}

export function migrateBorderOutputRules(saved: Partial<OutputRules>): OutputRules {
  return normalizeOutputRules("border", {
    ...saved,
    customPrefix: saved.namingRule === "custom-prefix-index" ? saved.customPrefix : "border",
  });
}

export function useExportStore(mode: ExportMode = "watermark", initialRules?: OutputRules): ExportStore {
  const storageKey = mode === "border" ? BORDER_OUTPUT_KEY : WATERMARK_OUTPUT_KEY;
  const [outputRules, setOutputRules] = useState<OutputRules>(() => {
    if (initialRules) return normalizeOutputRules(mode, initialRules);
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return normalizeOutputRules(mode, JSON.parse(raw));
      if (mode === "border") {
        const legacy = JSON.parse(localStorage.getItem(WATERMARK_OUTPUT_KEY) ?? "null");
        if (legacy?.canvasBorder?.enabled) return migrateBorderOutputRules(legacy);
      }
    } catch {
      // Fall back to the workspace defaults.
    }
    return normalizeOutputRules(mode);
  });

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(outputRules));
  }, [storageKey, outputRules]);

  const [isExporting, setExporting] = useState(false);
  const [total, setTotal] = useState(0);
  const exporting = useRef(false);
  const cancelling = useRef(false);
  const [results, setResults] = useState<BatchExportItemResult[]>([]);
  const [statusMessage, setStatusMessage] = useState("Ready to export imported images");

  const completed = useMemo(
    () => results.filter((result) => result.success).length,
    [results],
  );
  const failed = Math.max(0, results.length - completed);

  return {
    outputRules,
    isExporting,
    results,
    completed,
    failed,
    statusMessage,
    total,
    setOutputFolder: (outputFolder) =>
      setOutputRules((current) => ({ ...current, outputFolder })),
    setNamingRule: (namingRule) =>
      setOutputRules((current) => ({ ...current, namingRule })),
    setCustomPrefix: (customPrefix) =>
      setOutputRules((current) => ({ ...current, customPrefix })),
    setMetadataPolicy: (metadataPolicy) =>
      setOutputRules((current) => ({ ...current, metadataPolicy })),
    setDescription: (description) =>
      setOutputRules((current) => ({ ...current, description })),
    setCanvasBorder: (canvasBorder) =>
      setOutputRules((current) => normalizeOutputRules(mode, { ...current, canvasBorder })),
    applyOutputRules: (outputRules) => setOutputRules(normalizeOutputRules(mode, outputRules)),
    startExport: (total) => {
      exporting.current = true;
      cancelling.current = false;
      setTotal(total);
      setExporting(true);
      setResults([]);
      setStatusMessage(`Exporting 0 of ${total}`);
    },
    finishExport: (nextResults) => {
      exporting.current = false;
      const nextCompleted = nextResults.filter((result) => result.success).length;
      const nextFailed = nextResults.length - nextCompleted;
      setExporting(false);
      setResults(nextResults);
      setStatusMessage(`Exported ${nextCompleted} images, ${nextFailed} failed`);
    },
    failExport: (message) => {
      exporting.current = false;
      setExporting(false);
      setStatusMessage(message);
    },
    markCancelling: () => {
      cancelling.current = true;
      setStatusMessage("Cancelling after the current image...");
    },
    recordProgress: (progress) => {
      if (!exporting.current || progress.mode !== mode) return;
      const { latest, completed, total, currentPath } = progress;
      if (latest) {
        setResults((current) => [...current.filter((item) => item.sourcePath !== latest.sourcePath), latest]);
      }
      if (!cancelling.current) {
        setStatusMessage(latest
          ? `Processed ${completed} of ${total} images`
          : `Processing ${completed + 1} of ${total}${currentPath ? ` · ${basename(currentPath)}` : ""}`);
      }
    },
    clearResults: () => {
      setTotal(0);
      setResults([]);
      setStatusMessage("Ready to export imported images");
    },
  };
}
