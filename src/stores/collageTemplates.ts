import { defaultCollage, parseRatio, type CollageSettings } from "../lib/collage";

type Template = { id: string; name: string; settings: CollageSettings };

export type CollageTemplates = {
  templates: Template[];
  defaultId: string;
};

const storageKey = "markc.collage.templates.v1";

export function readCollageTemplates(): CollageTemplates {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (Array.isArray(data)) return { templates: data, defaultId: "default" };
    if (Array.isArray(data?.templates)) {
      const { templates, defaultId } = data as CollageTemplates;
      const valid = defaultId === "centered-square" || templates.some((item) => item.id === defaultId);
      return { templates, defaultId: valid ? defaultId : "default" };
    }
  } catch {
    // The built-in preset is available even when local storage cannot be read.
  }
  return { templates: [], defaultId: "default" };
}

export function writeCollageTemplates(library: CollageTemplates) {
  localStorage.setItem(storageKey, JSON.stringify(library));
}

export function collageTemplateSettings(library: CollageTemplates, id: string): CollageSettings {
  const template = library.templates.find((item) => item.id === id);
  const settings: CollageSettings = {
    ...defaultCollage,
    ...(id === "centered-square" ? { areaMode: "centered" } : template?.settings),
  };
  if (settings.cellRatio !== "auto" && !parseRatio(settings.cellRatio)) settings.cellRatio = "auto";
  return settings;
}
