import { useMemo, useRef, useState } from "react";
import { basename } from "../lib/format";
import type { BatchExportItemResult, BatchExportProgress } from "../types/export";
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

const DEFAULT_OUTPUT_RULES: OutputRules = {
  outputFolder: null,
  namingRule: "name-watermark",
  customPrefix: "watermark",
  metadataPolicy: "clear-description",
  description: "",
  canvasBorder: defaultCanvasBorder,
};
const STORAGE_KEY = "watermark.outputRules.v1";

export function useExportStore(): ExportStore {
  const [outputRules, setOutputRules] = useState<OutputRules>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DEFAULT_OUTPUT_RULES;
      const saved = JSON.parse(raw);
      return { ...DEFAULT_OUTPUT_RULES, ...saved, canvasBorder: normalizeCanvasBorder(saved?.canvasBorder) };
    } catch {
      return DEFAULT_OUTPUT_RULES;
    }
  });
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
      setOutputRules((current) => persistOutputRules({ ...current, outputFolder })),
    setNamingRule: (namingRule) =>
      setOutputRules((current) => persistOutputRules({ ...current, namingRule })),
    setCustomPrefix: (customPrefix) =>
      setOutputRules((current) => persistOutputRules({ ...current, customPrefix })),
    setMetadataPolicy: (metadataPolicy) =>
      setOutputRules((current) => persistOutputRules({ ...current, metadataPolicy })),
    setDescription: (description) =>
      setOutputRules((current) => persistOutputRules({ ...current, description })),
    setCanvasBorder: (canvasBorder) =>
      setOutputRules((current) => persistOutputRules({ ...current, canvasBorder })),
    applyOutputRules: (outputRules) => setOutputRules(persistOutputRules({
      ...outputRules,
      canvasBorder: normalizeCanvasBorder(outputRules.canvasBorder),
    })),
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
      if (!exporting.current) return;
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

function persistOutputRules(outputRules: OutputRules): OutputRules {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(outputRules));
  return outputRules;
}
