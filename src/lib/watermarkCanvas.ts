export type CanvasBorder = {
  enabled: boolean;
  ratioWidth: number;
  ratioHeight: number;
  color: string;
  alignment: "start" | "center" | "end";
};

export const defaultCanvasBorder: CanvasBorder = {
  enabled: false,
  ratioWidth: 2,
  ratioHeight: 1,
  color: "#ffffff",
  alignment: "center",
};

export function normalizeCanvasBorder(value?: Partial<CanvasBorder>): CanvasBorder {
  return {
    ...defaultCanvasBorder,
    ...value,
  };
}

export function watermarkCanvas(width: number, height: number, border: CanvasBorder) {
  let canvasWidth = width;
  let canvasHeight = height;
  if (border.enabled) {
    const { ratioWidth, ratioHeight } = border;
    if (width * ratioHeight < height * ratioWidth) {
      canvasWidth = Math.ceil(height * ratioWidth / ratioHeight);
    } else {
      canvasHeight = Math.ceil(width * ratioHeight / ratioWidth);
    }
  }
  const alignment = { start: 0, center: 0.5, end: 1 }[border.alignment];
  return {
    width: canvasWidth,
    height: canvasHeight,
    x: Math.floor((canvasWidth - width) * alignment),
    y: Math.floor((canvasHeight - height) * alignment),
  };
}
