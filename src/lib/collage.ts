export const ratios = ["2:1", "1:1", "4:3", "3:4", "16:9", "9:16", "1:2"];

export type CollageSettings = {
  rows: number;
  align: "left" | "center" | "right";
  columnGap: number;
  rowGap: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
  areaMode: "margins" | "centered";
  areaRatio: string;
  areaSize: number;
  background: string;
  width: number;
  height: number;
  canvasRatio: string;
  cellRatio: string;
  fit: "cover" | "contain";
  format: "jpeg" | "png";
  quality: number;
};

export const defaultCollage: CollageSettings = {
  rows: 2,
  align: "center",
  columnGap: 16,
  rowGap: 16,
  top: 2,
  right: 22,
  bottom: 2,
  left: 22,
  areaMode: "margins",
  areaRatio: "1:1",
  areaSize: 100,
  background: "#ffffff",
  width: 2560,
  height: 1280,
  canvasRatio: "2:1",
  cellRatio: "auto",
  fit: "contain",
  format: "jpeg",
  quality: 95,
};

export type Cell = { x: number; y: number; width: number; height: number };
export type Crop = { x: number; y: number };
export const centered = { x: 0.5, y: 0.5 };

export function parseRatio(value: string) {
  const match = /^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/.exec(value.trim());
  const ratio = match ? Number(match[1]) / Number(match[2]) : NaN;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
}

export function collageArea(settings: CollageSettings): Cell {
  const { width, height, top, right, bottom, left } = settings;
  if (settings.areaMode === "centered") {
    const ratio = parseRatio(settings.areaRatio);
    if (!ratio) throw new Error("Choose a valid layout area ratio.");
    const areaWidth = Math.min(width, height * ratio) * settings.areaSize / 100;
    const areaHeight = areaWidth / ratio;
    return {
      x: (width - areaWidth) / 2,
      y: (height - areaHeight) / 2,
      width: areaWidth,
      height: areaHeight,
    };
  }
  if (left + right >= 100 || top + bottom >= 100) {
    throw new Error("Opposite margins must add up to less than 100%.");
  }
  return {
    x: width * left / 100,
    y: height * top / 100,
    width: width * (1 - (left + right) / 100),
    height: height * (1 - (top + bottom) / 100),
  };
}

export function collageLayout(
  settings: CollageSettings,
  images: { width: number; height: number }[],
): Cell[] {
  const count = images.length;
  const { width, height, rows, rowGap, columnGap } = settings;
  const ratio = settings.cellRatio === "auto" ? null : parseRatio(settings.cellRatio);
  if (settings.cellRatio !== "auto" && !ratio) throw new Error("Choose a valid cell ratio.");
  if (width > 16384 || height > 16384 || width * height > 64_000_000) {
    throw new Error("Use dimensions up to 16,384 px per side and 64 megapixels.");
  }
  const area = collageArea(settings);
  if (!count) return [];

  const rowCount = Math.min(rows, count);
  const columns = Math.ceil(count / rowCount);
  const { width: areaWidth, height: areaHeight } = area;
  const rowSizes = Array.from({ length: rowCount }, (_, row) =>
    Math.floor(count / rowCount) + Number(row < count % rowCount),
  );
  const alignment = { left: 0, center: 0.5, right: 1 }[settings.align];

  if (settings.fit === "contain" && settings.cellRatio === "auto") {
    let index = 0;
    const rowRatios = rowSizes.map((size) => {
      const ratios = images.slice(index, index + size).map(({ width, height }) => width / height);
      index += size;
      return ratios;
    });
    const rowRatioSums = rowRatios.map((ratios) => ratios.reduce((sum, ratio) => sum + ratio, 0));
    const rowHeight = Math.min(
      (areaHeight - rowGap * (rowCount - 1)) / rowCount,
      ...rowRatioSums.map((sum, row) =>
        (areaWidth - columnGap * (rowSizes[row] - 1)) / sum,
      ),
    );
    if (!Number.isFinite(rowHeight) || rowHeight < 1) {
      throw new Error("The layout area and gaps leave too little room for the photos.");
    }
    const rowWidths = rowRatioSums.map((sum, row) =>
      sum * rowHeight + columnGap * (rowSizes[row] - 1),
    );
    const gridWidth = Math.max(...rowWidths);
    const gridHeight = rowHeight * rowCount + rowGap * (rowCount - 1);
    const left = area.x + (areaWidth - gridWidth) / 2;
    const top = area.y + (areaHeight - gridHeight) / 2;
    return rowRatios.flatMap((ratios, row) => {
      let x = left + (gridWidth - rowWidths[row]) * alignment;
      const y = top + row * (rowHeight + rowGap);
      return ratios.map((ratio) => {
        const width = ratio * rowHeight;
        const cell = { x, y, width, height: rowHeight };
        x += width + columnGap;
        return cell;
      });
    });
  }

  let cellWidth = (areaWidth - columnGap * (columns - 1)) / columns;
  let cellHeight = (areaHeight - rowGap * (rowCount - 1)) / rowCount;
  if (ratio) {
    cellWidth = Math.min(cellWidth, cellHeight * ratio);
    cellHeight = cellWidth / ratio;
  }
  if (cellWidth < 1 || cellHeight < 1) {
    throw new Error("The layout area and gaps leave too little room for the photos.");
  }

  const gridWidth = columns * cellWidth + (columns - 1) * columnGap;
  const gridHeight = rowCount * cellHeight + (rowCount - 1) * rowGap;
  const x = area.x + (areaWidth - gridWidth) / 2;
  const y = area.y + (areaHeight - gridHeight) / 2;
  return rowSizes.flatMap((photos, row) => {
    const offset = (columns - photos) * (cellWidth + columnGap) * alignment;
    return Array.from({ length: photos }, (_, column) => ({
      x: x + offset + column * (cellWidth + columnGap),
      y: y + row * (cellHeight + rowGap),
      width: cellWidth,
      height: cellHeight,
    }));
  });
}

export function imagePlacement(image: HTMLImageElement, cell: Cell, fit: CollageSettings["fit"]) {
  const scale = (fit === "cover" ? Math.max : Math.min)(
    cell.width / image.naturalWidth,
    cell.height / image.naturalHeight,
  );
  return { width: image.naturalWidth * scale, height: image.naturalHeight * scale };
}

export function paintCollage(
  canvas: HTMLCanvasElement,
  settings: CollageSettings,
  cells: Cell[],
  photos: { image?: HTMLImageElement; crop: Crop }[],
  scale: number,
) {
  canvas.width = Math.max(1, Math.round(settings.width * scale));
  canvas.height = Math.max(1, Math.round(settings.height * scale));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Could not create the collage canvas.");
  context.setTransform(canvas.width / settings.width, 0, 0, canvas.height / settings.height, 0, 0);
  context.fillStyle = settings.background;
  context.fillRect(0, 0, settings.width, settings.height);
  context.imageSmoothingQuality = "high";
  cells.forEach((cell, index) => {
    const { image, crop } = photos[index];
    if (!image) return;
    const size = imagePlacement(image, cell, settings.fit);
    const position = settings.fit === "cover" ? crop : centered;
    context.save();
    context.beginPath();
    context.rect(cell.x, cell.y, cell.width, cell.height);
    context.clip();
    context.drawImage(
      image,
      cell.x + (cell.width - size.width) * position.x,
      cell.y + (cell.height - size.height) * position.y,
      size.width,
      size.height,
    );
    context.restore();
  });
}
