import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { centered, collageArea, collageLayout, imagePlacement, paintCollage, type Crop } from "../lib/collage";
import { getPreviewDataUrl } from "../lib/ipc";
import { collageTemplateSettings, readCollageTemplates } from "../stores/collageTemplates";
import { useLibraryStore } from "../stores/libraryStore";
import type { ImageAsset } from "../types/image";
import { CollageControls } from "./CollageControls";
import { ImportPane } from "./ImportPane";

const folderKey = "markc.collage.export-folder";
type Loaded = { image: HTMLImageElement } | { error: string };

async function loadPhoto(asset: ImageAsset): Promise<Loaded> {
  try {
    const image = new Image();
    image.src = asset.previewSrc ?? await getPreviewDataUrl(asset.path);
    await image.decode();
    return { image };
  } catch {
    return { error: `Could not read ${asset.filename}.` };
  }
}

function lastFolder() {
  try {
    return localStorage.getItem(folderKey) ?? "";
  } catch {
    return "";
  }
}

export function CollageWorkspace({ active, modeControl, watermarkImages }: {
  active: boolean;
  modeControl: ReactNode;
  watermarkImages: ImageAsset[];
}) {
  const library = useLibraryStore(true);
  const { assets } = library;
  const [initialTemplates] = useState(readCollageTemplates);
  const [settings, setSettings] = useState(() => collageTemplateSettings(initialTemplates, initialTemplates.defaultId));
  const [crops, setCrops] = useState<Record<string, Crop>>({});
  const cache = useRef(new Map<ImageAsset, Promise<Loaded>>());
  const [loaded, setLoaded] = useState(new Map<ImageAsset, Loaded>());
  const [folder, setFolder] = useState(lastFolder);
  const [filename, setFilename] = useState("Collage");
  const [exporting, setExporting] = useState(false);
  const exportLock = useRef(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<{ id: string; pointerId: number; x: number; y: number; crop: Crop; travel: Crop } | null>(null);

  useEffect(() => {
    let current = true;
    const keep = new Set(assets);
    for (const asset of cache.current.keys()) {
      if (!keep.has(asset)) cache.current.delete(asset);
    }
    setLoaded((previous) => new Map([...previous].filter(([asset]) => keep.has(asset))));
    for (const asset of assets) {
      let pending = cache.current.get(asset);
      if (!pending) {
        pending = loadPhoto(asset);
        cache.current.set(asset, pending);
      }
      void pending.then((photo) => {
        if (current) setLoaded((previous) => new Map(previous).set(asset, photo));
      });
    }
    setCrops((previous) => Object.fromEntries(assets.flatMap(({ id }) => previous[id] ? [[id, previous[id]]] : [])));
    return () => { current = false; };
  }, [assets]);

  useEffect(() => {
    if (!active || !stage.current) return;
    const observer = new ResizeObserver(([entry]) => {
      setViewport({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [active]);

  const { cells, layoutError } = useMemo(() => {
    try {
      const dimensions = assets.map((asset) => {
        const photo = loaded.get(asset);
        return photo && "image" in photo
          ? { width: photo.image.naturalWidth, height: photo.image.naturalHeight }
          : asset;
      });
      return { cells: collageLayout(settings, dimensions), layoutError: "" };
    } catch (error) {
      return { cells: [], layoutError: String(error instanceof Error ? error.message : error) };
    }
  }, [settings, assets, loaded]);
  const photos = useMemo(() => assets.map((asset) => {
    const result = loaded.get(asset);
    return {
      image: result && "image" in result ? result.image : undefined,
      error: result && "error" in result ? result.error : undefined,
      crop: crops[asset.id] ?? centered,
    };
  }), [assets, loaded, crops]);
  const thumbnails = useMemo(() => new Map(assets.flatMap((asset, index) => {
    const image = photos[index].image;
    return image ? [[asset.id, image.src]] : [];
  })), [assets, photos]);
  const imageError = photos.find((photo) => photo.error)?.error;
  const ready = photos.length > 0 && photos.every((photo) => photo.image);
  const displayScale = Math.min(viewport.width / settings.width, viewport.height / settings.height) * zoom;

  useEffect(() => {
    if (active && canvas.current && !layoutError && displayScale > 0) {
      paintCollage(canvas.current, settings, cells, photos, Math.min(2 * displayScale, 2400 / Math.max(settings.width, settings.height)));
    }
  }, [active, cells, displayScale, layoutError, photos, settings]);

  const guide = !layoutError && settings.areaMode === "centered" ? collageArea(settings) : null;

  async function chooseFolder() {
    const path = await open({ directory: true, defaultPath: folder || undefined });
    if (typeof path !== "string") return null;
    setFolder(path);
    try {
      localStorage.setItem(folderKey, path);
    } catch {
      // The chosen folder is still available for the current session.
    }
    return path;
  }

  async function exportCollage() {
    if (!ready || layoutError || exportLock.current) return;
    exportLock.current = true;
    setExporting(true);
    setMessage(null);
    const output = document.createElement("canvas");
    try {
      const destination = folder || await chooseFolder();
      if (!destination) return;
      // Give the exporting state a chance to paint before full-resolution drawing.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      paintCollage(output, settings, cells, photos, 1);
      const mime = `image/${settings.format}`;
      const blob = await new Promise<Blob>((resolve, reject) => {
        output.toBlob((result) => result?.type === mime ? resolve(result) : reject(new Error("Could not encode the collage.")),
          mime, settings.quality / 100);
      });
      const header = new TextEncoder().encode(JSON.stringify({
        folder: destination,
        filename: filename.trim(),
        format: settings.format,
      }) + "\n");
      const data = new Uint8Array(header.length + blob.size);
      data.set(header);
      data.set(new Uint8Array(await blob.arrayBuffer()), header.length);
      await invoke<string>("save_collage", data);
      setMessage({ type: "success", text: "Export complete: 1 succeeded, 0 failed." });
    } catch (error) {
      setMessage({ type: "error", text: `Export failed: ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      output.width = output.height = 1;
      exportLock.current = false;
      setExporting(false);
    }
  }

  function startCrop(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) * settings.width / rect.width;
    const y = (event.clientY - rect.top) * settings.height / rect.height;
    const index = cells.findIndex((cell) =>
      x >= cell.x && x < cell.x + cell.width && y >= cell.y && y < cell.y + cell.height);
    if (index < 0) return;
    const { id } = assets[index];
    library.setSelectedId(id);
    const { image, crop } = photos[index];
    if (!image || settings.fit !== "cover") return;
    const cell = cells[index];
    const size = imagePlacement(image, cell, settings.fit);
    pointer.current = {
      id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, crop,
      travel: { x: (size.width - cell.width) * rect.width / settings.width,
        y: (size.height - cell.height) * rect.height / settings.height },
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveCrop(event: PointerEvent<HTMLCanvasElement>) {
    const drag = pointer.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const adjust = (position: number, distance: number, travel: number) =>
      travel > 0.01 ? Math.max(0, Math.min(1, position - distance / travel)) : position;
    setCrops((previous) => ({
      ...previous,
      [drag.id]: { x: adjust(drag.crop.x, event.clientX - drag.x, drag.travel.x),
        y: adjust(drag.crop.y, event.clientY - drag.y, drag.travel.y) },
    }));
  }

  function resetCrop() {
    const id = library.selectedId;
    if (!id) return;
    setCrops((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
  }

  return (
    <div className="app-shell" hidden={!active}>
      {active && <>
        <ImportPane
          library={library} exportResults={[]} reorder modeControl={modeControl} thumbnails={thumbnails}
          reuseImages={assets.length === 0 && watermarkImages.length > 0
            ? () => library.addImportResult({ accepted: watermarkImages, skipped: [] })
            : undefined}
        />
        <main className="preview-pane">
          <header className="preview-toolbar">
            <div><strong>Preview</strong><span>{assets.length} photos</span></div>
            <div className="preview-actions">
              <button type="button" onClick={() => setZoom(1)}>Fit</button>
              <label className="collage-zoom">Zoom <input type="range" min={0.25} max={3} step={0.05} value={zoom}
                onChange={(event) => setZoom(event.target.valueAsNumber)} /></label>
              <button type="button" disabled={!library.selectedId || !crops[library.selectedId] || settings.fit !== "cover"}
                onClick={resetCrop}>Reset Crop</button>
            </div>
          </header>
          <div ref={stage} className={`preview-stage collage-stage ${zoom > 1 ? "pan-enabled" : ""}`}>
            {layoutError || assets.length === 0 ? (
              <p role="status">{layoutError || "Import photos to start a collage."}</p>
            ) : (
              <div className="collage-preview-frame">
                <canvas ref={canvas} aria-label="Collage preview"
                  style={{ width: settings.width * displayScale, height: settings.height * displayScale }}
                  onPointerDown={startCrop} onPointerMove={moveCrop}
                  onLostPointerCapture={() => { pointer.current = null; }} />
                {guide && <div className="collage-area-guide" aria-hidden="true" style={{
                  left: guide.x * displayScale,
                  top: guide.y * displayScale,
                  width: guide.width * displayScale,
                  height: guide.height * displayScale,
                }} />}
              </div>
            )}
          </div>
          <footer className="preview-status" role="status">
            {imageError ?? (!ready && assets.length ? "Loading photos…" : `${settings.width} × ${settings.height} px`)}
          </footer>
        </main>
      </>}
      <CollageControls initialTemplates={initialTemplates} settings={settings} onSettings={setSettings} count={assets.length}
        folder={folder} onFolder={() => void chooseFolder().catch((error) => setMessage({ type: "error", text: String(error) }))}
        filename={filename} onFilename={setFilename}
        canExport={ready && !layoutError && Boolean(filename.trim())}
        exporting={exporting} onExport={() => void exportCollage()} message={message} />
    </div>
  );
}
