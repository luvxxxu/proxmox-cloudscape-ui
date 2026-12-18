"use client";

import { useEffect, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import RadioGroup from "@cloudscape-design/components/radio-group";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { formatMessage } from "@/app/components/collection-states";
import { ResourceStatus } from "@/app/components/resource-status";
import { requestResource } from "@/app/lib/resource-request";
import { isStorageActive, isValidVmid } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import { containerLabel, isRunning, isTemplate, type PveContainer } from "./container-table";

interface NodeSummary { node: string; status: string }
interface StorageSummary { storage: string; content?: string; active?: number; enabled?: number }

const FORM_HEADERS = { "Content-Type": "application/x-www-form-urlencoded" };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

async function loadOnlineNodes(exclude?: string): Promise<SelectProps.Option[]> {
  const nodes = await requestResource<NodeSummary[]>("/api/proxmox/nodes");
  return (nodes ?? [])
    .filter((node) => node.status === "online" && node.node !== exclude)
    .map((node) => ({ label: node.node, value: node.node }))
    .sort((left, right) => String(left.label).localeCompare(String(right.label)));
}

async function loadNextId(): Promise<string> {
  const nextId = await requestResource<number | string | { vmid?: number | string }>("/api/proxmox/cluster/nextid");
  const value = typeof nextId === "object" && nextId !== null && "vmid" in nextId ? nextId.vmid : nextId;
  return value ? String(value) : "";
}

function OptionalLabel({ label }: { label: string }) {
  const { t } = useTranslation();
  return <span>{label} <i>- {t("containers.list.optional")}</i></span>;
}

function ModalFooter({ busy, submitLabel, onCancel, onSubmit }: { busy: boolean; submitLabel: string; onCancel: () => void; onSubmit: () => void }) {
  const { t } = useTranslation();
  return (
    <Box float="right">
      <SpaceBetween direction="horizontal" size="xs">
        <Button variant="link" disabled={busy} onClick={onCancel}>{t("containers.list.cancel")}</Button>
        <Button variant="primary" loading={busy} onClick={onSubmit}>{submitLabel}</Button>
      </SpaceBetween>
    </Box>
  );
}

interface ModalProps {
  container: PveContainer | null;
  onDismiss: () => void;
  /** Called after Proxmox accepts the request, with the success message to show. */
  onDone: (message: string) => void;
}

/** Clone one container: POST /nodes/{node}/lxc/{vmid}/clone. */
export function CloneContainerModal(props: ModalProps) {
  return props.container ? <CloneContainerForm key={props.container.vmid} {...props} container={props.container} /> : null;
}

function CloneContainerForm({ container, onDismiss, onDone }: ModalProps & { container: PveContainer }) {
  const { t } = useTranslation();
  const [newId, setNewId] = useState("");
  const [hostname, setHostname] = useState("");
  const [nodes, setNodes] = useState<SelectProps.Option[]>([]);
  const [nodesStatus, setNodesStatus] = useState<"loading" | "finished" | "error">("loading");
  const [targetNode, setTargetNode] = useState<SelectProps.Option | null>(null);
  const [storages, setStorages] = useState<SelectProps.Option[]>([]);
  const [storagesStatus, setStoragesStatus] = useState<"loading" | "finished" | "error">("finished");
  const [targetStorage, setTargetStorage] = useState<SelectProps.Option | null>(null);
  const [mode, setMode] = useState<"full" | "linked">("full");
  const [description, setDescription] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNodes, setReloadNodes] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const [online, nextId] = await Promise.all([loadOnlineNodes(), loadNextId()]);
        if (cancelled) return;
        setNodes(online);
        setNodesStatus("finished");
        setTargetNode((current) => current ?? online.find((option) => option.value === container.node) ?? online[0] ?? null);
        setNewId((current) => current || nextId);
      } catch {
        if (!cancelled) setNodesStatus("error");
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [container.node, reloadNodes]);

  const node = targetNode?.value ?? "";
  useEffect(() => {
    if (!node) return;
    let cancelled = false;
    const run = async () => {
      setStoragesStatus("loading");
      try {
        const list = await requestResource<StorageSummary[]>(`/api/proxmox/nodes/${encodeURIComponent(node)}/storage`);
        if (cancelled) return;
        const options = (list ?? [])
          .filter((storage) => isStorageActive(storage) && (storage.content ?? "").split(",").map((entry) => entry.trim()).includes("rootdir"))
          .map((storage) => ({ label: storage.storage, value: storage.storage }))
          .sort((left, right) => String(left.label).localeCompare(String(right.label)));
        setStorages(options);
        setStoragesStatus("finished");
        setTargetStorage((current) => (current && options.some((option) => option.value === current.value) ? current : null));
      } catch {
        if (!cancelled) setStoragesStatus("error");
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [node]);

  const newIdError = submitted && !isValidVmid(newId) ? t("containers.list.cloneModal.newIdInvalid") : undefined;
  const nodeError = submitted && !node ? t("containers.list.cloneModal.targetNodeRequired") : undefined;
  const linked = isTemplate(container) && mode === "linked";

  const submit = async () => {
    setSubmitted(true);
    if (busy || !isValidVmid(newId) || !node) return;
    const id = newId.trim();
    const body = new URLSearchParams({ newid: id, target: node, full: linked ? "0" : "1" });
    if (hostname.trim()) body.set("hostname", hostname.trim());
    if (!linked && targetStorage?.value) body.set("storage", targetStorage.value);
    if (description.trim()) body.set("description", description.trim());
    try {
      setBusy(true);
      setError(null);
      await requestResource(`/api/proxmox/nodes/${encodeURIComponent(container.node)}/lxc/${container.vmid}/clone`, { method: "POST", headers: FORM_HEADERS, body: body.toString() });
      onDone(formatMessage(t("containers.list.cloneModal.started"), { id: container.vmid, newId: id }));
    } catch (cloneError) {
      setError(errorMessage(cloneError, t("containers.list.cloneModal.failed")));
    } finally {
      setBusy(false);
    }
  };

  const close = () => { if (!busy) onDismiss(); };

  return (
    <Modal
      visible
      onDismiss={close}
      header={t("containers.list.cloneModal.header")}
      closeAriaLabel={t("common.close")}
      footer={<ModalFooter busy={busy} submitLabel={t("containers.list.cloneModal.submit")} onCancel={close} onSubmit={() => void submit()} />}
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <SpaceBetween size="m">
          <KeyValuePairs columns={2} items={[
            { label: t("containers.list.cloneModal.source"), value: containerLabel(container) },
            { label: t("containers.list.columns.node"), value: container.node },
          ]} />
          <FormField label={t("containers.list.cloneModal.newId")} description={t("containers.list.cloneModal.newIdDescription")} errorText={newIdError}>
            <Input value={newId} type="number" inputMode="numeric" onChange={({ detail }) => setNewId(detail.value)} />
          </FormField>
          <FormField label={<OptionalLabel label={t("containers.list.cloneModal.hostname")} />}>
            <Input value={hostname} placeholder={t("containers.list.cloneModal.hostnamePlaceholder")} onChange={({ detail }) => setHostname(detail.value)} />
          </FormField>
          <FormField label={t("containers.list.cloneModal.targetNode")} description={t("containers.list.cloneModal.targetNodeDescription")} errorText={nodeError}>
            <Select
              selectedOption={targetNode}
              onChange={({ detail }) => setTargetNode(detail.selectedOption)}
              options={nodes}
              placeholder={t("containers.list.cloneModal.targetNodePlaceholder")}
              statusType={nodesStatus}
              loadingText={t("containers.list.loadingNodes")}
              errorText={t("containers.list.nodesLoadFailed")}
              recoveryText={t("containers.list.retry")}
              onLoadItems={() => { if (nodesStatus === "error") { setNodesStatus("loading"); setReloadNodes((value) => value + 1); } }}
            />
          </FormField>
          {isTemplate(container) ? (
            <FormField label={t("containers.list.cloneModal.mode")}>
              <RadioGroup
                value={mode}
                onChange={({ detail }) => setMode(detail.value === "linked" ? "linked" : "full")}
                items={[
                  { value: "full", label: t("containers.list.cloneModal.full"), description: t("containers.list.cloneModal.fullDescription") },
                  { value: "linked", label: t("containers.list.cloneModal.linked"), description: t("containers.list.cloneModal.linkedDescription") },
                ]}
              />
            </FormField>
          ) : null}
          {!linked ? (
            <FormField label={<OptionalLabel label={t("containers.list.cloneModal.targetStorage")} />} description={t("containers.list.cloneModal.targetStorageDescription")}>
              <Select
                selectedOption={targetStorage}
                onChange={({ detail }) => setTargetStorage(detail.selectedOption)}
                options={storages}
                placeholder={t("containers.list.cloneModal.targetStoragePlaceholder")}
                statusType={storagesStatus}
                loadingText={t("containers.list.loadingStorage")}
                errorText={t("containers.list.storageLoadFailed")}
                empty={t("containers.list.noStorage")}
              />
            </FormField>
          ) : null}
          <FormField label={<OptionalLabel label={t("containers.list.cloneModal.descriptionField")} />}>
            <Textarea value={description} rows={3} onChange={({ detail }) => setDescription(detail.value)} />
          </FormField>
          {error ? <Alert type="error" header={t("containers.list.cloneModal.failed")}>{error}</Alert> : null}
        </SpaceBetween>
      </form>
    </Modal>
  );
}

/** Migrate one container to another online node: POST /nodes/{node}/lxc/{vmid}/migrate. */
export function MigrateContainerModal(props: ModalProps) {
  return props.container ? <MigrateContainerForm key={props.container.vmid} {...props} container={props.container} /> : null;
}

function MigrateContainerForm({ container, onDismiss, onDone }: ModalProps & { container: PveContainer }) {
  const { t } = useTranslation();
  const [nodes, setNodes] = useState<SelectProps.Option[]>([]);
  const [nodesStatus, setNodesStatus] = useState<"loading" | "finished" | "error">("loading");
  const [targetNode, setTargetNode] = useState<SelectProps.Option | null>(null);
  const [restart, setRestart] = useState(isRunning(container));
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNodes, setReloadNodes] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const online = await loadOnlineNodes(container.node);
        if (cancelled) return;
        setNodes(online);
        setNodesStatus("finished");
        setTargetNode((current) => current ?? online[0] ?? null);
      } catch {
        if (!cancelled) setNodesStatus("error");
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [container.node, reloadNodes]);

  const node = targetNode?.value ?? "";
  const nodeError = submitted && !node ? t("containers.list.migrateModal.targetNodeRequired") : undefined;

  const submit = async () => {
    setSubmitted(true);
    if (busy || !node) return;
    const body = new URLSearchParams({ target: node });
    body.set("restart", restart ? "1" : "0");
    try {
      setBusy(true);
      setError(null);
      await requestResource(`/api/proxmox/nodes/${encodeURIComponent(container.node)}/lxc/${container.vmid}/migrate`, { method: "POST", headers: FORM_HEADERS, body: body.toString() });
      onDone(formatMessage(t("containers.list.migrateModal.started"), { id: container.vmid, node }));
    } catch (migrateError) {
      setError(errorMessage(migrateError, t("containers.list.migrateModal.failed")));
    } finally {
      setBusy(false);
    }
  };

  const close = () => { if (!busy) onDismiss(); };

  return (
    <Modal
      visible
      onDismiss={close}
      header={t("containers.list.migrateModal.header")}
      closeAriaLabel={t("common.close")}
      footer={<ModalFooter busy={busy} submitLabel={t("containers.list.migrateModal.submit")} onCancel={close} onSubmit={() => void submit()} />}
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <SpaceBetween size="m">
          <KeyValuePairs columns={3} items={[
            { label: t("containers.list.migrateModal.source"), value: containerLabel(container) },
            { label: t("containers.list.migrateModal.currentNode"), value: container.node },
            { label: t("containers.list.columns.status"), value: <ResourceStatus kind="guest" status={container.status} /> },
          ]} />
          <FormField label={t("containers.list.migrateModal.targetNode")} description={t("containers.list.migrateModal.targetNodeDescription")} errorText={nodeError}>
            <Select
              selectedOption={targetNode}
              onChange={({ detail }) => setTargetNode(detail.selectedOption)}
              options={nodes}
              placeholder={t("containers.list.migrateModal.targetNodePlaceholder")}
              statusType={nodesStatus}
              loadingText={t("containers.list.loadingNodes")}
              errorText={t("containers.list.nodesLoadFailed")}
              recoveryText={t("containers.list.retry")}
              onLoadItems={() => { if (nodesStatus === "error") { setNodesStatus("loading"); setReloadNodes((value) => value + 1); } }}
              empty={t("containers.list.migrateModal.noOtherNodes")}
            />
          </FormField>
          <FormField label={t("containers.list.migrateModal.restart")} description={t("containers.list.migrateModal.restartDescription")}>
            <Checkbox checked={restart} onChange={({ detail }) => setRestart(detail.checked)}>
              {t("containers.list.migrateModal.restartLabel")}
            </Checkbox>
          </FormField>
          {error ? <Alert type="error" header={t("containers.list.migrateModal.failed")}>{error}</Alert> : null}
        </SpaceBetween>
      </form>
    </Modal>
  );
}

