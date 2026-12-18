"use client";

import { useEffect, useState } from "react";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { useTranslation } from "@/app/lib/use-translation";
import { loadOnlineNodes } from "./clone-modal";
import FormModal from "./form-modal";
import type { ContainerScope } from "./types";
import { containerPath, encodeFormBody, errorText, fetchProxmox, optionValue } from "./utils";

/** Move the container to another online node. Mount it only while open. */
export default function MigrateModal({ scope, running, onDismiss, onMigrated }: { scope: ContainerScope; running: boolean; onDismiss: () => void; onMigrated: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [nodes, setNodes] = useState<SelectProps.Option[]>([]);
  const [loadingNodes, setLoadingNodes] = useState(true);
  const [targetNode, setTargetNode] = useState<SelectProps.Option | null>(null);
  const [restart, setRestart] = useState(running);
  const [submitting, setSubmitting] = useState(false);
  const [validated, setValidated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const options = await loadOnlineNodes(controller.signal, scope.node);
        if (controller.signal.aborted) return;
        setNodes(options);
        setTargetNode(options[0] ?? null);
      } catch (loadError) {
        if (!controller.signal.aborted) setError(errorText(loadError, t("containerDetail.migrate.failed")));
      } finally {
        if (!controller.signal.aborted) setLoadingNodes(false);
      }
    })();
    return () => controller.abort();
  }, [scope.node, t]);

  const target = optionValue(targetNode);
  const submit = async () => {
    setValidated(true);
    if (!target) return;
    try {
      setSubmitting(true);
      setError(null);
      const body = new URLSearchParams({ target });
      body.set("restart", restart ? "1" : "0");
      await fetchProxmox(`${containerPath(scope.node, scope.vmid)}/migrate`, { method: "POST", ...encodeFormBody(body) });
      addSuccess(formatMessage(t("containerDetail.migrate.started"), { id: scope.vmid, node: target }));
      onDismiss();
      await onMigrated();
    } catch (submitError) {
      setError(errorText(submitError, t("containerDetail.migrate.failed")));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      visible
      header={t("containerDetail.migrate.title")}
      submitLabel={t("containerDetail.migrate.submit")}
      loading={submitting}
      error={error}
      errorHeader={t("containerDetail.migrate.failed")}
      onDismiss={onDismiss}
      onSubmit={() => void submit()}
    >
      <FormField label={t("containerDetail.migrate.targetNode")} errorText={validated && !target ? t("containerDetail.migrate.targetNodeError") : undefined}>
        <Select
          selectedOption={targetNode}
          onChange={({ detail }) => setTargetNode(detail.selectedOption)}
          options={nodes}
          placeholder={t("containerDetail.migrate.targetNodePlaceholder")}
          statusType={loadingNodes ? "loading" : "finished"}
          loadingText={t("containerDetail.migrate.loadingNodes")}
          empty={t("containerDetail.migrate.noNodes")}
        />
      </FormField>
      <Checkbox checked={restart} description={t("containerDetail.migrate.restartDescription")} onChange={({ detail }) => setRestart(detail.checked)}>
        {t("containerDetail.migrate.restart")}
      </Checkbox>
    </FormModal>
  );
}
