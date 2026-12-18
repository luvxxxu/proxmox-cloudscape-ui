"use client";

import { useEffect, useState } from "react";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import RadioGroup from "@cloudscape-design/components/radio-group";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import Textarea from "@cloudscape-design/components/textarea";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { isValidVmid } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { ContainerScope } from "./types";
import { containerPath, encodeFormBody, errorText, fetchProxmox, optionValue, storageSupportsContent } from "./utils";

interface NodeSummary { node: string; status: string }
interface StorageSummary { storage: string; content?: string; active?: number; enabled?: number }

/** Online nodes as select options, sorted by name. */
export async function loadOnlineNodes(signal: AbortSignal, exclude?: string): Promise<SelectProps.Option[]> {
  const nodes = await fetchProxmox<NodeSummary[]>("/api/proxmox/nodes", { signal });
  return (nodes ?? [])
    .filter((node) => node.status === "online" && node.node !== exclude)
    .map((node) => ({ label: node.node, value: node.node }))
    .sort((left, right) => String(left.label).localeCompare(String(right.label)));
}

/** Clone the container. Mount it only while open so every clone starts from fresh defaults. */
export default function CloneModal({ scope, onDismiss, onCloned }: { scope: ContainerScope; onDismiss: () => void; onCloned: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [nodes, setNodes] = useState<SelectProps.Option[]>([]);
  const [loadingNodes, setLoadingNodes] = useState(true);
  const [newId, setNewId] = useState("");
  const [hostname, setHostname] = useState("");
  const [targetNode, setTargetNode] = useState<SelectProps.Option | null>(null);
  const [storages, setStorages] = useState<SelectProps.Option[]>([]);
  const [loadingStorages, setLoadingStorages] = useState(false);
  const [targetStorage, setTargetStorage] = useState<SelectProps.Option | null>(null);
  const [mode, setMode] = useState("full");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [validated, setValidated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [nodeOptions, nextId] = await Promise.all([
          loadOnlineNodes(controller.signal),
          fetchProxmox<number | string | { vmid?: number | string }>("/api/proxmox/cluster/nextid", { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        const normalizedId = typeof nextId === "object" && nextId !== null ? nextId.vmid : nextId;
        setNodes(nodeOptions);
        setTargetNode(nodeOptions.find((node) => node.value === scope.node) ?? nodeOptions[0] ?? null);
        setNewId(normalizedId ? String(normalizedId) : "");
      } catch (loadError) {
        if (!controller.signal.aborted) setError(errorText(loadError, t("containerDetail.clone.failed")));
      } finally {
        if (!controller.signal.aborted) setLoadingNodes(false);
      }
    })();
    return () => controller.abort();
  }, [scope.node, t]);

  const node = optionValue(targetNode);
  useEffect(() => {
    if (!node) return;
    const controller = new AbortController();
    void (async () => {
      setLoadingStorages(true);
      try {
        const list = await fetchProxmox<StorageSummary[]>(`/api/proxmox/nodes/${encodeURIComponent(node)}/storage`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const options = (list ?? [])
          .filter((storage) => storageSupportsContent(storage, "rootdir"))
          .map((storage) => ({ label: storage.storage, value: storage.storage }))
          .sort((left, right) => String(left.label).localeCompare(String(right.label)));
        setStorages(options);
        setTargetStorage((current) => current && options.some((option) => option.value === current.value) ? current : null);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(errorText(loadError, t("containerDetail.clone.failed")));
        setStorages([]);
        setTargetStorage(null);
      } finally {
        if (!controller.signal.aborted) setLoadingStorages(false);
      }
    })();
    return () => controller.abort();
  }, [node, t]);

  const idError = validated && !isValidVmid(newId) ? t("containerDetail.clone.newIdError") : undefined;
  const nodeError = validated && !node ? t("containerDetail.clone.targetNodeError") : undefined;

  const submit = async () => {
    setValidated(true);
    const id = newId.trim();
    if (!isValidVmid(id) || !node) return;
    try {
      setSubmitting(true);
      setError(null);
      const body = new URLSearchParams({ newid: id, target: node, full: mode === "linked" ? "0" : "1" });
      if (hostname.trim()) body.set("hostname", hostname.trim());
      const storage = optionValue(targetStorage);
      if (storage) body.set("storage", storage);
      if (notes.trim()) body.set("description", notes.trim());
      await fetchProxmox(`${containerPath(scope.node, scope.vmid)}/clone`, { method: "POST", ...encodeFormBody(body) });
      addSuccess(formatMessage(t("containerDetail.clone.started"), { id: scope.vmid, newId: id }));
      onDismiss();
      await onCloned();
    } catch (submitError) {
      setError(errorText(submitError, t("containerDetail.clone.failed")));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      visible
      header={t("containerDetail.clone.title")}
      submitLabel={t("containerDetail.clone.submit")}
      loading={submitting}
      error={error}
      errorHeader={t("containerDetail.clone.failed")}
      onDismiss={onDismiss}
      onSubmit={() => void submit()}
    >
      <FormField label={t("containerDetail.clone.newId")} description={t("containerDetail.clone.newIdDescription")} errorText={idError}>
        <Input type="number" inputMode="numeric" value={newId} onChange={({ detail }) => setNewId(detail.value)} />
      </FormField>
      <FormField label={t("containerDetail.clone.hostname")} description={t("containerDetail.clone.hostnameDescription")}>
        <Input value={hostname} placeholder={t("containerDetail.clone.hostnamePlaceholder")} onChange={({ detail }) => setHostname(detail.value)} />
      </FormField>
      <FormField label={t("containerDetail.clone.targetNode")} errorText={nodeError}>
        <Select
          selectedOption={targetNode}
          onChange={({ detail }) => setTargetNode(detail.selectedOption)}
          options={nodes}
          placeholder={t("containerDetail.clone.targetNodePlaceholder")}
          statusType={loadingNodes ? "loading" : "finished"}
          loadingText={t("containerDetail.clone.loadingNodes")}
          empty={t("containerDetail.clone.noNodes")}
        />
      </FormField>
      <FormField label={t("containerDetail.clone.targetStorage")} description={t("containerDetail.clone.targetStorageDescription")}>
        <Select
          selectedOption={targetStorage}
          onChange={({ detail }) => setTargetStorage(detail.selectedOption)}
          options={storages}
          placeholder={t("containerDetail.clone.sameStorage")}
          statusType={loadingStorages ? "loading" : "finished"}
          loadingText={t("containerDetail.clone.loadingStorage")}
          empty={t("containerDetail.clone.sameStorage")}
        />
      </FormField>
      <FormField label={t("containerDetail.clone.mode")} info={<InfoLink helpId="containerDetail.clone" />}>
        <RadioGroup
          value={mode}
          onChange={({ detail }) => setMode(detail.value)}
          items={[
            { value: "full", label: t("containerDetail.clone.full"), description: t("containerDetail.clone.fullDescription") },
            { value: "linked", label: t("containerDetail.clone.linked"), description: t("containerDetail.clone.linkedDescription") },
          ]}
        />
      </FormField>
      <FormField label={t("containerDetail.clone.notes")}>
        <Textarea value={notes} placeholder={t("containerDetail.clone.notesPlaceholder")} onChange={({ detail }) => setNotes(detail.value)} rows={3} />
      </FormField>
    </FormModal>
  );
}
