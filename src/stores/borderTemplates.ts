import { migrateBorderOutputRules, normalizeOutputRules } from "./exportStore";
import { WATERMARK_DEFAULT_TEMPLATE_KEY, WATERMARK_TEMPLATE_KEY } from "./templateStore";
import type { OutputRules } from "../types/output";

export type BorderTemplate = {
  id: string;
  name: string;
  outputRules: OutputRules;
};

export type BorderTemplates = {
  templates: BorderTemplate[];
  defaultId: string | null;
};

const STORAGE_KEY = "border.templates.v1";

export function readBorderTemplates(): BorderTemplates {
  const empty: BorderTemplates = { templates: [], defaultId: null };
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) {
      const data: BorderTemplates = JSON.parse(existing);
      const templates = data.templates.map((item) => ({
        ...item, outputRules: normalizeOutputRules("border", item.outputRules),
      }));
      return {
        templates,
        defaultId: templates.some(({ id }) => id === data.defaultId) ? data.defaultId : null,
      };
    }

    const legacy = JSON.parse(localStorage.getItem(WATERMARK_TEMPLATE_KEY) ?? "[]");
    const templates: BorderTemplate[] = Array.isArray(legacy) ? legacy.flatMap((item) => {
      if (typeof item?.id !== "string" || typeof item.name !== "string" || !item.outputRules?.canvasBorder?.enabled) return [];
      return [{ id: item.id, name: item.name, outputRules: migrateBorderOutputRules(item.outputRules) }];
    }) : [];
    const legacyDefault = localStorage.getItem(WATERMARK_DEFAULT_TEMPLATE_KEY);
    const migrated: BorderTemplates = {
      templates,
      defaultId: templates.some(({ id }) => id === legacyDefault) ? legacyDefault : null,
    };
    writeBorderTemplates(migrated);
    return migrated;
  } catch {
    return empty;
  }
}

export function writeBorderTemplates(templates: BorderTemplates) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
}
