"use client";

import { formatMessage } from "@/app/components/collection-states";
import { ResourceStatus } from "@/app/components/resource-status";
import { useTranslation } from "@/app/lib/use-translation";
import type { StorageSummary } from "./storage-data";

/** Cluster-wide storage status. Storage that is reachable from only some nodes shows how many. */
export function StorageStatus({ summary }: { summary: Pick<StorageSummary, "state" | "activeNodes" | "nodes"> }) {
  const { t } = useTranslation();
  if (summary.state === "partial") {
    return (
      <ResourceStatus
        kind="storage"
        status="partial"
        label={formatMessage(t("storage.status.partial"), { active: summary.activeNodes, total: summary.nodes.length })}
      />
    );
  }
  return <ResourceStatus kind="storage" status={summary.state} />;
}
