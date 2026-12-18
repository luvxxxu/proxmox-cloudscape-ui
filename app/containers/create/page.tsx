"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal from "@cloudscape-design/components/modal";
import type { SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Wizard, { type WizardProps } from "@cloudscape-design/components/wizard";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { formatResourceBytes, isStorageActive } from "@/app/lib/resource-api";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import {
  buildCreateContainerBody,
  INITIAL_FORM,
  STEP_IDS,
  stepHasErrors,
  validateForm,
  type ContainerForm,
  type FieldName,
  type StepId,
} from "./_components/container-form";
import {
  AdditionalStep,
  GeneralStep,
  NetworkStep,
  ResourcesStep,
  ReviewStep,
  TemplateStep,
  type LoadStatus,
  type NodeResources,
} from "./_components/wizard-steps";

interface NodeSummary { node: string; status: string }
interface PoolSummary { poolid: string; comment?: string }
interface StorageSummary { storage: string; content?: string; active?: number; enabled?: number }
interface StorageContentItem { volid: string; size?: number }
interface NetworkInterfaceSummary { iface: string; type: string }

const W = "containers.wizard";

function byLabel(left: SelectProps.Option, right: SelectProps.Option) {
  return String(left.label).localeCompare(String(right.label));
}

function storageSupportsContent(storage: StorageSummary, contentType: string) {
  return isStorageActive(storage) && (storage.content ?? "").split(",").map((entry) => entry.trim()).includes(contentType);
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

interface NodeResourceState {
  node: string;
  status: LoadStatus;
  templates: SelectProps.OptionGroup[];
  storages: SelectProps.Option[];
  bridges: SelectProps.Option[];
}

export default function CreateContainerPage() {
  usePageHelp("containers.create");
  const router = useRouter();
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();

  const [form, setForm] = useState<ContainerForm>(INITIAL_FORM);
  const [dirty, setDirty] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [validatedSteps, setValidatedSteps] = useState<ReadonlySet<StepId>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [leaveVisible, setLeaveVisible] = useState(false);

  const [nodes, setNodes] = useState<SelectProps.Option[]>([]);
  const [nodesStatus, setNodesStatus] = useState<LoadStatus>("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadInitial, setReloadInitial] = useState(0);
  const [pools, setPools] = useState<SelectProps.Option[]>([]);
  const [poolsStatus, setPoolsStatus] = useState<LoadStatus>("loading");
  const [nodeResources, setNodeResources] = useState<NodeResourceState | null>(null);
  const [reloadNodeResources, setReloadNodeResources] = useState(0);

  const setField = useCallback(<K extends FieldName>(field: K, value: ContainerForm[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
    setDirty(true);
  }, []);

  // Online nodes and the next free CT ID.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const [nodeList, nextId] = await Promise.all([
          requestResource<NodeSummary[]>("/api/proxmox/nodes"),
          requestResource<number | string | { vmid?: number | string }>("/api/proxmox/cluster/nextid"),
        ]);
        if (cancelled) return;
        const normalizedNextId = typeof nextId === "object" && nextId !== null && "vmid" in nextId ? nextId.vmid : nextId;
        setNodes((nodeList ?? []).filter((node) => node.status === "online").map((node) => ({ label: node.node, value: node.node })).sort(byLabel));
        setNodesStatus("finished");
        setLoadError(null);
        // Keep an ID that the person already typed.
        setForm((current) => (current.ctid || !normalizedNextId ? current : { ...current, ctid: String(normalizedNextId) }));
      } catch (error) {
        if (cancelled) return;
        setNodesStatus("error");
        setLoadError(error instanceof Error ? error.message : "");
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [reloadInitial]);

  // Resource pools are optional: a failure only affects the pool field.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const list = await requestResource<PoolSummary[]>("/api/proxmox/pools");
        if (cancelled) return;
        setPools((list ?? []).map((pool) => ({ label: pool.poolid, value: pool.poolid, description: pool.comment || undefined })).sort(byLabel));
        setPoolsStatus("finished");
      } catch {
        if (!cancelled) setPoolsStatus("error");
      }
    };
    void run();
    return () => { cancelled = true; };
  }, []);

  // Templates, root disk storage, and bridges of the selected node.
  const selectedNode = form.node?.value ?? "";
  useEffect(() => {
    if (!selectedNode) return;
    let cancelled = false;
    const run = async () => {
      const node = encodeURIComponent(selectedNode);
      try {
        const storages = await requestResource<StorageSummary[]>(`/api/proxmox/nodes/${node}/storage`);
        if (cancelled) return;
        const rootdirStorages = (storages ?? [])
          .filter((storage) => storageSupportsContent(storage, "rootdir"))
          .map((storage) => ({ label: storage.storage, value: storage.storage }))
          .sort(byLabel);
        const templateStorages = (storages ?? []).filter((storage) => storageSupportsContent(storage, "vztmpl"));
        const [templateGroups, networks] = await Promise.all([
          Promise.all(templateStorages.map(async (storage) => {
            try {
              const content = await requestResource<StorageContentItem[]>(`/api/proxmox/nodes/${node}/storage/${encodeURIComponent(storage.storage)}/content?content=vztmpl`);
              return { storage: storage.storage, items: content ?? [] };
            } catch {
              return { storage: storage.storage, items: [] };
            }
          })),
          requestResource<NetworkInterfaceSummary[]>(`/api/proxmox/nodes/${node}/network`),
        ]);
        if (cancelled) return;
        const seen = new Set<string>();
        const templates = templateGroups
          .map((group) => ({
            label: group.storage,
            options: group.items
              .filter((item) => item?.volid && !seen.has(item.volid) && seen.add(item.volid))
              .map((item) => ({
                label: item.volid.split("/").pop() ?? item.volid,
                value: item.volid,
                labelTag: item.size ? formatResourceBytes(item.size) : undefined,
              }))
              .sort(byLabel),
          }))
          .filter((group) => group.options.length > 0);
        const bridges = (networks ?? [])
          .filter((network) => network.type === "bridge" || network.type === "OVSBridge")
          .map((network) => ({ label: network.iface, value: network.iface }))
          .sort(byLabel);
        setNodeResources({ node: selectedNode, status: "finished", templates, storages: rootdirStorages, bridges });
        // Keep choices that the node still offers.
        setForm((current) => ({
          ...current,
          template: current.template && seen.has(String(current.template.value)) ? current.template : null,
          storage: current.storage && rootdirStorages.some((option) => option.value === current.storage?.value) ? current.storage : null,
          bridge: current.bridge && bridges.some((option) => option.value === current.bridge?.value) ? current.bridge : null,
        }));
      } catch {
        if (!cancelled) setNodeResources({ node: selectedNode, status: "error", templates: [], storages: [], bridges: [] });
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [selectedNode, reloadNodeResources]);

  const resources: NodeResources = useMemo(() => {
    const current = nodeResources && nodeResources.node === selectedNode ? nodeResources : null;
    return {
      status: current?.status ?? "loading",
      templates: current?.templates ?? [],
      storages: current?.storages ?? [],
      bridges: current?.bridges ?? [],
      retry: () => {
        setNodeResources((state) => (state ? { ...state, status: "loading" } : state));
        setReloadNodeResources((value) => value + 1);
      },
    };
  }, [nodeResources, selectedNode]);

  const onNodeChange = useCallback((node: SelectProps.Option | null) => {
    setForm((current) => (current.node?.value === node?.value ? current : { ...current, node, template: null, storage: null, bridge: null }));
    setDirty(true);
  }, []);

  const errors = useMemo(() => validateForm(form), [form]);
  const errorFor = useCallback((step: StepId) => (field: FieldName) => {
    const key = validatedSteps.has(step) ? errors[field] : undefined;
    return key ? t(`${W}.errors.${key}`) : undefined;
  }, [errors, validatedSteps, t]);

  const markValidated = (steps: readonly StepId[]) => {
    setValidatedSteps((current) => new Set([...current, ...steps]));
  };

  const navigate = (requestedStepIndex: number) => {
    if (requestedStepIndex > activeStepIndex) {
      // Validate each step that the person moves past, and stop at the first step with errors.
      const passing = STEP_IDS.slice(activeStepIndex, requestedStepIndex);
      markValidated(passing);
      const failing = passing.findIndex((step) => stepHasErrors(step, errors));
      if (failing >= 0) {
        setActiveStepIndex(activeStepIndex + failing);
        return;
      }
    }
    setSubmitError(null);
    setActiveStepIndex(requestedStepIndex);
  };

  const submit = async () => {
    if (submitting) return;
    markValidated(STEP_IDS);
    const failing = STEP_IDS.findIndex((step) => stepHasErrors(step, errors));
    if (failing >= 0) {
      setActiveStepIndex(failing);
      return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      await requestResource<string>(`/api/proxmox/nodes/${encodeURIComponent(selectedNode)}/lxc`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: buildCreateContainerBody(form).toString(),
      });
      addSuccess(formatMessage(t(`${W}.createStarted`), { name: form.hostname.trim(), id: form.ctid.trim() }));
      router.push("/containers");
    } catch (error) {
      setSubmitError(errorMessage(error, t(`${W}.errors.createFailed`)));
    } finally {
      setSubmitting(false);
    }
  };

  const cancel = () => {
    if (dirty) setLeaveVisible(true);
    else router.push("/containers");
  };

  const poolOptions = useMemo<SelectProps.Option[]>(() => [{ label: t(`${W}.fields.noPool`), value: "" }, ...pools], [pools, t]);
  const stepProps = (step: StepId) => ({ form, setField, error: errorFor(step) });

  const steps: WizardProps.Step[] = [
    {
      title: t(`${W}.steps.general`),
      description: t(`${W}.descriptions.general`),
      info: <InfoLink helpId="containers.create.general" />,
      content: <GeneralStep {...stepProps("general")} nodes={nodes} nodesStatus={nodesStatus} pools={poolOptions} poolsStatus={poolsStatus} onNodeChange={onNodeChange} />,
    },
    {
      title: t(`${W}.steps.template`),
      description: t(`${W}.descriptions.template`),
      info: <InfoLink helpId="containers.create.template" />,
      content: <TemplateStep {...stepProps("template")} resources={resources} />,
    },
    {
      title: t(`${W}.steps.resources`),
      description: t(`${W}.descriptions.resources`),
      info: <InfoLink helpId="containers.create.resources" />,
      content: <ResourcesStep {...stepProps("resources")} resources={resources} />,
    },
    {
      title: t(`${W}.steps.network`),
      description: t(`${W}.descriptions.network`),
      info: <InfoLink helpId="containers.create.network" />,
      content: <NetworkStep {...stepProps("network")} resources={resources} />,
    },
    {
      title: t(`${W}.steps.additional`),
      description: t(`${W}.descriptions.additional`),
      info: <InfoLink helpId="containers.create.additional" />,
      isOptional: true,
      content: <AdditionalStep {...stepProps("additional")} />,
    },
    {
      title: t(`${W}.steps.review`),
      description: t(`${W}.descriptions.review`),
      info: <InfoLink helpId="containers.create" />,
      errorText: submitError ? <>{t(`${W}.errors.createFailed`)} {submitError}</> : undefined,
      content: <ReviewStep form={form} onEdit={(step) => setActiveStepIndex(STEP_IDS.indexOf(step))} />,
    },
  ];

  return (
    <SpaceBetween size="l">
      {loadError !== null ? (
        <Alert
          type="error"
          header={t(`${W}.errors.loadFailed`)}
          action={<Button onClick={() => { setNodesStatus("loading"); setLoadError(null); setReloadInitial((value) => value + 1); }}>{t(`${W}.fields.retry`)}</Button>}
        >
          {loadError || t(`${W}.errors.loadFailed`)}
        </Alert>
      ) : null}
      <Wizard
        steps={steps}
        activeStepIndex={activeStepIndex}
        onNavigate={({ detail }) => navigate(detail.requestedStepIndex)}
        onCancel={cancel}
        onSubmit={() => void submit()}
        isLoadingNextStep={submitting}
        allowSkipTo
        i18nStrings={{
          stepNumberLabel: (number) => formatMessage(t(`${W}.i18n.stepNumberLabel`), { number }),
          collapsedStepsLabel: (number, total) => formatMessage(t(`${W}.i18n.collapsedStepsLabel`), { number, total }),
          skipToButtonLabel: (_step, number) => formatMessage(t(`${W}.i18n.skipToButtonLabel`), { number }),
          navigationAriaLabel: t(`${W}.i18n.navigationAriaLabel`),
          errorIconAriaLabel: t(`${W}.i18n.errorIconAriaLabel`),
          cancelButton: t(`${W}.i18n.cancelButton`),
          previousButton: t(`${W}.i18n.previousButton`),
          nextButton: t(`${W}.i18n.nextButton`),
          optional: t(`${W}.i18n.optional`),
          submitButton: t(`${W}.i18n.submitButton`),
          nextButtonLoadingAnnouncement: t(`${W}.i18n.nextButtonLoadingAnnouncement`),
          submitButtonLoadingAnnouncement: t(`${W}.i18n.submitButtonLoadingAnnouncement`),
        }}
      />
      <Modal
        visible={leaveVisible}
        onDismiss={() => setLeaveVisible(false)}
        header={t(`${W}.leave.header`)}
        closeAriaLabel={t("common.close")}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setLeaveVisible(false)}>{t(`${W}.leave.cancel`)}</Button>
              <Button variant="primary" onClick={() => router.push("/containers")}>{t(`${W}.leave.leave`)}</Button>
            </SpaceBetween>
          </Box>
        }
      >
        {t(`${W}.leave.body`)}
      </Modal>
    </SpaceBetween>
  );
}
