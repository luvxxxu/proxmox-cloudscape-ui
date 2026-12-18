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
import { isStorageActive } from "@/app/lib/resource-api";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { AdditionalStep, HardwareStep, NameStep, OsStep, StorageStep, type NodeResources } from "./_components/config-steps";
import { ReviewStep } from "./_components/review-step";
import {
  INITIAL_FORM,
  buildCreateVmBody,
  fieldStep,
  stepsWithErrors,
  validateForm,
  type FieldKey,
  type VmCreateForm,
} from "./_components/vm-form";

interface NodeSummary {
  node: string;
  status: string;
}

interface StorageSummary {
  storage: string;
  content?: string;
  active?: number;
  enabled?: number;
}

interface StorageContentItem {
  volid: string;
}

interface NetworkInterfaceSummary {
  iface: string;
  type: string;
}

function byLabel(left: SelectProps.Option, right: SelectProps.Option) {
  return String(left.label ?? "").localeCompare(String(right.label ?? ""));
}

function storageSupportsContent(storage: StorageSummary, contentType: string) {
  return isStorageActive(storage) && (storage.content ?? "").split(",").map((entry) => entry.trim()).includes(contentType);
}

export default function CreateVirtualMachinePage() {
  usePageHelp("vms.create");
  const router = useRouter();
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [form, setForm] = useState<VmCreateForm>(INITIAL_FORM);
  const [dirty, setDirty] = useState(false);
  const [validatedSteps, setValidatedSteps] = useState<number[]>([]);
  const [nodeOptions, setNodeOptions] = useState<SelectProps.Option[]>([]);
  const [nodesLoading, setNodesLoading] = useState(true);
  const [isoOptions, setIsoOptions] = useState<SelectProps.Option[]>([]);
  const [storageOptions, setStorageOptions] = useState<SelectProps.Option[]>([]);
  const [bridgeOptions, setBridgeOptions] = useState<SelectProps.Option[]>([]);
  const [resourcesLoading, setResourcesLoading] = useState(false);
  const [resourcesAttempt, setResourcesAttempt] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resourcesError, setResourcesError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [leaveVisible, setLeaveVisible] = useState(false);

  const update = useCallback((patch: Partial<VmCreateForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setDirty(true);
  }, []);

  const loadInitialData = useCallback(async () => {
    try {
      setNodesLoading(true);
      const [nodes, nextId] = await Promise.all([
        requestResource<NodeSummary[]>("/api/proxmox/nodes"),
        requestResource<number | string | { vmid?: number | string }>("/api/proxmox/cluster/nextid"),
      ]);
      const onlineNodeOptions = (nodes ?? [])
        .filter((node) => node.status === "online")
        .map((node) => ({ label: node.node, value: node.node }))
        .sort(byLabel);
      const normalizedNextId = typeof nextId === "object" && nextId !== null && "vmid" in nextId ? nextId.vmid : nextId;
      setNodeOptions(onlineNodeOptions);
      // Keep a VMID the user already entered while the defaults were loading.
      setForm((current) => (current.vmid ? current : { ...current, vmid: normalizedNextId ? String(normalizedNextId) : "" }));
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : t("vms.failedToLoadCreation"));
    } finally {
      setNodesLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    const node = form.node;
    if (!node) return;
    let cancelled = false;

    const loadNodeResources = async () => {
      try {
        setResourcesLoading(true);
        const storages = await requestResource<StorageSummary[]>(`/api/proxmox/nodes/${node}/storage`);
        if (cancelled) return;
        const imageStorageOptions = (storages ?? [])
          .filter((storage) => storageSupportsContent(storage, "images"))
          .map((storage) => ({ label: storage.storage, value: storage.storage }))
          .sort(byLabel);
        const isoStorages = (storages ?? []).filter((storage) => storageSupportsContent(storage, "iso"));
        const [isoGroups, networks] = await Promise.all([
          Promise.all(isoStorages.map(async (storage) => {
            try {
              return await requestResource<StorageContentItem[]>(`/api/proxmox/nodes/${node}/storage/${storage.storage}/content?content=iso`);
            } catch {
              return [];
            }
          })),
          requestResource<NetworkInterfaceSummary[]>(`/api/proxmox/nodes/${node}/network`),
        ]);
        if (cancelled) return;

        const isoValues = new Set<string>();
        isoGroups.flat().forEach((item) => { if (item?.volid) isoValues.add(item.volid); });
        const nextIsoOptions = [...isoValues].map((volid) => ({ label: volid, value: volid })).sort(byLabel);
        const networkBridgeOptions = (networks ?? [])
          .filter((network) => network.type === "bridge" || network.type === "OVSBridge")
          .map((network) => ({ label: network.iface, value: network.iface }))
          .sort(byLabel);

        setStorageOptions(imageStorageOptions);
        setIsoOptions(nextIsoOptions);
        setBridgeOptions(networkBridgeOptions);
        setForm((current) => ({
          ...current,
          storage: imageStorageOptions.some((option) => option.value === current.storage) ? current.storage : "",
          iso: isoValues.has(current.iso) ? current.iso : "",
          bridge: networkBridgeOptions.some((option) => option.value === current.bridge) ? current.bridge : "",
        }));
        setResourcesError(null);
      } catch (error) {
        if (cancelled) return;
        setResourcesError(error instanceof Error ? error.message : t("vms.failedToLoadNodeResources"));
        setIsoOptions([]);
        setStorageOptions([]);
        setBridgeOptions([]);
        setForm((current) => ({ ...current, iso: "", storage: "", bridge: "" }));
      } finally {
        if (!cancelled) setResourcesLoading(false);
      }
    };

    void loadNodeResources();
    return () => { cancelled = true; };
  }, [form.node, resourcesAttempt, t]);

  const onNodeChange = (node: string) => {
    setResourcesLoading(false);
    setResourcesError(null);
    setIsoOptions([]);
    setStorageOptions([]);
    setBridgeOptions([]);
    update({ node, iso: "", storage: "", bridge: "" });
  };

  const errors = useMemo(() => validateForm(form), [form]);
  const fieldError = (field: FieldKey) => {
    const key = errors[field];
    return key && validatedSteps.includes(fieldStep(field)) ? t(key) : undefined;
  };
  const markValidated = (steps: number[]) => setValidatedSteps((current) => [...new Set([...current, ...steps])]);

  const onNavigate = ({ detail }: { detail: WizardProps.NavigateDetail }) => {
    const target = detail.requestedStepIndex;
    if (target <= activeStepIndex) {
      setActiveStepIndex(target);
      return;
    }
    // Moving forward validates every step that is being left behind.
    const failing = stepsWithErrors(errors).filter((step) => step >= activeStepIndex && step < target);
    if (failing.length) {
      markValidated(failing);
      setActiveStepIndex(failing[0]);
      return;
    }
    setActiveStepIndex(target);
  };

  const submit = async () => {
    if (submitting) return;
    if (resourcesLoading) {
      setSubmitError(t("vms.create.nodeResourcesLoading"));
      return;
    }
    const failing = stepsWithErrors(errors);
    if (failing.length) {
      markValidated(failing);
      setActiveStepIndex(failing[0]);
      return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      await requestResource<string>(`/api/proxmox/nodes/${form.node}/qemu`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: buildCreateVmBody(form).toString(),
      });
      addSuccess(formatMessage(t("vms.create.created"), { name: form.name.trim(), vmid: form.vmid.trim() }));
      router.push("/vms");
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : t("vms.failedToCreate"));
    } finally {
      setSubmitting(false);
    }
  };

  const cancel = () => {
    if (dirty) setLeaveVisible(true);
    else router.push("/vms");
  };

  const resources: NodeResources = { nodeOptions, nodesLoading, isoOptions, storageOptions, bridgeOptions, resourcesLoading };
  const stepProps = { form, update, error: fieldError, t };
  const steps: WizardProps.Step[] = [
    {
      title: t("vms.create.steps.name"),
      description: t("vms.create.steps.nameDescription"),
      info: <InfoLink helpId="vms.create.name" />,
      content: <NameStep {...stepProps} resources={resources} onNodeChange={onNodeChange} />,
    },
    {
      title: t("vms.create.steps.os"),
      description: t("vms.create.steps.osDescription"),
      info: <InfoLink helpId="vms.create.os" />,
      content: <OsStep {...stepProps} resources={resources} />,
    },
    {
      title: t("vms.create.steps.hardware"),
      description: t("vms.create.steps.hardwareDescription"),
      info: <InfoLink helpId="vms.create.hardware" />,
      content: <HardwareStep {...stepProps} />,
    },
    {
      title: t("vms.create.steps.storage"),
      description: t("vms.create.steps.storageDescription"),
      info: <InfoLink helpId="vms.create.storage" />,
      content: <StorageStep {...stepProps} resources={resources} />,
    },
    {
      title: t("vms.create.steps.additional"),
      description: t("vms.create.steps.additionalDescription"),
      info: <InfoLink helpId="vms.create.additional" />,
      isOptional: true,
      content: <AdditionalStep {...stepProps} />,
    },
    {
      title: t("vms.create.steps.review"),
      description: t("vms.create.steps.reviewDescription"),
      info: <InfoLink helpId="vms.create" />,
      errorText: submitError ? <>{t("vms.create.submitError")} {submitError}</> : undefined,
      content: <ReviewStep form={form} onEdit={setActiveStepIndex} t={t} />,
    },
  ];

  return (
    <SpaceBetween size="l">
      {loadError && (
        <Alert
          type="error"
          header={t("vms.create.loadError")}
          action={<Button onClick={() => void loadInitialData()} loading={nodesLoading}>{t("common.retry")}</Button>}
        >
          {loadError}
        </Alert>
      )}
      {resourcesError && (
        <Alert
          type="error"
          header={formatMessage(t("vms.create.resourcesError"), { node: form.node })}
          action={<Button onClick={() => setResourcesAttempt((attempt) => attempt + 1)} loading={resourcesLoading}>{t("common.retry")}</Button>}
        >
          {resourcesError}
        </Alert>
      )}
      <Wizard
        steps={steps}
        activeStepIndex={activeStepIndex}
        onNavigate={onNavigate}
        onCancel={cancel}
        onSubmit={() => void submit()}
        submitButtonText={t("vms.create.wizard.submit")}
        isLoadingNextStep={submitting || resourcesLoading}
        allowSkipTo
        i18nStrings={{
          stepNumberLabel: (stepNumber) => formatMessage(t("vms.create.wizard.stepNumber"), { n: stepNumber }),
          collapsedStepsLabel: (stepNumber, stepsCount) => formatMessage(t("vms.create.wizard.collapsedSteps"), { n: stepNumber, total: stepsCount }),
          skipToButtonLabel: (_step, stepNumber) => formatMessage(t("vms.create.wizard.skipTo"), { n: stepNumber }),
          navigationAriaLabel: t("vms.create.wizard.navigation"),
          errorIconAriaLabel: t("vms.create.wizard.error"),
          cancelButton: t("vms.create.wizard.cancel"),
          previousButton: t("vms.create.wizard.previous"),
          nextButton: t("vms.create.wizard.next"),
          optional: t("vms.create.wizard.optional"),
          nextButtonLoadingAnnouncement: t("vms.create.wizard.nextLoading"),
          submitButtonLoadingAnnouncement: t("vms.create.wizard.submitLoading"),
        }}
      />
      <Modal
        visible={leaveVisible}
        onDismiss={() => setLeaveVisible(false)}
        header={t("vms.create.leave.header")}
        closeAriaLabel={t("common.close")}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setLeaveVisible(false)}>{t("common.cancel")}</Button>
              <Button variant="primary" onClick={() => router.push("/vms")}>{t("vms.create.leave.confirm")}</Button>
            </SpaceBetween>
          </Box>
        }
      >
        {t("vms.create.leave.body")}
      </Modal>
    </SpaceBetween>
  );
}
