import type { WatermarkDraft } from "../types/watermark";

export function resolvedWatermarkSize(watermark: WatermarkDraft, imageHeight: number): number {
  const relative = watermark.fontSizeMode === "relative" || watermark.fontSizePx <= 0;
  const size = relative ? imageHeight * watermark.fontSizePercent / 100 : watermark.fontSizePx;
  return Math.max(watermark.fontSizeMode === "relative" ? 1 : 8, Math.min(Math.max(imageHeight, 8), size));
}
