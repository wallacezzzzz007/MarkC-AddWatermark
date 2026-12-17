import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useEffect, useState, type DragEvent, type ReactNode } from "react";
import { basename, formatBytes, formatSkipReason } from "../lib/format";
import { importFiles, importFolder } from "../lib/ipc";
import type { LibraryStore } from "../stores/libraryStore";
import type { BatchExportItemResult } from "../types/export";
import type { ImageAsset, ImportResult } from "../types/image";

type ImportPaneProps = {
  exportResults: BatchExportItemResult[];
  library: LibraryStore;
  modeControl?: ReactNode;
  reorder?: boolean;
  reuseImages?: () => void;
  thumbnails?: ReadonlyMap<string, string>;
};

const IMAGE_FILTERS = [
  {
    name: "Images",
    extensions: ["jpg", "jpeg", "png"],
  },
];

const SORT_TYPE = "application/x-markc-collage-photo";

export function ImportPane({ exportResults, library, modeControl, reorder, reuseImages, thumbnails }: ImportPaneProps) {
  const [isDragOver, setDragOver] = useState(false);
  const exportResultByPath = new Map(
    exportResults.map((result) => [result.sourcePath, result]),
  );

  useEffect(() => {
    if (!("__TAURI_INTERNALS__" in window)) return;

    let isMounted = true;
    let unlisten: (() => void) | undefined;

    try {
      getCurrentWebview()
        .onDragDropEvent((event) => {
          if (!isMounted) return;

          if (event.payload.type === "enter") {
            setDragOver(true);
            return;
          }

          if (event.payload.type === "leave") {
            setDragOver(false);
            return;
          }

          if (event.payload.type === "drop") {
            setDragOver(false);
            void importDroppedPaths(event.payload.paths);
          }
        })
        .then((cleanup) => {
          if (isMounted) unlisten = cleanup;
          else cleanup();
        })
        .catch(() => {
          // Browser-only development does not expose Tauri webview drag events.
        });
    } catch {
      return;
    }

    return () => {
      isMounted = false;
      unlisten?.();
    };
  }, []);

  async function runImport(importer: () => Promise<ImportResult | null>) {
    library.setImporting(true);
    library.setImportError(null);

    try {
      const result = await importer();
      if (result) {
        library.addImportResult(result);
      }
    } catch (error) {
      library.setImportError(error instanceof Error ? error.message : String(error));
    } finally {
      library.setImporting(false);
    }
  }

  async function chooseFiles() {
    await runImport(async () => {
      const selection = await open({
        multiple: true,
        directory: false,
        filters: IMAGE_FILTERS,
      });

      if (!selection) return null;
      return importFiles(Array.isArray(selection) ? selection : [selection]);
    });
  }

  async function chooseFolder() {
    await runImport(async () => {
      const selection = await open({
        multiple: false,
        directory: true,
      });

      if (!selection || Array.isArray(selection)) return null;
      return importFolder(selection, false);
    });
  }

  async function importDroppedPaths(paths: string[]) {
    if (paths.length === 0) return;
    await runImport(() => importFiles(paths));
  }

  async function handleBrowserDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragOver(false);

    const paths = Array.from(event.dataTransfer.files)
      .map((file) => (file as File & { path?: string }).path)
      .filter((path): path is string => Boolean(path));

    if (paths.length > 0) {
      await importDroppedPaths(paths);
    }
  }

  return (
    <aside
      className={`pane import-pane ${isDragOver ? "drag-over" : ""}`}
      aria-label="Import queue"
      onDragEnter={(event) => {
        event.preventDefault();
        if (!event.dataTransfer.types.includes(SORT_TYPE)) setDragOver(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!event.dataTransfer.types.includes(SORT_TYPE)) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => void handleBrowserDrop(event)}
    >
      <div className="pane-header">
        <div>
          <div className="mode-heading"><h1>MarkC</h1>{modeControl}</div>
          <p>{library.assets.length} ready</p>
        </div>
        <button
          className="icon-button"
          type="button"
          onClick={library.clearLibrary}
          disabled={library.assets.length === 0 && library.skipped.length === 0}
          title="Clear queue"
        >
          Clear
        </button>
      </div>

      <div className="import-actions">
        <button type="button" onClick={chooseFiles} disabled={library.isImporting}>
          Import Images
        </button>
        <button type="button" onClick={chooseFolder} disabled={library.isImporting}>
          Import Folder
        </button>
      </div>

      {reuseImages && (
        <button className="icon-button" type="button" onClick={reuseImages}>
          Use Watermark Images
        </button>
      )}

      {library.importError && (
        <div className="notice error" role="alert">
          {reuseImages && (
        <button className="icon-button" type="button" onClick={reuseImages}>
          Use Watermark Images
        </button>
      )}

      {library.importError}
        </div>
      )}

      {library.assets.length === 0 ? (
        <button
          className="drop-zone"
          type="button"
          onClick={chooseFiles}
          disabled={library.isImporting}
        >
          <span>
            {library.isImporting
              ? "Reading images..."
              : isDragOver
                ? "Drop images to import"
                : "Choose or drop images"}
          </span>
          <small>Drop JPG, JPEG, PNG files, or folders here. Source files stay in place.</small>
        </button>
      ) : (
        <div className="asset-list">
          {library.assets.map((asset, index) => (
            <AssetRow
              asset={asset}
              thumbnail={thumbnails?.get(asset.id)}
              order={reorder ? index + 1 : undefined}
              onMove={reorder ? (id, after) => library.moveAsset(id, asset.id, after) : undefined}
              onMoveUp={reorder && index > 0
                ? () => library.moveAsset(asset.id, library.assets[index - 1].id)
                : undefined}
              onMoveDown={reorder && index + 1 < library.assets.length
                ? () => library.moveAsset(asset.id, library.assets[index + 1].id, true)
                : undefined}
              exportResult={exportResultByPath.get(asset.path)}
              isSelected={library.selectedId === asset.id}
              key={asset.id}
              onSelect={() => library.setSelectedId(asset.id)}
              onRemove={() => library.removeAsset(asset.id)}
            />
          ))}
        </div>
      )}

      {library.skipped.length > 0 && (
        <section className="skipped-list" aria-label="Skipped imports">
          <div className="section-title">Skipped</div>
          {library.skipped.map((item, index) => (
            <div className="skipped-row" key={`${item.path}-${index}`}>
              <strong>{basename(item.path)}</strong>
              <span>{formatSkipReason(item.reason)}</span>
              <small>{item.message}</small>
            </div>
          ))}
        </section>
      )}
    </aside>
  );
}

