"use client";

import { useMemo, useState } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Modal from "@cloudscape-design/components/modal";
import RadioGroup from "@cloudscape-design/components/radio-group";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { memberTypeKey, poolPath, type PoolRecord } from "./pool-data";

export interface ClusterResource {
  vmid?: number;
  node?: string;
  name?: string;
  type?: "qemu" | "lxc" | string;
  template?: number;
}

export interface PveStorage {
  storage: string;
  node: string;
}

/** Add a VM, container, or storage to a pool (PUT /pools/{poolid} with vms or storage). */
export default function AddMemberModal({ pool, resources, storages, loading, onDismiss, onAdded }: {
  pool: PoolRecord;
  resources: ClusterResource[];
  storages: PveStorage[];
  loading: boolean;
  onDismiss: () => void;
  onAdded: () => void;
}) {
  const { t } = useTranslation();
  const [memberType, setMemberType] = useState<"vm" | "storage">("vm");
  const [target, setTarget] = useState<SelectProps.Option | null>(null);
  const [targetError, setTargetError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const targetOptions = useMemo<SelectProps.Option[]>(() => {
    if (memberType === "storage") {
      const existing = new Set(pool.members.filter((member) => member.type === "storage").map((member) => member.storage ?? member.id));
      return [...new Set(storages.map((storage) => storage.storage))]
        .filter((storage) => !existing.has(storage))
        .sort()
        .map((storage) => ({ label: storage, value: storage }));
    }
    const existing = new Set(pool.members.map((member) => member.vmid));
    return resources
      .filter((resource) => resource.vmid === undefined || !existing.has(resource.vmid))
      .map((resource) => ({
        label: `${resource.vmid} (${resource.name ?? t("pools.unknownName")})`,
        description: `${t(memberTypeKey(resource.type))} · ${resource.node}`,
        value: String(resource.vmid ?? ""),
      }));
  }, [memberType, pool.members, resources, storages, t]);

  const close = () => {
    if (!submitting) onDismiss();
  };

  const submit = async () => {
    if (submitting) return;
    const value = typeof target?.value === "string" ? target.value : "";
    if (!value) {
      setTargetError(t("pools.memberTargetRequired"));
      return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      const body = new URLSearchParams();
      if (memberType === "storage") body.set("storage", value);
      else body.set("vms", value);
      await requestResource<string>(poolPath(pool.poolid), {
        method: "PUT",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      onAdded();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : t("pools.addMemberFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible
      onDismiss={close}
      closeAriaLabel={t("common.close")}
      header={t("pools.addMember")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>{t("pools.addMember")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Form errorText={submitError} errorIconAriaLabel={t("common.error")}>
          <SpaceBetween size="m">
            <FormField label={t("pools.memberType")}>
              <RadioGroup
                value={memberType}
                onChange={({ detail }) => { setMemberType(detail.value === "storage" ? "storage" : "vm"); setTarget(null); setTargetError(undefined); }}
                items={[
                  { value: "vm", label: t("pools.virtualMachineOrContainer"), description: t("pools.memberList.guestDescription") },
                  { value: "storage", label: t("pools.storage"), description: t("pools.memberList.storageDescription") },
                ]}
              />
            </FormField>
            <FormField label={t("pools.memberTarget")} errorText={targetError}>
              <Select
                selectedOption={target}
                options={targetOptions}
                filteringType="auto"
                statusType={loading ? "loading" : "finished"}
                loadingText={t("pools.memberList.loadingOptions")}
                placeholder={memberType === "storage" ? t("pools.memberList.chooseStorage") : t("pools.memberList.chooseGuest")}
                empty={t("pools.memberList.noOptions")}
                onChange={({ detail }) => { setTarget(detail.selectedOption); setTargetError(undefined); }}
              />
            </FormField>
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
