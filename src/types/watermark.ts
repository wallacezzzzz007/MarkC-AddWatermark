export type WatermarkAnchor =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center-left"
  | "center"
  | "center-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right"
  | "custom";

export type WatermarkSizeMode = "fixed" | "relative";

export type WatermarkDraft = {
  text: string;
  fontFamily: string;
  thicknessPercent: number;
  color: string;
  opacity: number;
  fontSizeMode: WatermarkSizeMode;
  fontSizePx: number;
  fontSizePercent: number;
  rotationDegrees: number;
  x: number;
  y: number;
  anchor: WatermarkAnchor;
};

export type WatermarkLayer = WatermarkDraft & {
  id: string;
  name: string;
  visible: boolean;
};
