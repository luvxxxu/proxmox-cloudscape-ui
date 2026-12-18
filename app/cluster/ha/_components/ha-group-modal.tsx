"use client";

import { useState } from "react";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { apiSend, errorMessage, isFlagSet } from "@/app/cluster/_shared/api";
import { FormModal } from "@/app/cluster/_shared/form-modal";
import { HA_PATHS, type HaGroup } from "./ha-model";

interface GroupFormState {
  group: string;
  nodes: string;
  restricted: boolean;
  nofailback: boolean;
  comment: string;
}

type Errors = Partial<Record<"group" | "nodes", string>>;

export function HaGroupModal({ group, onDismiss, onSaved }: {
  /** The group to edit, or null to create one. */
  group: HaGroup | null;
  onDismiss: () => void;
  onSaved: (message: string) => void;
}) {
  const { t } = useTranslation();
  const editing = !!group;
  const [form, setForm] = useState<GroupFormState>(() => group
    ? { group: group.group, nodes: group.nodes ?? "", restricted: isFlagSet(group.restricted), nofailback: isFlagSet(group.nofailback), comment: group.comment ?? "" }
    : { group: "", nodes: "", restricted: false, nofailback: false, comment: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const name = form.group.trim();
    const nodes = form.nodes.trim();
    const nextErrors: Errors = {};
    if (!name) nextErrors.group = t("cluster.ha.groupRequired");
    else if (!editing && !/^[A-Za-z][A-Za-z0-9_-]+$/.test(name)) nextErrors.group = t("cluster.ha.groupNameInvalid");
    if (!nodes) nextErrors.nodes = t("cluster.ha.nodesRequired");
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    const params = new URLSearchParams();
    params.set("group", name);
    params.set("nodes", nodes);
    params.set("restricted", form.restricted ? "1" : "0");
    params.set("nofailback", form.nofailback ? "1" : "0");
    if (form.comment.trim()) params.set("comment", form.comment.trim());
    else if (editing) params.set("delete", "comment");

    setSaving(true);
    setSubmitError(null);
    try {
      if (group) {
        await apiSend(`${HA_PATHS.groups}/${encodeURIComponent(group.group)}`, "PUT", params);
        onSaved(t("cluster.ha.groupUpdated"));
      } else {
        await apiSend(HA_PATHS.groups, "POST", params);
        onSaved(t("cluster.ha.groupCreated"));
      }
    } catch (error) {
      setSubmitError(errorMessage(error, editing ? t("cluster.ha.groupUpdateFailed") : t("cluster.ha.groupCreateFailed")));
      setSaving(false);
    }
  };

  return (
    <FormModal
      header={editing ? t("cluster.ha.editGroupModalTitle") : t("cluster.ha.createGroupModalTitle")}
      submitLabel={editing ? t("cluster.common.saveChanges") : t("cluster.ha.createGroup")}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
      submitting={saving}
      errorText={submitError}
    >
      <SpaceBetween size="m">
        <FormField label={t("cluster.ha.groupName")} constraintText={editing ? undefined : t("cluster.ha.groupNameConstraint")} errorText={errors.group}>
          <Input value={form.group} readOnly={editing} placeholder={t("cluster.ha.groupNamePlaceholder")} onChange={({ detail }) => { setForm((current) => ({ ...current, group: detail.value })); setErrors((current) => ({ ...current, group: undefined })); }} />
        </FormField>
        <FormField label={t("cluster.ha.nodes")} description={t("cluster.ha.nodesHelp")} info={<InfoLink helpId="cluster.haGroups.nodes" />} errorText={errors.nodes}>
          <Input value={form.nodes} placeholder={t("cluster.ha.nodesPlaceholder")} onChange={({ detail }) => { setForm((current) => ({ ...current, nodes: detail.value })); setErrors((current) => ({ ...current, nodes: undefined })); }} />
        </FormField>
        <FormField label={t("cluster.ha.placement")}>
          <SpaceBetween size="xs">
            <Checkbox checked={form.restricted} description={t("cluster.ha.restrictedDescription")} onChange={({ detail }) => setForm((current) => ({ ...current, restricted: detail.checked }))}>{t("cluster.ha.restrictedLabel")}</Checkbox>
            <Checkbox checked={form.nofailback} description={t("cluster.ha.noFailbackDescription")} onChange={({ detail }) => setForm((current) => ({ ...current, nofailback: detail.checked }))}>{t("cluster.ha.noFailbackLabel")}</Checkbox>
          </SpaceBetween>
        </FormField>
        <FormField label={t("cluster.ha.commentOptional")}>
          <Textarea value={form.comment} rows={2} placeholder={t("cluster.ha.commentPlaceholder")} onChange={({ detail }) => setForm((current) => ({ ...current, comment: detail.value }))} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
