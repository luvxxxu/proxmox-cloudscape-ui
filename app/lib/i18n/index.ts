import type { AreaTranslations, TranslationTree } from "./types";
import shell from "./shell";
import dashboard from "./dashboard";
import vms from "./vms";
import vmDetail from "./vm-detail";
import containers from "./containers";
import containerDetail from "./container-detail";
import nodes from "./nodes";
import datacenter from "./datacenter";
import clusterArea from "./cluster";
import access from "./access";

export type { AreaTranslations, TranslationTree };

// Later areas win on conflicting keys; each area owns its own namespaces.
export const areaTranslations: AreaTranslations[] = [shell, dashboard, vms, vmDetail, containers, containerDetail, nodes, datacenter, clusterArea, access];

function isTree(value: unknown): value is TranslationTree {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mergeTree(base: unknown, extra: TranslationTree): TranslationTree {
  const out: TranslationTree = isTree(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(extra)) {
    out[key] = isTree(value) ? mergeTree(out[key], value) : value;
  }
  return out;
}

export function mergeTranslations<T extends { en: object; ko: object }>(base: T, areas: AreaTranslations[]): T {
  let en = base.en as unknown as TranslationTree;
  let ko = base.ko as unknown as TranslationTree;
  for (const area of areas) {
    en = mergeTree(en, area.en);
    ko = mergeTree(ko, area.ko);
  }
  return { ...base, en, ko } as T;
}
