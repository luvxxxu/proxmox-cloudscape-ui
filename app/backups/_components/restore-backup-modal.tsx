"use client";

import { useMemo, useState } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { buildRestoreParameters, isStorageActive, isValidVmid } from "@/app/lib/resource-api";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { formatTimestamp } from "../../storage/_components/collection-utils";
import { hasStorageContent, type BackupRow, type ClusterResource, type PveStorage } from "./backup-data";

function optionValue(option: SelectProps.Option | null) {
  return typeof option?.value === "string" ? option.value : "";
}

/** Restore a backup to a new or the original guest ID (POST /nodes/{node}/qemu or /lxc). */
export default function RestoreBackupModal({ backup, resources, storages, onDismiss, onStarted }: {
  backup: BackupRow;
  resources: ClusterResource[];
  storages: PveStorage[];
  onDismiss: () => void;
  onStarted: () => void;
}) {
  const { t } = useTranslation();
  const { addSuccess, trackTask } = useNotifications();
  // Shared storage backups can be restored from any node that reaches the storage. Prefer the guest's current node.
  const guestNode = resources.find((resource) => resource.vmid === backup.vmid)?.node;
  const [node, setNode] = useState(guestNode && backup.nodes.includes(guestNode) ? guestNode : backup.node);
  const [storageValue, setStorageValue] = useState("");
  const [vmid, setVmid] = useState(backup.vmid ? String(backup.vmid) : "");
  const [errors, setErrors] = useState<{ storage?: string; vmid?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const storageOptions = useMemo<SelectProps.Option[]>(() => {
    const preferredContent = backup.guestType === "lxc" ? "rootdir" : "images";
    return storages
      .filter((storage) => storage.node === node && isStorageActive(storage) && hasStorageContent(storage, preferredContent))
      .sort((a, b) => a.storage.localeCompare(b.storage))
      .map((storage) => ({ label: storage.storage, description: storage.node, value: storage.storage }));
  }, [backup.guestType, node, storages]);
  const selectedStorage = storageOptions.find((option) => option.value === storageValue) ?? storageOptions[0] ?? null;
  const nodeOptions = backup.nodes.map((name) => ({ label: name, value: name }));

  const close = () => {
    if (!submitting) onDismiss();
  };

  const submit = async () => {
    if (submitting) return;
    const storage = optionValue(selectedStorage);
    const nextVmid = vmid.trim() || String(backup.vmid);
    const nextErrors = {
      storage: storage ? undefined : t("backups.restoreStorageRequired"),
      vmid: isValidVmid(nextVmid) ? undefined : t("backups.invalidVmid"),
    };
    setErrors(nextErrors);
    setSubmitError(null);
    if (nextErrors.storage || nextErrors.vmid) return;

    const path = backup.guestType === "lxc"
      ? `/api/proxmox/nodes/${node}/lxc`
      : backup.guestType === "qemu"
        ? `/api/proxmox/nodes/${node}/qemu`
        : "";
    if (!path) {
      setSubmitError(t("backups.unknownBackupType"));
      return;
    }

    try {
      setSubmitting(true);
      const body = buildRestoreParameters(backup.guestType, nextVmid, backup.volid, storage);
      const upid = await requestResource<string>(path, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });
      if (upid) trackTask(upid, node, formatMessage(t("backups.restoreTaskStarted"), { vmid: nextVmid }));
      else addSuccess(formatMessage(t("backups.restoreQueued"), { vmid: nextVmid }));
      onStarted();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : t("backups.failedToRestore"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible
      onDismiss={close}
      closeAriaLabel={t("common.close")}
      header={t("backups.restoreModalTitle")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>{t("backups.restore")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Form errorText={submitError} errorIconAriaLabel={t("common.error")}>
          <SpaceBetween size="m">
            <Box variant="p">{t("backups.restoreModalDescription")}</Box>
            <KeyValuePairs
              columns={2}
              items={[
                { label: t("backups.columns.backup"), value: backup.name },
                { label: t("backups.columns.guest"), value: backup.vmid ? String(backup.vmid) : "-" },
                { label: t("backups.storage"), value: backup.storage },
                { label: t("backups.columns.created"), value: formatTimestamp(backup.ctime) },
              ]}
            />
            {nodeOptions.length > 1 ? (
              <FormField label={t("backups.restoreForm.node")} description={t("backups.restoreForm.nodeDescription")}>
                <Select
                  selectedOption={nodeOptions.find((option) => option.value === node) ?? null}
                  options={nodeOptions}
                  onChange={({ detail }) => { setNode(optionValue(detail.selectedOption)); setStorageValue(""); }}
                />
              </FormField>
            ) : null}
            <FormField label={t("backups.targetStorage")} description={t("backups.restoreForm.storageDescription")} errorText={errors.storage}>
              <Select
                selectedOption={selectedStorage}
                onChange={({ detail }) => { setStorageValue(optionValue(detail.selectedOption)); setErrors((current) => ({ ...current, storage: undefined })); }}
                options={storageOptions}
                placeholder={t("backups.selectRestoreStoragePlaceholder")}
                empty={t("backups.noRestoreStorageAvailable")}
              />
            </FormField>
            <FormField label={t("backups.newVmid")} description={t("backups.newVmidDescription")} errorText={errors.vmid}>
              <Input
                value={vmid}
                onChange={({ detail }) => { setVmid(detail.value); setErrors((current) => ({ ...current, vmid: undefined })); }}
                placeholder={t("backups.newVmidPlaceholder")}
                inputMode="numeric"
              />
            </FormField>
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
