"use client";

import { useEffect, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { formatMessage } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { isValidVmid, setOptionalParameters } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { ClusterNextId, NodeSummary, StorageSummary, VmDetailData } from "./types";
import { encodeFormBody, errorText, fetchProxmox, getConfigStringValue, guestPath, optionValue, storageSupportsContent } from "./utils";

interface ModalProps {
  data: VmDetailData;
  vmid: number;
  name: string;
  onDismiss: () => void;
  onChanged: () => Promise<void>;
}

async function loadOnlineNodes(excludeNode?: string): Promise<SelectProps.Option[]> {
  const nodes = await fetchProxmox<NodeSummary[]>("/api/proxmox/nodes");
  return (nodes ?? [])
    .filter((node) => node.status === "online" && node.node !== excludeNode)
    .map((node) => ({ label: node.node, value: node.node }))
    .sort((left, right) => String(left.label).localeCompare(String(right.label)));
}

export function CloneModal({ data, vmid, template, onDismiss, onChanged }: ModalProps & { template: boolean }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const modeOptions: SelectProps.Option[] = [
    { label: t("vmDetail.clone.full"), value: "full", description: t("vmDetail.clone.fullDescription") },
    { label: t("vmDetail.clone.linked"), value: "linked", description: t("vmDetail.clone.linkedDescription"), disabled: !template },
  ];
  const [newId, setNewId] = useState("");
  const [name, setName] = useState("");
  const [nodes, setNodes] = useState<SelectProps.Option[]>([]);
  const [targetNode, setTargetNode] = useState<SelectProps.Option | null>(null);
  const [storages, setStorages] = useState<SelectProps.Option[]>([]);
  const [targetStorage, setTargetStorage] = useState<SelectProps.Option | null>(null);
  const [mode, setMode] = useState<SelectProps.Option | null>(modeOptions[0]);
  const [description, setDescription] = useState("");
  const [loadingNodes, setLoadingNodes] = useState(true);
  const [loadingStorages, setLoadingStorages] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadOnlineNodes(), fetchProxmox<number | string | ClusterNextId>("/api/proxmox/cluster/nextid")])
      .then(([options, nextId]) => {
        if (cancelled) return;
        const normalized = typeof nextId === "object" && nextId !== null && "vmid" in nextId ? nextId.vmid : nextId;
        setNodes(options);
        setTargetNode(options.find((option) => option.value === data.node) ?? options[0] ?? null);
        setNewId(normalized ? String(normalized) : "");
      })
      .catch((loadError) => { if (!cancelled) setError(errorText(loadError, t("vmDetail.clone.failed"))); })
      .finally(() => { if (!cancelled) setLoadingNodes(false); });
    return () => { cancelled = true; };
  }, [data.node, t]);

  const node = optionValue(targetNode);
  useEffect(() => {
    if (!node) return;
    let cancelled = false;
    // Storage choices depend on the target node; start its request when the node changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingStorages(true);
    fetchProxmox<StorageSummary[]>(`/api/proxmox/nodes/${encodeURIComponent(node)}/storage`)
      .then((items) => {
        if (cancelled) return;
        const options = (items ?? [])
          .filter((storage) => storageSupportsContent(storage, "images"))
          .map((storage) => ({ label: storage.storage, value: storage.storage }))
          .sort((left, right) => String(left.label).localeCompare(String(right.label)));
        setStorages(options);
        setTargetStorage((current) => (current && options.some((option) => option.value === current.value) ? current : null));
      })
      .catch((loadError) => {
        if (cancelled) return;
        setError(errorText(loadError, t("vmDetail.clone.failed")));
        setStorages([]);
        setTargetStorage(null);
      })
      .finally(() => { if (!cancelled) setLoadingStorages(false); });
    return () => { cancelled = true; };
  }, [node, t]);

  const idError = submitted && !isValidVmid(newId.trim()) ? t("vmDetail.clone.idError") : undefined;
  const nodeError = submitted && !node ? t("vmDetail.clone.nodeRequired") : undefined;

  const save = async () => {
    setSubmitted(true);
    const id = newId.trim();
    if (!isValidVmid(id) || !node) return;
    try {
      setSaving(true);
      setError(null);
      const full = optionValue(mode) !== "linked";
      const body = new URLSearchParams({ newid: id, target: node, full: full ? "1" : "0" });
      if (name.trim()) body.set("name", name.trim());
      if (full && optionValue(targetStorage)) body.set("storage", optionValue(targetStorage));
      if (description.trim()) body.set("description", description.trim());
      await fetchProxmox(guestPath(data.node, vmid, "/clone"), { method: "POST", ...encodeFormBody(body) });
      addSuccess(formatMessage(t("vmDetail.clone.started"), { id: vmid, newId: id }));
      onDismiss();
      await onChanged();
    } catch (cloneError) {
      setError(errorText(cloneError, t("vmDetail.clone.failed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal visible size="medium" header={t("vmDetail.clone.header")} submitLabel={t("vmDetail.clone.submit")} loading={saving} error={error} onDismiss={onDismiss} onSubmit={() => void save()}>
      <FormField label={t("vmDetail.clone.newId")} description={t("vmDetail.clone.newIdDescription")} errorText={idError}>
        <Input type="number" inputMode="numeric" value={newId} onChange={({ detail }) => setNewId(detail.value)} />
      </FormField>
      <FormField label={<>{t("vmDetail.clone.name")} <i>- {t("vmDetail.optional")}</i></>}>
        <Input value={name} placeholder={t("vmDetail.clone.namePlaceholder")} onChange={({ detail }) => setName(detail.value)} />
      </FormField>
      <FormField label={t("vmDetail.clone.targetNode")} errorText={nodeError}>
        <Select
          selectedOption={targetNode}
          onChange={({ detail }) => { setTargetNode(detail.selectedOption); setTargetStorage(null); setStorages([]); }}
          options={nodes}
          placeholder={t("vmDetail.chooseNode")}
          statusType={loadingNodes ? "loading" : "finished"}
          loadingText={t("vmDetail.loadingNodes")}
          empty={t("vmDetail.noOnlineNodes")}
        />
      </FormField>
      <FormField label={t("vmDetail.clone.mode")} description={template ? t("vmDetail.clone.modeDescriptionTemplate") : t("vmDetail.clone.modeDescription")}>
        <Select selectedOption={mode} onChange={({ detail }) => setMode(detail.selectedOption)} options={modeOptions} />
      </FormField>
      <FormField label={<>{t("vmDetail.clone.storage")} <i>- {t("vmDetail.optional")}</i></>} description={t("vmDetail.clone.storageDescription")}>
        <Select
          selectedOption={targetStorage}
          onChange={({ detail }) => setTargetStorage(detail.selectedOption)}
          options={storages}
          placeholder={t("vmDetail.clone.sameStorage")}
          statusType={loadingStorages ? "loading" : "finished"}
          loadingText={t("vmDetail.loadingStorage")}
          empty={t("vmDetail.clone.noStorage")}
          disabled={optionValue(mode) === "linked"}
        />
      </FormField>
      <FormField label={<>{t("vmDetail.clone.description")} <i>- {t("vmDetail.optional")}</i></>}>
        <Textarea value={description} rows={3} placeholder={t("vmDetail.clone.descriptionPlaceholder")} onChange={({ detail }) => setDescription(detail.value)} />
      </FormField>
    </FormModal>
  );
}

export function MigrateModal({ data, vmid, running, onDismiss, onChanged }: ModalProps & { running: boolean }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [nodes, setNodes] = useState<SelectProps.Option[]>([]);
  const [targetNode, setTargetNode] = useState<SelectProps.Option | null>(null);
  const [online, setOnline] = useState(running);
  const [withLocalDisks, setWithLocalDisks] = useState(true);
  const [loadingNodes, setLoadingNodes] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadOnlineNodes(data.node)
      .then((options) => { if (!cancelled) { setNodes(options); setTargetNode(options[0] ?? null); } })
      .catch((loadError) => { if (!cancelled) setError(errorText(loadError, t("vmDetail.migrate.failed"))); })
      .finally(() => { if (!cancelled) setLoadingNodes(false); });
    return () => { cancelled = true; };
  }, [data.node, t]);

  const save = async () => {
    setSubmitted(true);
    const target = optionValue(targetNode);
    if (!target) return;
    try {
      setSaving(true);
      setError(null);
      const body = new URLSearchParams({ target, online: online ? "1" : "0", "with-local-disks": withLocalDisks ? "1" : "0" });
      await fetchProxmox(guestPath(data.node, vmid, "/migrate"), { method: "POST", ...encodeFormBody(body) });
      addSuccess(formatMessage(t("vmDetail.migrate.started"), { id: vmid, node: target }));
      onDismiss();
      await onChanged();
    } catch (migrateError) {
      setError(errorText(migrateError, t("vmDetail.migrate.failed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal visible header={t("vmDetail.migrate.header")} submitLabel={t("vmDetail.migrate.submit")} loading={saving} error={error} onDismiss={onDismiss} onSubmit={() => void save()}>
      <FormField label={t("vmDetail.migrate.sourceNode")}>
        <Box>{data.node}</Box>
      </FormField>
      <FormField label={t("vmDetail.migrate.targetNode")} errorText={submitted && !optionValue(targetNode) ? t("vmDetail.migrate.nodeRequired") : undefined}>
        <Select
          selectedOption={targetNode}
          onChange={({ detail }) => setTargetNode(detail.selectedOption)}
          options={nodes}
          placeholder={t("vmDetail.chooseNode")}
          statusType={loadingNodes ? "loading" : "finished"}
          loadingText={t("vmDetail.loadingNodes")}
          empty={t("vmDetail.migrate.noOtherNodes")}
        />
      </FormField>
      <Checkbox checked={online} description={t("vmDetail.migrate.onlineDescription")} onChange={({ detail }) => setOnline(detail.checked)}>
        {t("vmDetail.migrate.online")}
      </Checkbox>
      <Checkbox checked={withLocalDisks} description={t("vmDetail.migrate.localDisksDescription")} onChange={({ detail }) => setWithLocalDisks(detail.checked)}>
        {t("vmDetail.migrate.localDisks")}
      </Checkbox>
    </FormModal>
  );
}

export function NotesModal({ data, vmid, onDismiss, onChanged }: ModalProps) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [notes, setNotes] = useState(getConfigStringValue(data.config.description));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    try {
      setSaving(true);
      setError(null);
      const params = new URLSearchParams();
      setOptionalParameters(params, { description: notes }, true);
      await fetchProxmox(guestPath(data.node, vmid, "/config"), { method: "PUT", ...encodeFormBody(params) });
      addSuccess(formatMessage(t("vmDetail.notes.updated"), { id: vmid }));
      onDismiss();
      await onChanged();
    } catch (saveError) {
      setError(errorText(saveError, t("vmDetail.notes.failed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal visible size="medium" header={t("vmDetail.notes.header")} submitLabel={t("vmDetail.saveChanges")} loading={saving} error={error} onDismiss={onDismiss} onSubmit={() => void save()}>
      <FormField label={t("vmDetail.notes.label")} description={t("vmDetail.notes.description")} stretch>
        <Textarea value={notes} rows={8} placeholder={t("vmDetail.notes.placeholder")} onChange={({ detail }) => setNotes(detail.value)} />
      </FormField>
    </FormModal>
  );
}

export function ConvertToTemplateModal({ data, vmid, name, onDismiss, onChanged }: ModalProps) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const convert = async () => {
    try {
      setSaving(true);
      setError(null);
      await fetchProxmox(guestPath(data.node, vmid, "/template"), { method: "POST", ...encodeFormBody(new URLSearchParams()) });
      addSuccess(formatMessage(t("vmDetail.template.started"), { name }));
      onDismiss();
      await onChanged();
    } catch (convertError) {
      setError(errorText(convertError, t("vmDetail.template.failed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible
      header={t("vmDetail.template.header")}
      closeAriaLabel={t("common.close")}
      onDismiss={() => { if (!saving) onDismiss(); }}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={saving} onClick={onDismiss}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={saving} onClick={() => void convert()}>{t("vmDetail.template.submit")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box>{formatMessage(t("vmDetail.template.confirm"), { name })}</Box>
        <Alert type="warning">{t("vmDetail.template.warning")}</Alert>
        {error && <Alert type="error">{error}</Alert>}
      </SpaceBetween>
    </Modal>
  );
}

export function DeleteVmModal({ data, vmid, name, onDismiss, onDeleted }: ModalProps & { onDeleted: () => void }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [purge, setPurge] = useState(true);
  const [destroyUnreferenced, setDestroyUnreferenced] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    try {
      setDeleting(true);
      setError(null);
      const query = new URLSearchParams();
      if (purge) query.set("purge", "1");
      if (destroyUnreferenced) query.set("destroy-unreferenced-disks", "1");
      const suffix = query.toString() ? `?${query.toString()}` : "";
      await fetchProxmox(guestPath(data.node, vmid, suffix), { method: "DELETE" });
      addSuccess(formatMessage(t("vmDetail.delete.started"), { name }));
      onDeleted();
    } catch (deleteError) {
      setError(errorText(deleteError, t("vmDetail.delete.failed")));
      setDeleting(false);
    }
  };

  return (
    <DeleteModal
      visible
      requireConfirmation
      header={t("vmDetail.delete.header")}
      resourceNames={[name]}
      consequences={t("vmDetail.delete.consequences")}
      loading={deleting}
      onDismiss={onDismiss}
      onConfirm={() => void remove()}
    >
      <SpaceBetween size="xs">
        <Checkbox checked={purge} onChange={({ detail }) => setPurge(detail.checked)} description={t("vmDetail.delete.purgeDescription")}>
          {t("vmDetail.delete.purge")}
        </Checkbox>
        <Checkbox checked={destroyUnreferenced} onChange={({ detail }) => setDestroyUnreferenced(detail.checked)} description={t("vmDetail.delete.unreferencedDescription")}>
          {t("vmDetail.delete.unreferenced")}
        </Checkbox>
      </SpaceBetween>
      {error && <Alert type="error">{error}</Alert>}
    </DeleteModal>
  );
}
