"use client";

import { useState } from "react";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import ConfirmActionModal, { BoldName } from "./confirm-action-modal";

export type NodePowerAction = "reboot" | "shutdown";
export interface NodePowerTarget { action: NodePowerAction; node: string }

/** Reboot or shut down a node after confirmation. Render it with a key per target so each request starts clean. */
export default function NodePowerModal({ target, onDismiss, onDone }: {
  target: NodePowerTarget | null;
  onDismiss: () => void;
  onDone: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!target) return null;
  const { action, node } = target;
  const reboot = action === "reboot";

  const run = async () => {
    try {
      setLoading(true);
      setError(null);
      await requestResource(`/api/proxmox/nodes/${encodeURIComponent(node)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ command: action }).toString(),
      });
      addSuccess(formatMessage(t(reboot ? "nodeDetail.rebootSuccess" : "nodeDetail.shutdownSuccess"), { node }));
      setLoading(false);
      onDismiss();
      await onDone();
    } catch (runError) {
      setLoading(false);
      setError(runError instanceof Error ? runError.message : t(reboot ? "nodeDetail.failedToReboot" : "nodeDetail.failedToShutdown"));
    }
  };

  return (
    <ConfirmActionModal
      visible
      header={t(reboot ? "nodes.power.rebootTitle" : "nodes.power.shutdownTitle")}
      actionLabel={t(reboot ? "nodes.power.reboot" : "nodes.power.shutdown")}
      consequences={t(reboot ? "nodes.power.rebootConsequences" : "nodes.power.shutdownConsequences")}
      loading={loading}
      error={error}
      onDismiss={() => { setError(null); onDismiss(); }}
      onConfirm={() => void run()}
    >
      <BoldName template={t(reboot ? "nodes.power.rebootConfirm" : "nodes.power.shutdownConfirm")} name={node} />
    </ConfirmActionModal>
  );
}
