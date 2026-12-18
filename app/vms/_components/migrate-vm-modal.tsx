"use client";

import { useEffect, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { formatMessage } from "@/app/components/collection-states";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { errorMessage, loadOnlineNodeOptions } from "./guest-data";
import { isRunning, type VmRow } from "./vm-table-config";

/** Migrate one VM to another online node. Mirrors the migrate request sent from the VM details page. */
export default function MigrateVmModal({ vm, onDismiss, onSubmitted }: { vm: VmRow; onDismiss: () => void; onSubmitted: () => void }) {
  const { t } = useTranslation();
  const [nodeOptions, setNodeOptions] = useState<SelectProps.Option[]>([]);
  const [nodesLoading, setNodesLoading] = useState(true);
  const [targetNode, setTargetNode] = useState("");
  const [online, setOnline] = useState(isRunning(vm));
  const [withLocalDisks, setWithLocalDisks] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const nodes = await loadOnlineNodeOptions(vm.node);
        if (cancelled) return;
        setNodeOptions(nodes);
        setTargetNode((current) => current || String(nodes[0]?.value ?? ""));
      } catch (loadError) {
        if (!cancelled) setError(errorMessage(loadError, t("vms.list.migrate.failed")));
      } finally {
        if (!cancelled) setNodesLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [vm.node, t]);

  const targetError = !targetNode ? t("vms.list.migrate.targetNodeError") : undefined;

  const submit = async () => {
    setSubmitted(true);
    if (targetError || submitting) return;
    const body = new URLSearchParams({
      target: targetNode,
      online: online ? "1" : "0",
      "with-local-disks": withLocalDisks ? "1" : "0",
    });
    try {
      setSubmitting(true);
      setError(null);
      await requestResource(`/api/proxmox/nodes/${encodeURIComponent(vm.node)}/qemu/${vm.vmid}/migrate`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });
      onSubmitted();
    } catch (submitError) {
      setError(errorMessage(submitError, t("vms.list.migrate.failed")));
    } finally {
      setSubmitting(false);
    }
  };

  const close = () => { if (!submitting) onDismiss(); };

  return (
    <Modal
      visible
      onDismiss={close}
      header={t("vms.list.migrate.header")}
      closeAriaLabel={t("common.close")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>{t("vms.list.migrate.submit")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <SpaceBetween size="m">
          <Box variant="p">{formatMessage(t("vms.list.migrate.intro"), { name: vm.name || String(vm.vmid), node: vm.node })}</Box>
          <FormField label={t("vms.list.migrate.targetNode")} errorText={submitted ? targetError : undefined}>
            <Select
              selectedOption={nodeOptions.find((option) => option.value === targetNode) ?? null}
              onChange={({ detail }) => setTargetNode(String(detail.selectedOption.value ?? ""))}
              options={nodeOptions}
              placeholder={t("vms.list.chooseNode")}
              statusType={nodesLoading ? "loading" : "finished"}
              loadingText={t("vms.list.loadingNodes")}
              empty={t("vms.list.migrate.noOtherNodes")}
            />
          </FormField>
          <FormField label={t("vms.list.migrate.options")}>
            <SpaceBetween size="xs">
              <Checkbox checked={online} onChange={({ detail }) => setOnline(detail.checked)} description={t("vms.list.migrate.onlineDescription")}>
                {t("vms.list.migrate.online")}
              </Checkbox>
              <Checkbox checked={withLocalDisks} onChange={({ detail }) => setWithLocalDisks(detail.checked)} description={t("vms.list.migrate.localDisksDescription")}>
                {t("vms.list.migrate.localDisks")}
              </Checkbox>
            </SpaceBetween>
          </FormField>
          {error && <Alert type="error" header={t("vms.list.migrate.failed")}>{error}</Alert>}
        </SpaceBetween>
      </form>
    </Modal>
  );
}