/** Convert one stopped container to a template: POST /nodes/{node}/lxc/{vmid}/template. */
export function ConvertToTemplateModal(props: ModalProps) {
  return props.container ? <ConvertToTemplateForm key={props.container.vmid} {...props} container={props.container} /> : null;
}

function ConvertToTemplateForm({ container, onDismiss, onDone }: ModalProps & { container: PveContainer }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    try {
      setBusy(true);
      setError(null);
      await requestResource(`/api/proxmox/nodes/${encodeURIComponent(container.node)}/lxc/${container.vmid}/template`, { method: "POST" });
      onDone(formatMessage(t("containers.list.convertModal.done"), { id: container.vmid }));
    } catch (convertError) {
      setError(errorMessage(convertError, t("containers.list.convertModal.failed")));
    } finally {
      setBusy(false);
    }
  };

  const close = () => { if (!busy) onDismiss(); };
  const [before, after = ""] = formatMessage(t("containers.list.convertModal.body"), { name: "\u0000" }).split("\u0000");

  return (
    <Modal
      visible
      onDismiss={close}
      header={t("containers.list.convertModal.header")}
      closeAriaLabel={t("common.close")}
      footer={<ModalFooter busy={busy} submitLabel={t("containers.list.convertModal.submit")} onCancel={close} onSubmit={() => void submit()} />}
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <SpaceBetween size="m">
          <Box variant="span">{before}<Box variant="span" fontWeight="bold">{containerLabel(container)}</Box>{after}</Box>
          <Alert type="warning">{t("containers.list.convertModal.warning")}</Alert>
          {error ? <Alert type="error" header={t("containers.list.convertModal.failed")}>{error}</Alert> : null}
        </SpaceBetween>
      </form>
    </Modal>
  );
}
