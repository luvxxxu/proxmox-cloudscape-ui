"use client";

import { useMemo, useState } from "react";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { isIntegerInRange } from "@/app/lib/resource-api";
import { apiSend, errorMessage } from "@/app/cluster/_shared/api";
import { FormModal } from "@/app/cluster/_shared/form-modal";
import type { GuestSummary } from "@/app/cluster/_shared/guests";
import { HA_PATHS, type HaGroup, type HaResource } from "./ha-model";

interface ResourceFormState {
  sid: string;
  maxRestart: string;
  maxRelocate: string;
  group: string;
  state: string;
  comment: string;
}

type Errors = Partial<Record<keyof ResourceFormState, string>>;

function initialForm(resource: HaResource | null): ResourceFormState {
  return resource
    ? { sid: resource.sid, maxRestart: String(resource.max_restart ?? 1), maxRelocate: String(resource.max_relocate ?? 1), group: resource.group ?? "", state: resource.state ?? "started", comment: resource.comment ?? "" }
    : { sid: "", maxRestart: "1", maxRelocate: "1", group: "", state: "started", comment: "" };
}

export function HaResourceModal({ resource, groups, guests, guestsLoading, managedSids, onDismiss, onSaved }: {
  /** The resource to edit, or null to add one. */
  resource: HaResource | null;
  groups: HaGroup[];
  guests: GuestSummary[];
  guestsLoading: boolean;
  managedSids: readonly string[];
  onDismiss: () => void;
  onSaved: (message: string) => void;
}) {
  const { t } = useTranslation();
  const editing = !!resource;
  const [form, setForm] = useState<ResourceFormState>(() => initialForm(resource));
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const update = (key: keyof ResourceFormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const guestOptions = useMemo<SelectProps.Option[]>(() => guests.map((guest) => {
    const sid = `${guest.type === "lxc" ? "ct" : "vm"}:${guest.vmid}`;
    return {
      value: sid,
      label: sid,
      description: [guest.name, guest.node].filter(Boolean).join(", "),
      disabled: managedSids.includes(sid),
      disabledReason: managedSids.includes(sid) ? t("cluster.ha.alreadyManaged") : undefined,
    };
  }), [guests, managedSids, t]);
  const stateOptions = useMemo<SelectProps.Option[]>(() => [
    { label: t("cluster.ha.started"), value: "started", description: t("cluster.ha.startedDescription") },
    { label: t("cluster.ha.stopped"), value: "stopped", description: t("cluster.ha.stoppedDescription") },
    { label: t("cluster.ha.disabled"), value: "disabled", description: t("cluster.ha.disabledDescription") },
    { label: t("cluster.ha.ignored"), value: "ignored", description: t("cluster.ha.ignoredDescription") },
  ], [t]);
  const groupOptions = useMemo<SelectProps.Option[]>(() => [
    { label: t("cluster.ha.noGroup"), value: "" },
    ...groups.map((group) => ({ label: group.group, value: group.group, description: group.nodes })),
  ], [groups, t]);

  const submit = async () => {
    const sid = form.sid.trim();
    const nextErrors: Errors = {};
    if (!/^(?:vm|ct):[1-9]\d{2,8}$/.test(sid)) nextErrors.sid = t("cluster.ha.sidRequired");
    if (!isIntegerInRange(form.maxRestart, 0)) nextErrors.maxRestart = t("cluster.ha.retryCountInvalid");
    if (!isIntegerInRange(form.maxRelocate, 0)) nextErrors.maxRelocate = t("cluster.ha.retryCountInvalid");
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    const params = new URLSearchParams();
    params.set("sid", sid);
    params.set("max_restart", form.maxRestart.trim() || "1");
    params.set("max_relocate", form.maxRelocate.trim() || "1");
    params.set("state", form.state || "started");
    if (form.group.trim()) params.set("group", form.group.trim());
    const deleteFields: string[] = [];
    if (form.comment.trim()) params.set("comment", form.comment.trim());
    else if (editing) deleteFields.push("comment");
    if (!form.group.trim() && editing) deleteFields.push("group");
    if (deleteFields.length) params.set("delete", deleteFields.join(","));

    setSaving(true);
    setSubmitError(null);
    try {
      if (resource) {
        await apiSend(`${HA_PATHS.resources}/${encodeURIComponent(resource.sid)}`, "PUT", params);
        onSaved(t("cluster.ha.resourceUpdated"));
      } else {
        await apiSend(HA_PATHS.resources, "POST", params);
        onSaved(t("cluster.ha.resourceCreated"));
      }
    } catch (error) {
      setSubmitError(errorMessage(error, editing ? t("cluster.ha.resourceUpdateFailed") : t("cluster.ha.resourceCreateFailed")));
      setSaving(false);
    }
  };

  return (
    <FormModal
      header={editing ? t("cluster.ha.editResourceModalTitle") : t("cluster.ha.addResourceModalTitle")}
      submitLabel={editing ? t("cluster.common.saveChanges") : t("cluster.ha.addResource")}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
      submitting={saving}
      errorText={submitError}
    >
      <SpaceBetween size="m">
        <FormField label={t("cluster.ha.resourceSid")} description={editing ? undefined : t("cluster.ha.resourceSidDescription")} errorText={errors.sid}>
          {editing ? <Input value={form.sid} readOnly /> : (
            <Select
              selectedOption={guestOptions.find((option) => option.value === form.sid) ?? null}
              options={guestOptions}
              filteringType="auto"
              statusType={guestsLoading ? "loading" : "finished"}
              loadingText={t("cluster.common.loadingGuests")}
              empty={t("cluster.common.noGuests")}
              placeholder={t("cluster.ha.chooseGuest")}
              onChange={({ detail }) => update("sid", String(detail.selectedOption.value ?? ""))}
            />
          )}
        </FormField>
        <FormField label={t("cluster.ha.requestedState")} description={t("cluster.ha.requestedStateDescription")} info={<InfoLink helpId="cluster.haResources.state" />}>
          <Select selectedOption={stateOptions.find((option) => option.value === form.state) ?? null} options={stateOptions} onChange={({ detail }) => update("state", String(detail.selectedOption.value ?? "started"))} />
        </FormField>
        <FormField label={t("cluster.ha.group")} description={t("cluster.ha.groupDescription")}>
          <Select selectedOption={groupOptions.find((option) => option.value === form.group) ?? null} options={groupOptions} placeholder={t("cluster.ha.selectGroup")} onChange={({ detail }) => update("group", String(detail.selectedOption.value ?? ""))} />
        </FormField>
        <ColumnLayout columns={2}>
          <FormField label={t("cluster.ha.maxRestart")} description={t("cluster.ha.maxRestartDescription")} errorText={errors.maxRestart}>
            <Input type="number" inputMode="numeric" value={form.maxRestart} onChange={({ detail }) => update("maxRestart", detail.value)} />
          </FormField>
          <FormField label={t("cluster.ha.maxRelocate")} description={t("cluster.ha.maxRelocateDescription")} errorText={errors.maxRelocate}>
            <Input type="number" inputMode="numeric" value={form.maxRelocate} onChange={({ detail }) => update("maxRelocate", detail.value)} />
          </FormField>
        </ColumnLayout>
        <FormField label={t("cluster.ha.commentOptional")}>
          <Textarea value={form.comment} rows={2} placeholder={t("cluster.ha.commentPlaceholder")} onChange={({ detail }) => update("comment", detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
