import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { resolvedWatermarkSize } from "../lib/watermarkSize";
import { watermarkCanvas, type CanvasBorder } from "../lib/watermarkCanvas";
import { formatBytes } from "../lib/format";
import { getPreviewDataUrl, renderWatermarkPatches, type WatermarkPreviewPatch } from "../lib/ipc";
import type { EditorStore } from "../stores/editorStore";
import type { ImageAsset } from "../types/image";
import type { WatermarkLayer } from "../types/watermark";

type PreviewPaneProps = {
  asset: ImageAsset | null;
  border: CanvasBorder;
  editor?: EditorStore;
  isImporting: boolean;
};

type RenderedPatch = WatermarkPreviewPatch & { anchorX: number; anchorY: number };
type CachedPatch = { signature: string; patch: RenderedPatch | null };

export function PreviewPane({ asset, editor, isImporting, border }: PreviewPaneProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const overlayRefs = useRef(new Map<string, HTMLButtonElement>());
  const dragRafRef = useRef<number | null>(null);
  const draggingLayerRef = useRef<string | null>(null);
  const zoomFocusRef = useRef(false);
  const pendingPositionRef = useRef<{ x: number; y: number } | null>(null);
  const activeGuidesRef = useRef({ horizontal: false, vertical: false });
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [previewSrc, setPreviewSrc] = useState<string | null>(asset?.previewSrc ?? null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [activeGuides, setActiveGuides] = useState({ horizontal: false, vertical: false });
  const [manualZoomPercent, setManualZoomPercent] = useState<number | null>(null);
  const [showWatermark, setShowWatermark] = useState(true);
  const visibleWatermarks = (editor?.watermarks ?? []).filter(
    (watermark) => watermark.visible && watermark.text.trim().length > 0,
  );
  const nativePreview = "__TAURI_INTERNALS__" in window && Boolean(editor && asset && !asset.previewSrc);
  const renderSignature = JSON.stringify(visibleWatermarks);
  const [rendered, setRendered] = useState<{
    assetId: string;
    signature: string;
    patches: Map<string, RenderedPatch>;
  }>();
  const [renderError, setRenderError] = useState<string>();
  const patchCache = useRef(new Map<string, CachedPatch>());
  const renderQueue = useRef(Promise.resolve());
  const patches = rendered?.assetId === asset?.id ? rendered?.patches : undefined;
  const updatingPreview = nativePreview && showWatermark && visibleWatermarks.length > 0
    && (rendered?.assetId !== asset?.id || rendered?.signature !== renderSignature);

  useEffect(() => {
    setRenderError(undefined);
    if (!asset || !nativePreview || !showWatermark) return;
    let current = true;
    const layers: WatermarkLayer[] = JSON.parse(renderSignature);
    const timeout = window.setTimeout(() => {
      renderQueue.current = renderQueue.current.then(async () => {
        if (!current) return;
        const cache = patchCache.current;
        const ids = new Set(layers.map((layer) => layer.id));
        for (const id of cache.keys()) {
          if (!ids.has(id)) cache.delete(id);
        }
        const entries = layers.map((layer) => ({
          layer,
          signature: JSON.stringify([asset.width, asset.height, layer]),
        }));
        const missing = entries.filter(({ layer, signature }) => cache.get(layer.id)?.signature !== signature);
        if (missing.length > 0) {
          const result = await renderWatermarkPatches(
            asset.width,
            asset.height,
            missing.map(({ layer }) => layer),
          );
          result.forEach((patch, index) => {
            const { layer, signature } = missing[index];
            cache.set(layer.id, {
              signature,
              patch: patch ? { ...patch, anchorX: layer.x, anchorY: layer.y } : null,
            });
          });
        }
        if (!current) return;
        const patches = new Map<string, RenderedPatch>();
        for (const { layer, signature } of entries) {
          const cached = cache.get(layer.id);
          if (cached?.signature === signature && cached.patch) patches.set(layer.id, cached.patch);
        }
        setRendered({ assetId: asset.id, signature: renderSignature, patches });
      }).catch((error) => {
        if (current) setRenderError(String(error));
      });
    }, 55);
    return () => {
      current = false;
      window.clearTimeout(timeout);
    };
  }, [asset?.id, asset?.width, asset?.height, nativePreview, showWatermark, renderSignature]);

  const selectedWatermark = editor?.watermark;
  const watermarkText = visibleWatermarks.map((watermark) => watermark.text.trim()).join(" ");
  const canvas = asset ? watermarkCanvas(asset.width, asset.height, {
    ...border,
    enabled: border.enabled && showWatermark,
  }) : null;
  const fitPercent = canvas
    ? fitZoomPercent(canvas.width, canvas.height, stageSize.width, stageSize.height)
    : 100;
  const zoomPercent = manualZoomPercent ?? fitPercent;
  const frameSize = asset
    ? zoomSize(asset.width, asset.height, zoomPercent)
    : { width: 0, height: 0 };
  const previewScale = asset && asset.height > 0 ? frameSize.height / asset.height : 1;
  const canvasSize = canvas ? zoomSize(canvas.width, canvas.height, zoomPercent) : frameSize;
  const borderLeft = Math.floor((canvas?.x ?? 0) * zoomPercent / 100);
  const borderTop = Math.floor((canvas?.y ?? 0) * zoomPercent / 100);
  const borderRight = Math.max(0, canvasSize.width - frameSize.width - borderLeft);
  const borderBottom = Math.max(0, canvasSize.height - frameSize.height - borderTop);
  const canPan = canvasSize.width > stageSize.width || canvasSize.height > stageSize.height;

  useEffect(() => {
    let isCurrent = true;
    setPreviewError(null);

    if (!asset) {
      setPreviewSrc(null);
      return () => {
        isCurrent = false;
      };
    }

    if (asset.previewSrc) {
      setPreviewSrc(asset.previewSrc);
      return () => {
        isCurrent = false;
      };
    }

    setPreviewSrc(null);
    getPreviewDataUrl(asset.path)
      .then((dataUrl) => {
        if (isCurrent) setPreviewSrc(dataUrl);
      })
      .catch((error) => {
        if (!isCurrent) return;
        setPreviewError(error instanceof Error ? error.message : String(error));
      });

    return () => {
      isCurrent = false;
    };
  }, [asset?.id, asset?.path, asset?.previewSrc]);

  useEffect(() => {
    setManualZoomPercent(null);
  }, [asset?.id]);

  useLayoutEffect(() => {
    if (!zoomFocusRef.current) return;
    zoomFocusRef.current = false;
    centerStageOnWatermark(stageRef.current, frameRef.current, selectedWatermark?.x ?? 0.5, selectedWatermark?.y ?? 0.5);
  }, [frameSize.height, frameSize.width, selectedWatermark?.x, selectedWatermark?.y]);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const activeStage = stageRef.current;
    if (!activeStage) return;

    const observer = new ResizeObserver(([entry]) => {
      setStageSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });

    observer.observe(activeStage);
    const rect = activeStage.getBoundingClientRect();
    setStageSize({ width: rect.width, height: rect.height });

    return () => observer.disconnect();
  }, []);

  function handlePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    targetLayer: WatermarkLayer | undefined = selectedWatermark,
  ) {
    const activeFrame = frameRef.current;
    if (!activeFrame || !editor || !targetLayer) return;
    const frameElement = activeFrame;
    const currentEditor = editor;
    const activeLayer = targetLayer;

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    currentEditor.selectWatermark(activeLayer.id);
    draggingLayerRef.current = activeLayer.id;

    function updatePosition(clientX: number, clientY: number) {
      const rect = frameElement.getBoundingClientRect();
      const position = snapToCenter(
        (clientX - rect.left) / rect.width,
        (clientY - rect.top) / rect.height,
      );
      const rawX = position.x;
      const rawY = position.y;
      const nextGuides = { horizontal: position.snapY, vertical: position.snapX };
      if (
        activeGuidesRef.current.horizontal !== nextGuides.horizontal ||
        activeGuidesRef.current.vertical !== nextGuides.vertical
      ) {
        activeGuidesRef.current = nextGuides;
        setActiveGuides(nextGuides);
      }
      pendingPositionRef.current = {
        x: rawX,
        y: rawY,
      };

      const overlay = overlayRefs.current.get(activeLayer.id);
      if (overlay) {
        const patch = patches?.get(activeLayer.id);
        if (nativePreview && patch && asset) {
          overlay.style.left = `${(patch.x / asset.width + rawX - patch.anchorX) * 100}%`;
          overlay.style.top = `${(patch.y / asset.height + rawY - patch.anchorY) * 100}%`;
        } else {
          overlay.style.left = `${rawX * 100}%`;
          overlay.style.top = `${rawY * 100}%`;
          overlay.style.transform = overlayTransform(activeLayer.anchor, activeLayer.rotationDegrees);
        }
      }

      if (dragRafRef.current !== null) return;
      dragRafRef.current = window.requestAnimationFrame(() => {
        dragRafRef.current = null;
      });
    }

    updatePosition(event.clientX, event.clientY);

    function handlePointerMove(moveEvent: PointerEvent) {
      updatePosition(moveEvent.clientX, moveEvent.clientY);
    }

    function handlePointerUp() {
      const position = pendingPositionRef.current;
      if (position) {
        currentEditor.setWatermarkPosition(activeLayer.id, position.x, position.y);
      }
      pendingPositionRef.current = null;
      draggingLayerRef.current = null;
      activeGuidesRef.current = { horizontal: false, vertical: false };
      setActiveGuides(activeGuidesRef.current);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp, { once: true });
  }

  function handleFitZoom() {
    zoomFocusRef.current = false;
    setManualZoomPercent(null);
  }

  function handleZoomChange(value: number) {
    zoomFocusRef.current = true;
    setManualZoomPercent(value);
  }

  return (
    <main className="preview-pane" aria-label="Image preview">
      <div className="preview-toolbar">
        <div>
          <strong>Preview</strong>
          <span>{asset ? asset.filename : "No image selected"}</span>
        </div>
        <div className="preview-actions">
          <button
            type="button"
            className={manualZoomPercent === null ? "active" : ""}
            onClick={handleFitZoom}
            disabled={!asset}
          >
            Fit
          </button>
          <label className="zoom-control">
            <span>Zoom</span>
            <input
              aria-label="Preview zoom"
              disabled={!asset}
              max="200"
              min="10"
              step="1"
              type="range"
              value={Math.round(zoomPercent)}
              onChange={(event) => handleZoomChange(Number(event.currentTarget.value))}
            />
            <strong>{Math.round(zoomPercent)}%</strong>
          </label>
          <button
            type="button"
            className={!showWatermark ? "active" : ""}
            onClick={() => setShowWatermark((current) => !current)}
            disabled={!asset || (!watermarkText && !border.enabled)}
          >
            Before
          </button>
        </div>
      </div>

      <div className={`preview-stage ${canPan ? "pan-enabled" : ""}`} ref={stageRef}>
        {asset && previewSrc ? (
          <div
            className="watermark-canvas-frame"
            style={{
              width: canvasSize.width,
              height: canvasSize.height,
              borderColor: border.color,
              borderWidth: `${borderTop}px ${borderRight}px ${borderBottom}px ${borderLeft}px`,
            }}
          >
            <div
              className="image-frame"
              ref={frameRef}
              style={{
                height: `${frameSize.height}px`,
                width: `${frameSize.width}px`,
              }}
            >
              <img
                className="preview-image"
                src={previewSrc}
                alt={`Preview of ${asset.filename}`}
              />
              {visibleWatermarks.length > 0 && showWatermark && (
                <button
                  className="watermark-drag-surface"
                  type="button"
                  onPointerDown={handlePointerDown}
                  title="Click or drag to place selected watermark"
                />
              )}
              {activeGuides.vertical && showWatermark && <span className="alignment-guide vertical" />}
              {activeGuides.horizontal && showWatermark && <span className="alignment-guide horizontal" />}
              {showWatermark && visibleWatermarks.map((layer) => {
                const patch = patches?.get(layer.id);
                if (nativePreview && !patch) return null;
                const position = draggingLayerRef.current === layer.id ? pendingPositionRef.current : null;
                return (
                  <button
                    className={`watermark-live-overlay ${nativePreview ? "native-watermark-overlay" : ""} ${
                      layer.id === editor?.selectedWatermarkId ? "selected" : ""
                    }`}
                    key={layer.id}
                    ref={(element) => {
                      if (element) overlayRefs.current.set(layer.id, element);
                      else overlayRefs.current.delete(layer.id);
                    }}
                    style={nativePreview && patch ? {
                      left: `${(patch.x / asset.width + (position?.x ?? layer.x) - patch.anchorX) * 100}%`,
                      top: `${(patch.y / asset.height + (position?.y ?? layer.y) - patch.anchorY) * 100}%`,
                      width: `${patch.width / asset.width * 100}%`,
                      height: `${patch.height / asset.height * 100}%`,
                    } : {
                      color: layer.color,
                      contain: layer.thicknessPercent > 0 ? "layout style" : undefined,
                      fontFamily: fontStack(layer.fontFamily),
                      fontSize: `${resolvedWatermarkSize(layer, asset.height) * previewScale}px`,
                      WebkitTextStrokeWidth: `${2 * Math.min(16, resolvedWatermarkSize(layer, asset.height) * layer.thicknessPercent / 100) * previewScale}px`,
                      left: `${layer.x * 100}%`,
                      opacity: layer.opacity,
                      top: `${layer.y * 100}%`,
                      transform: overlayTransform(layer.anchor, layer.rotationDegrees),
                      transformOrigin: "center",
                    }}
                    aria-label={`Select ${layer.name}`}
                    title={`Select ${layer.name}`}
                    type="button"
                    onPointerDown={(event) => handlePointerDown(event, layer)}
                  >
                    {nativePreview && patch
                      ? <img src={patch.dataUrl} alt="" draggable={false} />
                      : layer.text.trim()}
                  </button>
                );
              })}
            </div>
          </div>
        ) : asset ? (
          <div className="empty-preview">
            <strong>{previewError ? "Preview unavailable" : "Loading preview..."}</strong>
            <span>
              {previewError ??
                "The original file is still ready for export while the preview loads."}
            </span>
          </div>
        ) : (
          <div className="empty-preview">
            <strong>{isImporting ? "Reading images..." : "Import images to begin"}</strong>
            <span>Use the left pane to add a file, several files, or one folder.</span>
          </div>
        )}
      </div>

      <div className="preview-status">
        {asset ? (
          <>
            <span>{asset.width} x {asset.height}</span>
            {canvas && border.enabled && showWatermark && <span>Output {canvas.width} × {canvas.height}</span>}
            <span>{asset.extension.toUpperCase()}</span>
            <span>{formatBytes(asset.byteSize)}</span>
            <span>{renderError && showWatermark ? `Preview failed: ${renderError}`
              : updatingPreview ? "Updating watermark preview…" : "Source read-only"}</span>
          </>
        ) : (
          <span>Waiting for import</span>
        )}
      </div>
    </main>
  );
}

