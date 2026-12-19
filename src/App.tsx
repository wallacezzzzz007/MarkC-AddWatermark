import { useEffect, useState } from "react";
import "./App.css";
import { BorderWorkspace } from "./components/BorderWorkspace";
import { defaultCanvasBorder } from "./lib/watermarkCanvas";
import { CollageWorkspace } from "./components/CollageWorkspace";
import { ControlPane } from "./components/ControlPane";
import { ImportPane } from "./components/ImportPane";
import { PreviewPane } from "./components/PreviewPane";
import { useEditorStore } from "./stores/editorStore";
import { useExportStore } from "./stores/exportStore";
import { useLibraryStore } from "./stores/libraryStore";
import { useTemplateStore } from "./stores/templateStore";

function App() {
  const [mode, setMode] = useState<"watermark" | "collage" | "border">("watermark");
  const library = useLibraryStore();
  const editor = useEditorStore();
  const exportStore = useExportStore();
  const templateStore = useTemplateStore();

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (new URLSearchParams(window.location.search).get("qa") !== "watermark") {
      return;
    }

    library.addImportResult({
      accepted: [
        {
          byteSize: 1600000,
          extension: "png",
          filename: "sample-image-01.png",
          height: 1456,
          id: "qa-watermark-sample-1",
          path: "qa-watermark-sample-1",
          previewSrc: "/qa-watermark-sample.svg",
          status: "ready",
          width: 816,
        },
        {
          byteSize: 250000,
          extension: "jpeg",
          filename: "sample-image-02.jpeg",
          height: 1456,
          id: "qa-watermark-sample-2",
          path: "qa-watermark-sample-2",
          previewSrc: "/qa-watermark-sample.svg",
          status: "ready",
          width: 816,
        },
        {
          byteSize: 1600000,
          extension: "png",
          filename: "sample-image-03.png",
          height: 1456,
          id: "qa-watermark-sample-3",
          path: "qa-watermark-sample-3",
          previewSrc: "/qa-watermark-sample.svg",
          status: "ready",
          width: 816,
        },
      ],
      skipped: [],
    });
  }, []);

  const modeControl = (
    <span className="mode-selector"><select className="mode-select" aria-label="Editing mode" value={mode}
      onChange={(event) => setMode(event.target.value as typeof mode)}>
      <option value="watermark">Watermark</option>
      <option value="collage">Collage</option>
      <option value="border">Border</option>
    </select></span>
  );

  return (
    <>
      <div className={`app-shell ${exportStore.isExporting ? "exporting" : ""}`} hidden={mode !== "watermark"}>
        {mode === "watermark" && (
          <ImportPane exportResults={exportStore.results} library={library} modeControl={modeControl} />
        )}
        <PreviewPane border={defaultCanvasBorder} asset={library.selectedAsset} editor={editor} isImporting={library.isImporting} />
        <ControlPane editor={editor} exportStore={exportStore} library={library} templateStore={templateStore} />
      </div>
      <CollageWorkspace active={mode === "collage"} modeControl={modeControl} watermarkImages={library.assets} />
      <BorderWorkspace active={mode === "border"} modeControl={modeControl} />
    </>
  );
}

export default App;
