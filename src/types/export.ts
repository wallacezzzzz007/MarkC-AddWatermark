import type { WatermarkDraft, WatermarkLayer } from "./watermark";
import type { OutputRules } from "./output";

export type ExportMode = "watermark" | "border";

export type ExportSelectedRequest = {
  mode?: ExportMode;
  sourcePath: string;
  watermark?: WatermarkDraft;
  watermarks?: WatermarkLayer[];
  outputRules?: OutputRules;
  index?: number;
};

export type ExportResult = {
  sourcePath?: string;
  outputPath: string;
  width: number;
  height: number;
};

export type BatchExportRequest = {
  mode?: ExportMode;
  sourcePaths: string[];
  watermark?: WatermarkDraft;
  watermarks: WatermarkLayer[];
  outputRules: OutputRules;
};

export type BatchExportItemResult = {
  sourcePath: string;
  outputPath?: string;
  width?: number;
  height?: number;
  success: boolean;
  error?: string;
};

export type BatchExportResult = {
  completed: number;
  failed: number;
  results: BatchExportItemResult[];
};

export type BatchExportProgress = {
  mode: ExportMode;
  completed: number;
  total: number;
  currentPath?: string;
  latest?: BatchExportItemResult;
};
