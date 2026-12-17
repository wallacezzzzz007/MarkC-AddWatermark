import { useMemo, useState } from "react";
import type { ImageAsset, ImportResult, SkippedImport } from "../types/image";

export type LibraryStore = {
  assets: ImageAsset[];
  skipped: SkippedImport[];
  selectedId: string | null;
  selectedAsset: ImageAsset | null;
  isImporting: boolean;
  importError: string | null;
  addImportResult: (result: ImportResult) => void;
  setSelectedId: (id: string | null) => void;
  moveAsset: (id: string, target: string, after?: boolean) => void;
  removeAsset: (id: string) => void;
  clearLibrary: () => void;
  setImporting: (isImporting: boolean) => void;
  setImportError: (error: string | null) => void;
};

const filenameOrder = new Intl.Collator(undefined, { numeric: true });

export function useLibraryStore(sortImports = false): LibraryStore {
  const [assets, setAssets] = useState<ImageAsset[]>([]);
  const [skipped, setSkipped] = useState<SkippedImport[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isImporting, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const selectedAsset = useMemo(
    () => assets.find((asset) => asset.id === selectedId) ?? assets[0] ?? null,
    [assets, selectedId],
  );

  function addImportResult(result: ImportResult) {
    setAssets((current) => {
      const byPath = new Map(current.map((asset) => [asset.path, asset]));
      for (const asset of sortImports
        ? [...result.accepted].sort((a, b) => filenameOrder.compare(a.filename, b.filename))
        : result.accepted) {
        byPath.set(asset.path, asset);
      }
      const next = Array.from(byPath.values());
      setSelectedId((currentSelected) => currentSelected ?? next[0]?.id ?? null);
      return next;
    });

    setSkipped((current) => [...result.skipped, ...current].slice(0, 20));
  }

  function removeAsset(id: string) {
    setAssets((current) => {
      const next = current.filter((asset) => asset.id !== id);
      setSelectedId((currentSelected) => {
        if (currentSelected !== id) return currentSelected;
        return next[0]?.id ?? null;
      });
      return next;
    });
  }

  function clearLibrary() {
    setAssets([]);
    setSkipped([]);
    setSelectedId(null);
    setImportError(null);
  }

  return {
    assets,
    skipped,
    selectedId: selectedAsset?.id ?? null,
    selectedAsset,
    isImporting,
    importError,
    addImportResult,
    setSelectedId,
    moveAsset(id, target, after = false) {
      if (id === target) return;
      setAssets((current) => {
        const asset = current.find((item) => item.id === id);
        if (!asset) return current;
        const next = current.filter((item) => item.id !== id);
        const index = next.findIndex((item) => item.id === target);
        if (index < 0) return current;
        next.splice(index + Number(after), 0, asset);
        return next;
      });
    },
    removeAsset,
    clearLibrary,
    setImporting,
    setImportError,
  };
}

