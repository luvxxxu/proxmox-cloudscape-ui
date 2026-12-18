"use client";

import { useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";

/**
 * Apply (PUT /nodes/{node}/network) or revert (DELETE /nodes/{node}/network) the pending
 * network configuration of one node.
 */
export default function NodeConfigModal({ action, nodeOptions, pendingNodes, defaultNode, onDismiss, onDone }: {
  action: "apply" | "revert";
  nodeOptions: SelectProps.Option[];
  pendingNodes: Set<string>;
  defaultNode: string;
  onDismiss: () => void;
  onDone: (node: string) => void;
}) {
  const { t } = useTranslation();
  const [node, setNode] = useState(defaultNode);
  const [nodeError, setNodeError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const options = nodeOptions.map((option) => ({
    ...option,
    tags: pendingNodes.has(String(option.value)) ? [t("network.pending.tag")] : undefined,
  }));

  const close = () => {
    if (!submitting) onDismiss();
  };

  const submit = async () => {
    if (submitting) return;
    if (!node.trim()) {
      setNodeError(t("network.nodeRequired"));
      return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      await requestResource<string>(`/api/proxmox/nodes/${node.trim()}/network`, { method: action === "apply" ? "PUT" : "DELETE" });
      onDone(node.trim());
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : t(action === "apply" ? "network.applyFailed" : "network.pending.revertFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const label = action === "apply" ? t("network.applyConfiguration") : t("network.pending.revert");

  return (
    <Modal
      visible
      onDismiss={close}
      closeAriaLabel={t("common.close")}
      header={action === "apply" ? t("network.apply.title") : t("network.pending.revertTitle")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>{label}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Form errorText={submitError} errorIconAriaLabel={t("common.error")}>
          <SpaceBetween size="m">
            <Box variant="p">{action === "apply" ? t("network.apply.description") : t("network.pending.revertDescription")}</Box>
            <FormField label={t("network.node")} errorText={nodeError}>
              <Select
                selectedOption={options.find((option) => option.value === node) ?? null}
                options={options}
                placeholder={t("network.form.nodePlaceholder")}
                onChange={({ detail }) => { setNode(String(detail.selectedOption.value ?? "")); setNodeError(undefined); }}
              />
            </FormField>
            {action === "apply" ? <Alert type="warning">{t("network.apply.warning")}</Alert> : null}
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