function AssetRow({
  asset,
  exportResult,
  isSelected,
  onSelect,
  onRemove,
  order,
  thumbnail,
  onMove,
  onMoveUp,
  onMoveDown,
}: {
  asset: ImageAsset;
  exportResult?: BatchExportItemResult;
  isSelected: boolean;
  onSelect: () => void;
  onRemove: () => void;
  order?: number;
  thumbnail?: string;
  onMove?: (id: string, after: boolean) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  const [dropSide, setDropSide] = useState<"before" | "after">();
  return (
    <div
      className={`asset-row ${onMove ? "sortable" : ""} ${isSelected ? "selected" : ""} ${dropSide ? `insert-${dropSide}` : ""}`}
      draggable={Boolean(onMove)}
      onDragStart={(event) => {
        if (!onMove) return;
        event.dataTransfer.setData(SORT_TYPE, asset.id);
        event.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(event) => {
        if (!onMove || !event.dataTransfer.types.includes(SORT_TYPE)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
        const rect = event.currentTarget.getBoundingClientRect();
        setDropSide(event.clientY > rect.top + rect.height / 2 ? "after" : "before");
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropSide(undefined);
      }}
      onDrop={(event) => {
        if (!onMove || !event.dataTransfer.types.includes(SORT_TYPE)) return;
        event.preventDefault();
        event.stopPropagation();
        onMove(event.dataTransfer.getData(SORT_TYPE), dropSide === "after");
        setDropSide(undefined);
      }}
      onClick={onSelect}
    >
      <button className="asset-select" type="button">
        <span className="thumb">
          {thumbnail && <img src={thumbnail} draggable={false} alt="" />}
          {order !== undefined && <span className={thumbnail ? "asset-order" : undefined}>{order}</span>}
          {order === undefined && asset.extension.toUpperCase()}
        </span>
        <span className="asset-copy">
          <strong>{asset.filename}</strong>
          <small>
            {asset.width} x {asset.height} · {formatBytes(asset.byteSize)}
          </small>
          {exportResult && (
            <small className={exportResult.success ? "exported" : "failed"}>
              {exportResult.success ? "Exported" : exportResult.error ?? "Failed"}
            </small>
          )}
        </span>
      </button>
      <span
        className={`status-dot ${
          exportResult ? (exportResult.success ? "exported" : "failed") : ""
        }`}
        aria-label={exportResult ? (exportResult.success ? "Exported" : "Failed") : "Ready"}
      />
      {onMove && (
        <span className="asset-sort-buttons">
          <button type="button" onClick={(event) => { event.stopPropagation(); onMoveUp?.(); }}
            disabled={!onMoveUp} aria-label={`Move ${asset.filename} up`}>↑</button>
          <button type="button" onClick={(event) => { event.stopPropagation(); onMoveDown?.(); }}
            disabled={!onMoveDown} aria-label={`Move ${asset.filename} down`}>↓</button>
        </span>
      )}
      <button
        className="asset-remove"
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
        title={`Remove ${asset.filename}`}
      >
        Remove
      </button>
    </div>
  );
}
