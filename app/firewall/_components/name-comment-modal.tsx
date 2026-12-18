"use client";

import { useState } from "react";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { formatMessage } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";
import { apiSend, errorMessage } from "@/app/cluster/_shared/api";
import { FormModal } from "@/app/cluster/_shared/form-modal";
import { FIREWALL_NAME_PATTERN, FIREWALL_PATHS } from "./firewall-model";

interface NamedObject {
  name: string;
  comment?: string;
  digest?: string;
}

/**
 * Create a security group or IP set, or edit its comment. Proxmox VE updates the comment through the
 * create call with `rename` set to the current name.
 */
export function NameCommentModal({ kind, existing, onDismiss, onSaved }: {
  kind: "group" | "ipset";
  existing: NamedObject | null;
  onDismiss: () => void;
  onSaved: (message: string, name: string) => void;
}) {
  const { t } = useTranslation();
  const editing = !!existing;
  const prefix = kind === "group" ? "firewall.groups" : "firewall.ipSets";
  const [name, setName] = useState(existing?.name ?? "");
  const [comment, setComment] = useState(existing?.comment ?? "");
  const [nameError, setNameError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(kind === "group" ? t("firewall.groupNameRequired") : t("firewall.ipSetNameRequired"));
      return;
    }
    if (!editing && !FIREWALL_NAME_PATTERN.test(trimmed)) {
      setNameError(t("firewall.common.nameInvalid"));
      return;
    }
    const params = new URLSearchParams();
    params.set(kind === "group" ? "group" : "name", trimmed);
    if (comment.trim()) params.set("comment", comment.trim());
    if (existing) {
      params.set("rename", existing.name);
      if (!comment.trim()) params.set("comment", "");
      if (existing.digest) params.set("digest", existing.digest);
    }
    setSaving(true);
    setSubmitError(null);
    try {
      await apiSend(kind === "group" ? FIREWALL_PATHS.groups : FIREWALL_PATHS.ipSets, "POST", params);
      onSaved(formatMessage(t(editing ? `${prefix}.updated` : `${prefix}.created`), { name: trimmed }), trimmed);
    } catch (error) {
      setSubmitError(errorMessage(error, t(editing ? `${prefix}.updateFailed` : `${prefix}.createFailed`)));
      setSaving(false);
    }
  };

  return (
    <FormModal
      header={t(editing ? `${prefix}.editTitle` : `${prefix}.createTitle`)}
      submitLabel={editing ? t("firewall.common.saveChanges") : t(`${prefix}.create`)}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
      submitting={saving}
      errorText={submitError}
    >
      <SpaceBetween size="m">
        <FormField label={t("common.name")} constraintText={editing ? undefined : t("firewall.common.nameConstraint")} errorText={nameError}>
          <Input
            value={name}
            readOnly={editing}
            placeholder={kind === "group" ? t("firewall.groupNamePlaceholder") : t("firewall.ipSetNamePlaceholder")}
            onChange={({ detail }) => { setName(detail.value); setNameError(undefined); }}
          />
        </FormField>
        <FormField label={t("firewall.common.descriptionOptional")}>
          <Textarea value={comment} rows={2} placeholder={t("firewall.commentPlaceholder")} onChange={({ detail }) => setComment(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