function snapToCenter(
  x: number,
  y: number,
): { x: number; y: number; snapX: boolean; snapY: boolean } {
  const threshold = 0.015;
  const snapX = Math.abs(x - 0.5) <= threshold;
  const snapY = Math.abs(y - 0.5) <= threshold;

  return {
    x: snapX ? 0.5 : x,
    y: snapY ? 0.5 : y,
    snapX,
    snapY,
  };
}

function anchorTransform(anchor: string): string {
  switch (anchor) {
    case "bottom-left":
      return "translate(0, -100%)";
    case "bottom-right":
      return "translate(-100%, -100%)";
    case "bottom-center":
      return "translate(-50%, -100%)";
    case "top-left":
      return "translate(0, 0)";
    case "top-right":
      return "translate(-100%, 0)";
    case "top-center":
      return "translate(-50%, 0)";
    case "center-left":
      return "translate(0, -50%)";
    case "center-right":
      return "translate(-100%, -50%)";
    default:
      return "translate(-50%, -50%)";
  }
}

function overlayTransform(anchor: string, rotationDegrees: number): string {
  return `translate3d(0, 0, 0) ${anchorTransform(anchor)} rotate(${rotationDegrees}deg)`;
}

function fontStack(fontFamily: string): string {
  return `${JSON.stringify(fontFamily)}, Arial, "Helvetica Neue", Helvetica, sans-serif`;
}

