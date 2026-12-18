"use client";

import { useEffect, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import RadioGroup from "@cloudscape-design/components/radio-group";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { formatMessage } from "@/app/components/collection-states";
import { requestResource } from "@/app/lib/resource-request";
import { isValidVmid } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import { errorMessage, loadImageStorageOptions, loadNextVmid, loadOnlineNodeOptions } from "./guest-data";
import type { VmRow } from "./vm-table-config";

/** Clone one VM or template. Mirrors the clone request sent from the VM details page. */
export default function CloneVmModal({ vm, onDismiss, onSubmitted }: { vm: VmRow; onDismiss: () => void; onSubmitted: () => void }) {
  const { t } = useTranslation();
  const isTemplate = vm.template === 1;
  const [nodeOptions, setNodeOptions] = useState<SelectProps.Option[]>([]);
  const [nodesLoading, setNodesLoading] = useState(true);
  const [storageOptions, setStorageOptions] = useState<SelectProps.Option[]>([]);
  const [storagesLoading, setStoragesLoading] = useState(false);
  const [targetNode, setTargetNode] = useState(vm.node);
  const [newId, setNewId] = useState("");
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"full" | "linked">("full");
  const [storage, setStorage] = useState("");
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [nodes, nextId] = await Promise.all([loadOnlineNodeOptions(), loadNextVmid()]);
        if (cancelled) return;
        setNodeOptions(nodes);
        setNewId((current) => current || nextId);
        setTargetNode((current) => (nodes.some((node) => node.value === current) ? current : String(nodes[0]?.value ?? "")));
      } catch (loadError) {
        if (!cancelled) setError(errorMessage(loadError, t("vms.list.clone.failed")));
      } finally {
        if (!cancelled) setNodesLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [t]);

  useEffect(() => {
    if (!targetNode) return;
    let cancelled = false;
    const load = async () => {
      setStoragesLoading(true);
      try {
        const storages = await loadImageStorageOptions(targetNode);
        if (cancelled) return;
        setStorageOptions(storages);
        setStorage((current) => (storages.some((option) => option.value === current) ? current : ""));
      } catch (loadError) {
        if (!cancelled) {
          setStorageOptions([]);
          setStorage("");
          setError(errorMessage(loadError, t("vms.list.clone.failed")));
        }
      } finally {
        if (!cancelled) setStoragesLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [targetNode, t]);

  const newIdError = !isValidVmid(newId.trim()) ? t("vms.list.clone.newIdError") : undefined;
  const targetError = !targetNode ? t("vms.list.clone.targetNodeError") : undefined;

  const submit = async () => {
    setSubmitted(true);
    if (newIdError || targetError || submitting) return;
    const body = new URLSearchParams({ newid: newId.trim(), target: targetNode, full: mode === "linked" ? "0" : "1" });
    if (name.trim()) body.set("name", name.trim());
    if (storage && mode === "full") body.set("storage", storage);
    if (description.trim()) body.set("description", description.trim());
    try {
      setSubmitting(true);
      setError(null);
      await requestResource(`/api/proxmox/nodes/${encodeURIComponent(vm.node)}/qemu/${vm.vmid}/clone`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });
      onSubmitted();
    } catch (submitError) {
      setError(errorMessage(submitError, t("vms.list.clone.failed")));
    } finally {
      setSubmitting(false);
    }
  };

  const sameStorage: SelectProps.Option = { label: t("vms.list.clone.sameStorage"), value: "" };
  const selectedNode = nodeOptions.find((option) => option.value === targetNode) ?? null;
  const selectedStorage = storage ? storageOptions.find((option) => option.value === storage) ?? null : sameStorage;
  const close = () => { if (!submitting) onDismiss(); };

  return (
    <Modal
      visible
      onDismiss={close}
      header={isTemplate ? t("vms.list.clone.headerTemplate") : t("vms.list.clone.header")}
      closeAriaLabel={t("common.close")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>{t("vms.list.clone.submit")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <SpaceBetween size="m">
          <Box variant="p">{formatMessage(t("vms.list.clone.intro"), { name: vm.name || String(vm.vmid), vmid: vm.vmid })}</Box>
          <FormField label={t("vms.list.clone.targetNode")} description={t("vms.list.clone.targetNodeDescription")} errorText={submitted ? targetError : undefined}>
            <Select
              selectedOption={selectedNode}
              onChange={({ detail }) => setTargetNode(String(detail.selectedOption.value ?? ""))}
              options={nodeOptions}
              placeholder={t("vms.list.chooseNode")}
              statusType={nodesLoading ? "loading" : "finished"}
              loadingText={t("vms.list.loadingNodes")}
              empty={t("vms.list.noOnlineNodes")}
            />
          </FormField>
          <FormField label={t("vms.list.clone.newId")} constraintText={t("vms.list.clone.newIdConstraint")} errorText={submitted ? newIdError : undefined}>
            <Input value={newId} type="number" inputMode="numeric" onChange={({ detail }) => setNewId(detail.value)} />
          </FormField>
          <FormField label={<span>{t("vms.list.clone.name")} <i>{t("vms.list.optional")}</i></span>} constraintText={t("vms.list.clone.nameConstraint")}>
            <Input value={name} onChange={({ detail }) => setName(detail.value)} placeholder={t("vms.list.clone.namePlaceholder")} />
          </FormField>
          <FormField label={t("vms.list.clone.mode")}>
            <RadioGroup
              value={mode}
              onChange={({ detail }) => setMode(detail.value === "linked" ? "linked" : "full")}
              items={[
                { value: "full", label: t("vms.list.clone.full"), description: t("vms.list.clone.fullDescription") },
                { value: "linked", label: t("vms.list.clone.linked"), description: isTemplate ? t("vms.list.clone.linkedDescription") : t("vms.list.clone.linkedTemplateOnly"), disabled: !isTemplate },
              ]}
            />
          </FormField>
          <FormField label={t("vms.list.clone.storage")} description={t("vms.list.clone.storageDescription")}>
            <Select
              selectedOption={selectedStorage}
              onChange={({ detail }) => setStorage(String(detail.selectedOption.value ?? ""))}
              options={[sameStorage, ...storageOptions]}
              statusType={storagesLoading ? "loading" : "finished"}
              loadingText={t("vms.list.loadingStorage")}
              disabled={mode === "linked"}
            />
          </FormField>
          <FormField label={<span>{t("vms.list.clone.description")} <i>{t("vms.list.optional")}</i></span>}>
            <Textarea value={description} onChange={({ detail }) => setDescription(detail.value)} rows={2} />
          </FormField>
          {error && <Alert type="error" header={t("vms.list.clone.failed")}>{error}</Alert>}
        </SpaceBetween>
      </form>
    </Modal>
  );
}
