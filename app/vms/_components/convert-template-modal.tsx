"use client";

import { useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { formatMessage } from "@/app/components/collection-states";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { errorMessage } from "./guest-data";
import type { VmRow } from "./vm-table-config";

/** Convert one stopped VM to a template. This can't be reversed, so it always asks for confirmation. */
export default function ConvertTemplateModal({ vm, onDismiss, onSubmitted }: { vm: VmRow; onDismiss: () => void; onSubmitted: () => void }) {
  const { t } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (submitting) return;
    try {
      setSubmitting(true);
      setError(null);
      await requestResource(`/api/proxmox/nodes/${encodeURIComponent(vm.node)}/qemu/${vm.vmid}/template`, { method: "POST" });
      onSubmitted();
    } catch (submitError) {
      setError(errorMessage(submitError, t("vms.list.template.failed")));
    } finally {
      setSubmitting(false);
    }
  };

  const close = () => { if (!submitting) onDismiss(); };
  const [before, after] = formatMessage(t("vms.list.template.body"), { name: "\u0000" }).split("\u0000");

  return (
    <Modal
      visible
      onDismiss={close}
      header={t("vms.list.template.header")}
      closeAriaLabel={t("common.close")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>{t("vms.list.template.submit")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="span">
          {before}<Box variant="span" fontWeight="bold">{vm.name || vm.vmid}</Box>{after}
        </Box>
        <Alert type="warning">{t("vms.list.template.warning")}</Alert>
        {error && <Alert type="error" header={t("vms.list.template.failed")}>{error}</Alert>}
      </SpaceBetween>
    </Modal>
  );
}
