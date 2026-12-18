"use client";

import { useMemo, useState } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { isStorageActive } from "@/app/lib/resource-api";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { hasStorageContent, type ClusterResource, type PveStorage } from "./backup-data";

function optionValue(option: SelectProps.Option | null) {
  return typeof option?.value === "string" ? option.value : "";
}

/** Back up one VM or container now (POST /nodes/{node}/vzdump). */
export default function CreateBackupModal({ resources, storages, onDismiss, onStarted }: {
  resources: ClusterResource[];
  storages: PveStorage[];
  onDismiss: () => void;
  onStarted: () => void;
}) {
  const { t } = useTranslation();
  const { addSuccess, trackTask } = useNotifications();
  const [resourceValue, setResourceValue] = useState("");
  const [storageValue, setStorageValue] = useState("");
  const [compression, setCompression] = useState("zstd");
  const [mode, setMode] = useState("snapshot");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<{ resource?: string; storage?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resourceOptions = useMemo<SelectProps.Option[]>(() => resources.map((resource) => ({
    label: `${resource.vmid} (${resource.name ?? t("backups.unnamedResource")})`,
    description: `${resource.type === "lxc" ? t("backups.guestTypes.lxc") : t("backups.guestTypes.qemu")} · ${resource.node}`,
    value: JSON.stringify({ vmid: resource.vmid, node: resource.node, type: resource.type, name: resource.name ?? "" }),
  })), [resources, t]);

  const selectedResource = useMemo(() => {
    if (!resourceValue) return null;
    try {
      return JSON.parse(resourceValue) as { vmid: number; node: string; type: string; name: string };
    } catch {
      return null;
    }
  }, [resourceValue]);

  const storageOptions = useMemo<SelectProps.Option[]>(() => {
    if (!selectedResource?.node) return [];
    return storages
      .filter((storage) => storage.node === selectedResource.node && isStorageActive(storage) && hasStorageContent(storage, "backup"))
      .sort((a, b) => a.storage.localeCompare(b.storage))
      .map((storage) => ({ label: storage.storage, description: storage.node, value: storage.storage }));
  }, [selectedResource, storages]);

  const selectedStorage = storageOptions.find((option) => option.value === storageValue) ?? storageOptions[0] ?? null;

  const compressionOptions: SelectProps.Option[] = [
    { label: t("backups.compressionZstd"), value: "zstd", description: t("backups.create.zstdDescription") },
    { label: t("backups.compressionLzo"), value: "lzo" },
    { label: t("backups.compressionGzip"), value: "gzip" },
    { label: t("backups.compressionNone"), value: "0" },
  ];
  const modeOptions: SelectProps.Option[] = [
    { label: t("backups.modeSnapshot"), value: "snapshot", description: t("backups.create.snapshotDescription") },
    { label: t("backups.modeSuspend"), value: "suspend", description: t("backups.create.suspendDescription") },
    { label: t("backups.modeStop"), value: "stop", description: t("backups.create.stopDescription") },
  ];

  const close = () => {
    if (!submitting) onDismiss();
  };

  const submit = async () => {
    if (submitting) return;
    const nextErrors = {
      resource: selectedResource ? undefined : t("backups.resourceRequired"),
      storage: selectedResource && !optionValue(selectedStorage) ? t("backups.backupStorageRequired") : undefined,
    };
    setErrors(nextErrors);
    setSubmitError(null);
    if (!selectedResource || nextErrors.storage) return;
    const storage = optionValue(selectedStorage);

    try {
      setSubmitting(true);
      const body = new URLSearchParams({
        vmid: String(selectedResource.vmid),
        storage,
        compress: compression || "zstd",
        mode: mode || "snapshot",
      });
      if (notes.trim()) body.set("notes-template", notes.trim());

      const upid = await requestResource<string>(`/api/proxmox/nodes/${selectedResource.node}/vzdump`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });
      if (upid) trackTask(upid, selectedResource.node, formatMessage(t("backups.backupTaskStarted"), { vmid: selectedResource.vmid }));
      else addSuccess(formatMessage(t("backups.backupQueued"), { vmid: selectedResource.vmid }));
      onStarted();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : t("backups.failedToCreate"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible
      onDismiss={close}
      closeAriaLabel={t("common.close")}
      header={t("backups.backUpNow")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>{t("backups.backUpNow")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Form errorText={submitError} errorIconAriaLabel={t("common.error")}>
          <SpaceBetween size="m">
            <Box variant="p">{t("backups.createModalDescription")}</Box>
            <FormField label={t("backups.create.guest")} errorText={errors.resource}>
              <Select
                selectedOption={resourceOptions.find((option) => option.value === resourceValue) ?? null}
                onChange={({ detail }) => { setResourceValue(optionValue(detail.selectedOption)); setStorageValue(""); setErrors({}); }}
                options={resourceOptions}
                filteringType="auto"
                placeholder={t("backups.selectResourcePlaceholder")}
                empty={t("backups.noResourcesAvailable")}
              />
            </FormField>
            <FormField label={t("backups.targetStorage")} description={t("backups.create.storageDescription")} errorText={errors.storage}>
              <Select
                selectedOption={selectedStorage}
                onChange={({ detail }) => { setStorageValue(optionValue(detail.selectedOption)); setErrors((current) => ({ ...current, storage: undefined })); }}
                options={storageOptions}
                disabled={!selectedResource}
                placeholder={selectedResource ? t("backups.selectBackupStoragePlaceholder") : t("backups.selectResourceFirst")}
                empty={t("backups.noBackupStorageAvailable")}
              />
            </FormField>
            <FormField label={t("backups.backupMode")} info={<InfoLink helpId="backups.modes" />}>
              <Select
                selectedOption={modeOptions.find((option) => option.value === mode) ?? modeOptions[0]}
                onChange={({ detail }) => setMode(optionValue(detail.selectedOption))}
                options={modeOptions}
              />
            </FormField>
            <FormField label={t("backups.compressionMode")}>
              <Select
                selectedOption={compressionOptions.find((option) => option.value === compression) ?? compressionOptions[0]}
                onChange={({ detail }) => setCompression(optionValue(detail.selectedOption))}
                options={compressionOptions}
              />
            </FormField>
            <FormField label={<>{t("backups.notesLabel")} <i>{t("backups.create.optional")}</i></>} description={t("backups.create.notesDescription")}>
              <Textarea
                value={notes}
                onChange={({ detail }) => setNotes(detail.value)}
                placeholder={t("backups.notesPlaceholder")}
                rows={2}
              />
            </FormField>
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