function centerStageOnWatermark(
  stage: HTMLDivElement | null,
  frame: HTMLDivElement | null,
  x: number,
  y: number,
) {
  if (!stage || !frame) return;

  const frameRect = frame.getBoundingClientRect();
  const stageRect = stage.getBoundingClientRect();
  const targetX = stage.scrollLeft + frameRect.left - stageRect.left + x * frameRect.width;
  const targetY = stage.scrollTop + frameRect.top - stageRect.top + y * frameRect.height;
  stage.scrollTo({
    left: Math.max(0, targetX - stage.clientWidth / 2),
    top: Math.max(0, targetY - stage.clientHeight / 2),
  });
}

function fitZoomPercent(
  imageWidth: number,
  imageHeight: number,
  availableWidth: number,
  availableHeight: number,
): number {
  if (imageWidth <= 0 || imageHeight <= 0 || availableWidth <= 0 || availableHeight <= 0) {
    return 100;
  }

  const paddedWidth = Math.max(1, availableWidth - 48);
  const paddedHeight = Math.max(1, availableHeight - 48);
  const scale = Math.min(paddedWidth / imageWidth, paddedHeight / imageHeight, 1);

  return Math.max(10, Math.min(200, Math.floor(scale * 100)));
}

function zoomSize(
  imageWidth: number,
  imageHeight: number,
  zoomPercent: number,
): { width: number; height: number } {
  const scale = Math.max(0.1, zoomPercent / 100);

  return {
    width: Math.max(1, Math.floor(imageWidth * scale)),
    height: Math.max(1, Math.floor(imageHeight * scale)),
  };
}
