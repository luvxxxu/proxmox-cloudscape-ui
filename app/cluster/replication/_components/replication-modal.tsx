"use client";

import { useMemo, useState } from "react";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { useTranslation } from "@/app/lib/use-translation";
import { buildReplicationParameters, isValidVmid } from "@/app/lib/resource-api";
import { InfoLink } from "@/app/components/page-meta";
import { apiSend, errorMessage } from "@/app/cluster/_shared/api";
import { FormModal } from "@/app/cluster/_shared/form-modal";
import { useGuestsAndNodes } from "@/app/cluster/_shared/guests";
import { EMPTY_REPLICATION_FORM, buildReplicationForm, type ReplicationFormState, type ReplicationJob } from "./replication-model";

type Errors = Partial<Record<keyof ReplicationFormState, string>>;

export function ReplicationModal({ job, existingIds, onDismiss, onSaved }: {
  /** The job to edit, or null to create one. */
  job: ReplicationJob | null;
  existingIds: readonly string[];
  onDismiss: () => void;
  onSaved: (message: string) => void;
}) {
  const { t } = useTranslation();
  const editing = !!job;
  const { guests, nodes, loading } = useGuestsAndNodes(!editing);
  const [form, setForm] = useState<ReplicationFormState>(job ? buildReplicationForm(job) : EMPTY_REPLICATION_FORM);
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = (key: keyof ReplicationFormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const guestOptions = useMemo<SelectProps.Option[]>(() => guests.map((guest) => ({
    value: String(guest.vmid),
    label: guest.name ? `${guest.vmid} (${guest.name})` : String(guest.vmid),
    description: guest.node,
    tags: [guest.type === "lxc" ? t("cluster.common.container") : t("cluster.common.vm")],
  })), [guests, t]);
  const guestNode = guests.find((guest) => String(guest.vmid) === form.guest)?.node;
  const targetOptions = useMemo<SelectProps.Option[]>(() => nodes
    .filter((node) => node.node !== guestNode)
    .map((node) => ({ value: node.node, label: node.node, description: node.status === "online" ? t("status.online") : t("status.offline"), disabled: node.status !== "online" })), [guestNode, nodes, t]);

  const submit = async () => {
    const nextErrors: Errors = {};
    if (!editing && !isValidVmid(form.guest.trim())) nextErrors.guest = t("cluster.replication.guestRequired");
    if (!editing && !form.target.trim()) nextErrors.target = t("cluster.replication.targetRequired");
    if (!form.schedule.trim()) nextErrors.schedule = t("cluster.replication.scheduleRequired");
    const rate = form.rate.trim();
    if (rate && (!Number.isFinite(Number(rate)) || Number(rate) <= 0)) nextErrors.rate = t("cluster.replication.rateInvalid");
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    setSaving(true);
    setSubmitError(null);
    try {
      const params = buildReplicationParameters(form, editing ? "edit" : "create", existingIds);
      if (job) {
        await apiSend(`/api/proxmox/cluster/replication/${encodeURIComponent(job.id)}`, "PUT", params);
        onSaved(t("cluster.replication.updateSuccess"));
      } else {
        await apiSend("/api/proxmox/cluster/replication", "POST", params);
        onSaved(t("cluster.replication.createSuccess"));
      }
    } catch (error) {
      setSubmitError(errorMessage(error, editing ? t("cluster.replication.updateFailed") : t("cluster.replication.createFailed")));
      setSaving(false);
    }
  };

  return (
    <FormModal
      header={editing ? t("cluster.replication.editModalTitle") : t("cluster.replication.createModalTitle")}
      submitLabel={editing ? t("cluster.common.saveChanges") : t("cluster.replication.createJob")}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
      submitting={saving}
      errorText={submitError}
    >
      <SpaceBetween size="m">
        {job ? (
          <FormField label={t("cluster.replication.jobId")}>
            <Input value={job.id} readOnly />
          </FormField>
        ) : null}
        <FormField label={t("cluster.replication.guest")} description={editing ? undefined : t("cluster.replication.guestDescription")} errorText={errors.guest}>
          {editing ? <Input value={form.guest} readOnly /> : (
            <Select
              selectedOption={guestOptions.find((option) => option.value === form.guest) ?? null}
              options={guestOptions}
              filteringType="auto"
              statusType={loading ? "loading" : "finished"}
              loadingText={t("cluster.common.loadingGuests")}
              placeholder={t("cluster.replication.chooseGuest")}
              empty={t("cluster.common.noGuests")}
              onChange={({ detail }) => {
                update("guest", String(detail.selectedOption.value ?? ""));
                update("target", "");
              }}
            />
          )}
        </FormField>
        <FormField label={t("cluster.replication.targetNode")} description={editing ? undefined : t("cluster.replication.targetDescription")} errorText={errors.target}>
          {editing ? <Input value={form.target} readOnly /> : (
            <Select
              selectedOption={targetOptions.find((option) => option.value === form.target) ?? null}
              options={targetOptions}
              statusType={loading ? "loading" : "finished"}
              loadingText={t("cluster.common.loadingNodes")}
              placeholder={t("cluster.replication.chooseTarget")}
              empty={t("cluster.common.noNodes")}
              onChange={({ detail }) => update("target", String(detail.selectedOption.value ?? ""))}
            />
          )}
        </FormField>
        <FormField label={t("cluster.replication.schedule")} description={t("cluster.replication.scheduleDescription")} info={<InfoLink helpId="cluster.replication.schedule" />} errorText={errors.schedule}>
          <Input value={form.schedule} placeholder={t("cluster.replication.schedulePlaceholder")} onChange={({ detail }) => update("schedule", detail.value)} />
        </FormField>
        <FormField label={t("cluster.replication.rateLimitOptional")} description={t("cluster.replication.rateDescription")} errorText={errors.rate}>
          <Input type="number" inputMode="decimal" value={form.rate} placeholder={t("cluster.replication.ratePlaceholder")} onChange={({ detail }) => update("rate", detail.value)} />
        </FormField>
        <FormField label={t("cluster.replication.commentOptional")}>
          <Textarea value={form.comment} rows={2} placeholder={t("cluster.replication.commentPlaceholder")} onChange={({ detail }) => update("comment", detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
