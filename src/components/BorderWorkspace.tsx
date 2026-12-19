import { useState, type ReactNode } from "react";
import { watermarkCanvas } from "../lib/watermarkCanvas";
import { uniqueTemplateName } from "../lib/format";
import { normalizeOutputRules, useExportStore } from "../stores/exportStore";
import { readBorderTemplates, writeBorderTemplates, type BorderTemplates } from "../stores/borderTemplates";
import { useLibraryStore } from "../stores/libraryStore";
import { BatchExportControls } from "./BatchExportControls";
import { CanvasBorderControls } from "./CanvasBorderControls";
import { ImportPane } from "./ImportPane";
import { InspectorSection } from "./InspectorSection";
import { PreviewPane } from "./PreviewPane";

export function BorderWorkspace({ active, modeControl }: { active: boolean; modeControl: ReactNode }) {
  const library = useLibraryStore();
  const [templates, setTemplates] = useState(readBorderTemplates);
  const [selectedId, setSelectedId] = useState(templates.defaultId ?? "");
  const selected = templates.templates.find((item) => item.id === selectedId);
  const [name, setName] = useState(selected?.name ?? "Default border");
  const [templateError, setTemplateError] = useState("");
  const exportStore = useExportStore("border", selected?.outputRules);
  const border = exportStore.outputRules.canvasBorder;
  const canvas = library.selectedAsset
    ? watermarkCanvas(library.selectedAsset.width, library.selectedAsset.height, border)
    : null;

  function persist(next: BorderTemplates) {
    try {
      writeBorderTemplates(next);
      setTemplates(next);
      setTemplateError("");
      return true;
    } catch {
      setTemplateError("Could not save the border templates.");
      return false;
    }
  }

  function selectTemplate(id: string) {
    setSelectedId(id);
    const template = templates.templates.find((item) => item.id === id);
    if (template) {
      setName(template.name);
      exportStore.applyOutputRules(template.outputRules);
    }
  }

  function saveTemplate() {
    const templateName = uniqueTemplateName(name.trim() || "Untitled template", templates.templates.map((item) => item.name));
    const template = {
      id: crypto.randomUUID(),
      name: templateName,
      outputRules: normalizeOutputRules("border", exportStore.outputRules),
    };
    if (persist({ ...templates, templates: [template, ...templates.templates] })) {
      setSelectedId(template.id);
      setName(templateName);
    }
  }

  function renameTemplate() {
    if (!selected || !name.trim()) return;
    const templateName = uniqueTemplateName(name.trim(), templates.templates.filter((item) => item.id !== selected.id).map((item) => item.name));
    if (persist({
      ...templates,
      templates: templates.templates.map((item) => item.id === selected.id ? { ...item, name: templateName } : item),
    })) setName(templateName);
  }

  function deleteTemplate() {
    if (!selected) return;
    if (persist({
      templates: templates.templates.filter((item) => item.id !== selected.id),
      defaultId: templates.defaultId === selected.id ? null : templates.defaultId,
    })) {
      setSelectedId("");
      setName("Default border");
    }
  }

  return (
    <div className={`app-shell ${exportStore.isExporting ? "exporting" : ""}`} hidden={!active}>
      {active && <ImportPane exportResults={exportStore.results} library={library} modeControl={modeControl} />}
      <PreviewPane asset={library.selectedAsset} border={border} isImporting={library.isImporting} />
      <aside className="pane control-pane" aria-label="Border controls">
        <div className="pane-header"><h2>Border Controls</h2></div>
        <InspectorSection title="Template">
          <label>Saved templates
            <select value={selectedId} onChange={(event) => selectTemplate(event.target.value)}>
              <option value="">Current border</option>
              {templates.templates.map((item) => (
                <option key={item.id} value={item.id}>{item.name}{item.id === templates.defaultId ? " (Default)" : ""}</option>
              ))}
            </select>
          </label>
          <label>Name
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <div className="template-actions">
            <button type="button" onClick={saveTemplate}>Save</button>
            <button type="button" onClick={renameTemplate} disabled={!selected || !name.trim()}>Rename</button>
            <button type="button" disabled={!selected || selected.id === templates.defaultId}
              onClick={() => selected && persist({ ...templates, defaultId: selected.id })}>Set default</button>
            <button type="button" disabled={!selected} onClick={deleteTemplate}>Delete</button>
          </div>
          <div className="collision-note">Default: {templates.templates.find((item) => item.id === templates.defaultId)?.name ?? "None"}</div>
          {templateError && <p role="alert">{templateError}</p>}
        </InspectorSection>

        <InspectorSection title="Canvas & Border">
          <CanvasBorderControls key={selectedId} border={border} onChange={exportStore.setCanvasBorder} />
          {canvas && <div className="collision-note">Output: {canvas.width} × {canvas.height} px for selected image</div>}
        </InspectorSection>

        <BatchExportControls mode="border" exportStore={exportStore} library={library} />
      </aside>
    </div>
  );
}
