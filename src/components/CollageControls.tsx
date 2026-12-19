import { useState, type ReactNode } from "react";
import { parseRatio, ratios, type CollageSettings } from "../lib/collage";
import { uniqueTemplateName } from "../lib/format";
import { collageTemplateSettings, writeCollageTemplates, type CollageTemplates } from "../stores/collageTemplates";

export function CollageControls({
  settings, onSettings, count, folder, onFolder, filename, onFilename,
  canExport, exporting, onExport, message, initialTemplates,
}: {
  settings: CollageSettings;
  onSettings: (settings: CollageSettings) => void;
  count: number;
  folder: string;
  onFolder: () => void;
  filename: string;
  onFilename: (filename: string) => void;
  canExport: boolean;
  exporting: boolean;
  onExport: () => void;
  message: { type: "success" | "error"; text: string } | null;
  initialTemplates: CollageTemplates;
}) {
  const [library, setLibrary] = useState(initialTemplates);
  const { templates, defaultId } = library;
  const [active, setActive] = useState(defaultId);
  const selected = templates.find((item) => item.id === active);
  const [name, setName] = useState(selected?.name ?? "");
  const [templateError, setTemplateError] = useState("");
  const [ratioError, setRatioError] = useState("");
  const [draftRatio, setDraftRatio] = useState<string>();
  const update = <K extends keyof CollageSettings>(key: K, value: CollageSettings[K]) =>
    onSettings({ ...settings, [key]: value });

  function persist(next: CollageTemplates) {
    try {
      writeCollageTemplates(next);
      setLibrary(next);
      setTemplateError("");
      return true;
    } catch {
      setTemplateError("Could not save changes to the collage templates.");
      return false;
    }
  }

  function saveTemplate() {
    const id = crypto.randomUUID();
    const templateName = uniqueTemplateName(name.trim() || "Untitled template", templates.map((item) => item.name));
    const template = { id, name: templateName, settings };
    if (persist({ ...library, templates: [template, ...templates] })) {
      setActive(id);
      setName(templateName);
    }
  }

  function renameTemplate() {
    if (!selected || !name.trim()) return;
    const existingNames = templates.filter((item) => item.id !== selected.id).map((item) => item.name);
    const templateName = uniqueTemplateName(name.trim(), existingNames);
    if (persist({
      ...library,
      templates: templates.map((item) => item.id === selected.id ? { ...item, name: templateName } : item),
    })) setName(templateName);
  }

  function deleteTemplate() {
    if (!selected) return;
    if (persist({
      templates: templates.filter((item) => item.id !== selected.id),
      defaultId: defaultId === selected.id ? "default" : defaultId,
    })) {
      setActive("");
      setName("");
    }
  }

  function applyRatio(value: string) {
    setDraftRatio(value);
    const ratio = parseRatio(value);
    if (!ratio) {
      setRatioError("Enter a ratio such as 2:1.");
      return;
    }
    setRatioError("");
    onSettings({ ...settings, canvasRatio: value, height: Math.max(1, Math.round(settings.width / ratio)) });
  }

  const ratio = parseRatio(settings.canvasRatio);
  return (
    <aside className="pane control-pane collage-controls" aria-label="Collage controls">
      <div className="pane-header"><h2>Collage Controls</h2></div>
      <Section title="Template">
        <label>Saved templates
          <select value={active} onChange={(event) => {
            const id = event.target.value;
            const template = templates.find((item) => item.id === id);
            setActive(id);
            setName(template?.name ?? "");
            setDraftRatio(undefined);
            setRatioError("");
            setTemplateError("");
            if (id) onSettings(collageTemplateSettings(library, id));
          }}>
            <option value="">Current collage</option>
            <option value="default">Default collage{defaultId === "default" ? " (Default)" : ""}</option>
            <option value="centered-square">Centered Square{defaultId === "centered-square" ? " (Default)" : ""}</option>
            {templates.map((item) => (
              <option key={item.id} value={item.id}>{item.name}{defaultId === item.id ? " (Default)" : ""}</option>
            ))}
          </select>
        </label>
        <label>Name <input value={name} onChange={(event) => setName(event.target.value)} /></label>
        <div className="template-actions">
          <button type="button" disabled={Boolean(ratioError)} onClick={saveTemplate}>Save</button>
          <button type="button" disabled={!selected || !name.trim() || name.trim() === selected.name}
            onClick={renameTemplate}>Rename</button>
          <button type="button" disabled={!active || active === defaultId}
            onClick={() => persist({ ...library, defaultId: active })}>Set default</button>
          <button type="button" disabled={!selected} onClick={deleteTemplate}>Delete</button>
        </div>
        {templateError && <p role="alert">{templateError}</p>}
      </Section>
      <Section title="Layout">
        <NumberField label="Rows" value={settings.rows} min={1} onChange={(value) => update("rows", value)} />
        {count > 0 && settings.rows > count && <small>{count} photos · {count} rows used</small>}
        <label>Short row alignment
          <select value={settings.align} onChange={(event) => update("align", event.target.value as CollageSettings["align"])}>
            <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
          </select>
        </label>
        <div className="collage-fields">
          <NumberField label="Column gap (px)" value={settings.columnGap} onChange={(value) => update("columnGap", value)} />
          <NumberField label="Row gap (px)" value={settings.rowGap} onChange={(value) => update("rowGap", value)} />
        </div>
      </Section>
      <Section title="Canvas">
        <label>Canvas ratio
          <select value={draftRatio !== undefined || !ratios.includes(settings.canvasRatio)
            ? (settings.canvasRatio === "free" && draftRatio === undefined ? "free" : "custom") : settings.canvasRatio}
            onChange={(event) => {
              const value = event.target.value;
              setRatioError("");
              if (value === "custom") {
                setDraftRatio(ratio ? settings.canvasRatio : `${settings.width}:${settings.height}`);
              } else {
                setDraftRatio(undefined);
                const next = parseRatio(value);
                onSettings({ ...settings, canvasRatio: value,
                  height: next ? Math.max(1, Math.round(settings.width / next)) : settings.height });
              }
            }}>
            {ratios.map((value) => <option key={value}>{value}</option>)}
            <option value="custom">Custom ratio</option>
            <option value="free">Custom dimensions</option>
          </select>
        </label>
        {(draftRatio !== undefined || (settings.canvasRatio !== "free" && !ratios.includes(settings.canvasRatio))) && (
          <label>Custom ratio
            <input value={draftRatio ?? settings.canvasRatio} onChange={(event) => applyRatio(event.target.value)}
              aria-invalid={Boolean(ratioError)} />
          </label>
        )}
        {ratioError && <small role="alert">{ratioError}</small>}
        <div className="collage-fields">
          <NumberField label="Width (px)" min={1} value={settings.width} onChange={(width) =>
            onSettings({ ...settings, width, height: ratio ? Math.max(1, Math.round(width / ratio)) : settings.height })} />
          <NumberField label="Height (px)" min={1} value={settings.height} onChange={(height) =>
            onSettings({ ...settings, height, width: ratio ? Math.max(1, Math.round(height * ratio)) : settings.width })} />
        </div>
        <label>Background <input type="color" value={settings.background} onChange={(event) => update("background", event.target.value)} /></label>
        <label>Layout area
          <select value={settings.areaMode} onChange={(event) =>
            update("areaMode", event.target.value as CollageSettings["areaMode"])}>
            <option value="margins">Canvas Margins</option>
            <option value="centered">Centered Fixed Ratio</option>
          </select>
        </label>
        {settings.areaMode === "centered" ? (
          <div className="collage-fields">
            <label>Area ratio
              <select value={settings.areaRatio} onChange={(event) => update("areaRatio", event.target.value)}>
                {ratios.map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <NumberField label="Area size (%)" value={settings.areaSize} min={1} max={100}
              onChange={(value) => update("areaSize", value)} />
          </div>
        ) : <div className="collage-fields">
          {(["top", "right", "bottom", "left"] as const).map((side) => (
            <NumberField key={side} label={`${side[0].toUpperCase()}${side.slice(1)} margin (%)`}
              value={settings[side]} max={99.9} step={0.1} onChange={(value) => update(side, value)} />
          ))}
        </div>}
      </Section>
      <Section title="Image Fit">
        <label>Cell ratio
          <select value={settings.cellRatio} onChange={(event) => update("cellRatio", event.target.value)}>
            <option value="auto">Auto</option>
            {ratios.map((value) => <option key={value}>{value}</option>)}
            {settings.cellRatio !== "auto" && !ratios.includes(settings.cellRatio) && parseRatio(settings.cellRatio) && (
              <option value={settings.cellRatio}>{settings.cellRatio} (Saved)</option>
            )}
          </select>
        </label>
        <label>Fit
          <select value={settings.fit} onChange={(event) => update("fit", event.target.value as CollageSettings["fit"])}>
            <option value="cover">Crop to Fill</option><option value="contain">Show Entire Image</option>
          </select>
        </label>
      </Section>
      <Section title="Export">
        <label>Format
          <select value={settings.format} onChange={(event) => update("format", event.target.value as CollageSettings["format"])}>
            <option value="jpeg">JPG</option><option value="png">PNG</option>
          </select>
        </label>
        {settings.format === "jpeg" && <NumberField label="JPG quality (%)" value={settings.quality} min={1} max={100}
          onChange={(value) => update("quality", value)} />}
        <label>Filename (without extension) <input value={filename} onChange={(event) => onFilename(event.target.value)} /></label>
        <label>Save to
          <span className="folder-row"><input readOnly value={folder} placeholder="Choose a folder when exporting" />
            <button type="button" disabled={exporting} onClick={onFolder}>Choose</button>
          </span>
        </label>
        <button className="export-button collage-export" type="button" disabled={!canExport || exporting || Boolean(ratioError)}
          onClick={onExport}>{exporting ? "Exporting…" : `Export Collage · ${settings.width} × ${settings.height}`}</button>
      </Section>
      {message && <div className={`export-toast ${message.type}`} role="status">{message.text}</div>}
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="inspector-section"><div className="section-title">{title}</div>{children}</section>;
}

function NumberField({ label, value, onChange, min = 0, max = Number.MAX_SAFE_INTEGER, step = 1 }: {
  label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number;
}) {
  const [draft, setDraft] = useState<string>();
  return <label>{label}
    <input type="number" min={min} max={max} step={step} value={draft ?? value}
      onBlur={() => setDraft(undefined)}
      onChange={(event) => {
        setDraft(event.target.value);
        const next = event.target.valueAsNumber;
        if (Number.isFinite(next)) {
          onChange(Math.max(min, Math.min(max, step === 1 ? Math.trunc(next) : next)));
        }
      }} />
  </label>;
}
