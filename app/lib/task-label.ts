type Translate = (key: string) => string;

/**
 * Human-readable description of a Proxmox task, shared by every task list in the console:
 * "Start VM 100", "Back up guest 102". Without an ID the template drops it ("Start VM").
 * Unknown task types fall back to the raw type and ID.
 */
export function taskDescription(t: Translate, type: string | null | undefined, id?: string | number | null): string {
  if (!type) return "-";
  const key = `tasks.types.${type}`;
  const template = t(key);
  const hasId = id !== undefined && id !== null && id !== "";
  if (template === key) return hasId ? `${type} ${id}` : type;
  return hasId ? template.replace("{id}", String(id)) : template.replace(/\s*\{id\}\s*/, " ").trim();
}
