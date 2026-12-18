"use client";

import { useState } from "react";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { formatMessage } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";
import { apiSend, errorMessage, isFlagSet } from "@/app/cluster/_shared/api";
import { FormModal } from "@/app/cluster/_shared/form-modal";
import { FIREWALL_PATHS, type FirewallIpSetEntry } from "./firewall-model";

/** Add an entry (IP address, CIDR, or alias) to an IP set, or edit the comment and exclusion of one. */
export function IpSetEntryModal({ ipSet, entry, onDismiss, onSaved }: {
  ipSet: string;
  entry: FirewallIpSetEntry | null;
  onDismiss: () => void;
  onSaved: (message: string) => void;
}) {
  const { t } = useTranslation();
  const editing = !!entry;
  const [cidr, setCidr] = useState(entry?.cidr ?? "");
  const [nomatch, setNomatch] = useState(isFlagSet(entry?.nomatch));
  const [comment, setComment] = useState(entry?.comment ?? "");
  const [cidrError, setCidrError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const value = cidr.trim();
    if (!value) {
      setCidrError(t("firewall.ipSets.cidrRequired"));
      return;
    }
    const params = new URLSearchParams();
    if (!editing) params.set("cidr", value);
    params.set("nomatch", nomatch ? "1" : "0");
    if (comment.trim() || editing) params.set("comment", comment.trim());
    setSaving(true);
    setSubmitError(null);
    try {
      if (entry) {
        await apiSend(FIREWALL_PATHS.ipSetEntry(ipSet, entry.cidr), "PUT", params);
        onSaved(formatMessage(t("firewall.ipSets.entryUpdated"), { cidr: entry.cidr }));
      } else {
        await apiSend(FIREWALL_PATHS.ipSet(ipSet), "POST", params);
        onSaved(formatMessage(t("firewall.ipSets.entryAdded"), { cidr: value }));
      }
    } catch (error) {
      setSubmitError(errorMessage(error, editing ? t("firewall.ipSets.entryUpdateFailed") : t("firewall.ipSets.entryAddFailed")));
      setSaving(false);
    }
  };

  return (
    <FormModal
      header={editing ? t("firewall.ipSets.editEntryTitle") : t("firewall.ipSets.addEntryTitle")}
      submitLabel={editing ? t("firewall.common.saveChanges") : t("firewall.ipSets.addEntry")}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
      submitting={saving}
      errorText={submitError}
    >
      <SpaceBetween size="m">
        <FormField label={t("firewall.ipSets.address")} description={editing ? undefined : t("firewall.ipSets.addressDescription")} errorText={cidrError}>
          <Input value={cidr} readOnly={editing} placeholder={t("firewall.aliasCidrPlaceholder")} onChange={({ detail }) => { setCidr(detail.value); setCidrError(undefined); }} />
        </FormField>
        <Checkbox checked={nomatch} description={t("firewall.ipSets.excludeDescription")} onChange={({ detail }) => setNomatch(detail.checked)}>
          {t("firewall.ipSets.exclude")}
        </Checkbox>
        <FormField label={t("firewall.common.descriptionOptional")}>
          <Textarea value={comment} rows={2} placeholder={t("firewall.commentPlaceholder")} onChange={({ detail }) => setComment(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
