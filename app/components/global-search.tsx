"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Autosuggest, { type AutosuggestProps } from "@cloudscape-design/components/autosuggest";
import { apiFetch } from "@/app/lib/api-client";
import { useTranslation } from "@/app/lib/use-translation";
import { resourceStatus } from "./resource-status";

interface SearchResource {
  type: string;
  vmid?: number;
  name?: string;
  node?: string;
  storage?: string;
  pool?: string;
  status?: string;
  template?: number;
}

export interface SearchPage { text: string; href: string }

const CACHE_MS = 60_000;

/**
 * Global search in the top navigation. It searches cluster resources (VMs, containers, nodes,
 * storage, pools) and the console's pages, then opens the chosen item. Alt+S focuses it.
 */
export default function GlobalSearch({ pages }: { pages: SearchPage[] }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [value, setValue] = useState("");
  const [resources, setResources] = useState<SearchResource[]>([]);
  const [status, setStatus] = useState<AutosuggestProps.StatusType>("pending");
  const loadedAt = useRef(0);
  const inputRef = useRef<AutosuggestProps.Ref>(null);

  const load = useCallback(async () => {
    if (Date.now() - loadedAt.current < CACHE_MS) return;
    setStatus("loading");
    try {
      const response = await apiFetch("/api/proxmox/cluster/resources", { maxRetries: 0 });
      if (!response.ok) throw new Error(String(response.status));
      const json = await response.json();
      setResources(Array.isArray(json?.data) ? json.data : []);
      loadedAt.current = Date.now();
      setStatus("finished");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyS") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const options = useMemo<AutosuggestProps.Options>(() => {
    const statusLabel = (kind: "guest" | "node", status?: string) => {
      if (!status) return undefined;
      const { labelKey } = resourceStatus(kind, status);
      return labelKey ? t(labelKey) : status;
    };
    const guest = (type: "qemu" | "lxc") => resources
      .filter((r) => r.type === type && typeof r.vmid === "number")
      .sort((a, b) => (a.vmid ?? 0) - (b.vmid ?? 0))
      .map((r) => ({
        value: `${type === "qemu" ? "/vms" : "/containers"}/${r.vmid}`,
        label: r.name ? `${r.name}` : `${r.vmid}`,
        labelTag: String(r.vmid),
        description: [r.node, r.template ? t("search.template") : statusLabel("guest", r.status)].filter(Boolean).join(" · "),
        filteringTags: [String(r.vmid), r.node ?? "", r.status ?? ""],
      }));
    const nodes = resources.filter((r) => r.type === "node" && r.node).map((r) => ({
      value: `/nodes/${encodeURIComponent(r.node!)}`,
      label: r.node!,
      description: statusLabel("node", r.status),
    }));
    const storageNames = [...new Set(resources.filter((r) => r.type === "storage" && r.storage).map((r) => r.storage!))].sort();
    const storage = storageNames.map((name) => ({ value: `/storage?search=${encodeURIComponent(name)}`, label: name }));
    const pools = resources.filter((r) => r.type === "pool" && r.pool).map((r) => ({ value: `/pools?search=${encodeURIComponent(r.pool!)}`, label: r.pool! }));
    const groups: AutosuggestProps.OptionGroup[] = [
      { label: t("nav.virtualMachines"), options: guest("qemu") },
      { label: t("nav.containers"), options: guest("lxc") },
      { label: t("nav.nodes"), options: nodes },
      { label: t("nav.storage"), options: storage },
      { label: t("nav.pools"), options: pools },
      { label: t("search.pages"), options: pages.map((page) => ({ value: page.href, label: page.text })) },
    ];
    return groups.filter((group) => group.options.length > 0);
  }, [resources, pages, t]);

  return (
    <Autosuggest
      ref={inputRef}
      value={value}
      options={options}
      filteringType="auto"
      statusType={status}
      loadingText={t("search.loading")}
      errorText={t("search.error")}
      recoveryText={t("common.retry")}
      onLoadItems={({ detail }) => { if (detail.firstPage) void load(); }}
      onFocus={() => void load()}
      onChange={({ detail }) => setValue(detail.value)}
      onSelect={({ detail }) => {
        if (!detail.selectedOption?.value) return;
        setValue("");
        router.push(detail.selectedOption.value);
      }}
      placeholder={t("search.placeholder")}
      ariaLabel={t("search.ariaLabel")}
      enteredTextLabel={(text) => `${t("search.searchFor")} "${text}"`}
      hideEnteredTextOption
      empty={t("search.noMatches")}
      virtualScroll
    />
  );
}
