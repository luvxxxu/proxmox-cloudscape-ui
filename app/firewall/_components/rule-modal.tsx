"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import Toggle from "@cloudscape-design/components/toggle";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { setOptionalParameters } from "@/app/lib/resource-api";
import { apiGet, apiSend, errorMessage, isFlagSet } from "@/app/cluster/_shared/api";
import { FormModal } from "@/app/cluster/_shared/form-modal";
import { FIREWALL_PATHS, MACROS, PROTOCOLS, type FirewallGroup, type FirewallRule } from "./firewall-model";

interface RuleFormState {
  type: string;
  action: string;
  macro: string;
  proto: string;
  source: string;
  dest: string;
  dport: string;
  sport: string;
  comment: string;
  enable: boolean;
}

function initialForm(rule: FirewallRule | null): RuleFormState {
  if (!rule) return { type: "in", action: "ACCEPT", macro: "", proto: "", source: "", dest: "", dport: "", sport: "", comment: "", enable: true };
  return {
    type: rule.type ?? "in",
    action: rule.action ?? "ACCEPT",
    macro: rule.macro ?? "",
    proto: rule.proto ?? "",
    source: rule.source ?? "",
    dest: rule.dest ?? "",
    dport: rule.dport ?? "",
    sport: rule.sport ?? "",
    comment: rule.comment ?? "",
    enable: isFlagSet(rule.enable),
  };
}

/** Keep a value that isn't in the preset list selectable (for example a macro set from another tool). */
function withCurrent(options: SelectProps.Option[], value: string): SelectProps.Option[] {
  return value && !options.some((option) => option.value === value) ? [...options, { label: value, value }] : options;
}

export function RuleModal({ basePath, rule, allowGroupType, onDismiss, onSaved }: {
  /** Rules collection path: the cluster rules or one security group. */
  basePath: string;
  /** The rule to edit, or null to add one. */
  rule: FirewallRule | null;
  /** Cluster rules can insert a security group; rules inside a group can't. */
  allowGroupType: boolean;
  onDismiss: () => void;
  onSaved: (message: string) => void;
}) {
  const { t } = useTranslation();
  const editing = !!rule;
  const [form, setForm] = useState<RuleFormState>(() => initialForm(rule));
  const [groups, setGroups] = useState<FirewallGroup[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(allowGroupType);
  const [actionError, setActionError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isGroup = form.type === "group";

  const loadGroups = useCallback(async () => {
    try {
      setGroups((await apiGet<FirewallGroup[]>(FIREWALL_PATHS.groups)) ?? []);
    } catch {
      setGroups([]);
    } finally {
      setGroupsLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    if (allowGroupType) void loadGroups();
  }, [allowGroupType, loadGroups]);

  const update = <K extends keyof RuleFormState>(key: K, value: RuleFormState[K]) => setForm((current) => ({ ...current, [key]: value }));

  const typeOptions = useMemo<SelectProps.Option[]>(() => [
    { label: t("firewall.typeIn"), value: "in", description: t("firewall.rules.typeInDescription") },
    { label: t("firewall.typeOut"), value: "out", description: t("firewall.rules.typeOutDescription") },
    ...(allowGroupType ? [{ label: t("firewall.rules.typeGroup"), value: "group", description: t("firewall.rules.typeGroupDescription") }] : []),
  ], [allowGroupType, t]);
  const actionOptions = useMemo<SelectProps.Option[]>(() => isGroup
    ? withCurrent(groups.map((group) => ({ label: group.group, value: group.group, description: group.comment })), form.action)
    : [
      { label: t("firewall.actionAccept"), value: "ACCEPT", description: t("firewall.rules.acceptDescription") },
      { label: t("firewall.actionDrop"), value: "DROP", description: t("firewall.rules.dropDescription") },
      { label: t("firewall.actionReject"), value: "REJECT", description: t("firewall.rules.rejectDescription") },
    ], [form.action, groups, isGroup, t]);
  const macroOptions = useMemo<SelectProps.Option[]>(() => withCurrent([{ label: t("firewall.noneOption"), value: "" }, ...MACROS.map((macro) => ({ label: macro, value: macro }))], form.macro), [form.macro, t]);
  const protocolOptions = useMemo<SelectProps.Option[]>(() => withCurrent([{ label: t("firewall.anyProtocol"), value: "" }, ...PROTOCOLS], form.proto), [form.proto, t]);

  const submit = async () => {
    if (isGroup && !form.action.trim()) {
      setActionError(t("firewall.rules.groupRequired"));
      return;
    }
    const params = new URLSearchParams();
    params.set("type", form.type || "in");
    params.set("action", form.action || "ACCEPT");
    params.set("enable", form.enable ? "1" : "0");
    setOptionalParameters(params, isGroup
      ? { comment: form.comment }
      : { macro: form.macro, proto: form.proto, source: form.source, dest: form.dest, dport: form.dport, sport: form.sport, comment: form.comment }, editing);
    setSaving(true);
    setSubmitError(null);
    try {
      if (rule) {
        await apiSend(`${basePath}/${rule.pos}`, "PUT", params);
        onSaved(t("firewall.updateRuleSuccess"));
      } else {
        await apiSend(basePath, "POST", params);
        onSaved(t("firewall.createRuleSuccess"));
      }
    } catch (error) {
      setSubmitError(errorMessage(error, editing ? t("firewall.updateRuleFailed") : t("firewall.createRuleFailed")));
      setSaving(false);
    }
  };

  return (
    <FormModal
      size="large"
      header={editing ? t("firewall.editRuleModalTitle") : t("firewall.addRuleModalTitle")}
      submitLabel={editing ? t("firewall.common.saveChanges") : t("firewall.addRule")}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
      submitting={saving}
      errorText={submitError}
    >
      <SpaceBetween size="m">
        <ColumnLayout columns={2}>
          <FormField label={t("firewall.rules.direction")}>
            <Select
              selectedOption={typeOptions.find((option) => option.value === form.type) ?? null}
              options={typeOptions}
              onChange={({ detail }) => {
                const type = String(detail.selectedOption.value ?? "in");
                setForm((current) => ({ ...current, type, action: type === "group" ? "" : current.action && current.type !== "group" ? current.action : "ACCEPT" }));
                setActionError(undefined);
              }}
            />
          </FormField>
          <FormField label={isGroup ? t("firewall.rules.securityGroup") : t("firewall.action")} errorText={actionError}>
            <Select
              selectedOption={actionOptions.find((option) => option.value === form.action) ?? null}
              options={actionOptions}
              statusType={isGroup && groupsLoading ? "loading" : "finished"}
              loadingText={t("firewall.loadingGroups")}
              empty={t("firewall.noGroups")}
              placeholder={isGroup ? t("firewall.rules.chooseGroup") : undefined}
              onChange={({ detail }) => { update("action", String(detail.selectedOption.value ?? "")); setActionError(undefined); }}
            />
          </FormField>
        </ColumnLayout>
        {isGroup ? null : (
          <>
            <ColumnLayout columns={2}>
              <FormField label={t("firewall.macro")} description={t("firewall.rules.macroDescription")} info={<InfoLink helpId="firewall.rules.macro" />}>
                <Select selectedOption={macroOptions.find((option) => option.value === form.macro) ?? null} options={macroOptions} onChange={({ detail }) => update("macro", String(detail.selectedOption.value ?? ""))} />
              </FormField>
              <FormField label={t("firewall.protocol")} description={t("firewall.rules.protocolDescription")}>
                <Select selectedOption={protocolOptions.find((option) => option.value === form.proto) ?? null} options={protocolOptions} onChange={({ detail }) => update("proto", String(detail.selectedOption.value ?? ""))} />
              </FormField>
            </ColumnLayout>
            <ColumnLayout columns={2}>
              <FormField label={t("firewall.source")} description={t("firewall.rules.addressDescription")}>
                <Input value={form.source} placeholder={t("firewall.sourcePlaceholder")} onChange={({ detail }) => update("source", detail.value)} />
              </FormField>
              <FormField label={t("firewall.destination")} description={t("firewall.rules.addressDescription")}>
                <Input value={form.dest} placeholder={t("firewall.destinationPlaceholder")} onChange={({ detail }) => update("dest", detail.value)} />
              </FormField>
              <FormField label={t("firewall.sourcePort")} description={t("firewall.rules.portDescription")}>
                <Input value={form.sport} placeholder={t("firewall.sourcePortPlaceholder")} onChange={({ detail }) => update("sport", detail.value)} />
              </FormField>
              <FormField label={t("firewall.destinationPort")} description={t("firewall.rules.portDescription")}>
                <Input value={form.dport} placeholder={t("firewall.destinationPortPlaceholder")} onChange={({ detail }) => update("dport", detail.value)} />
              </FormField>
            </ColumnLayout>
          </>
        )}
        <FormField label={t("firewall.rules.commentOptional")}>
          <Textarea value={form.comment} rows={2} placeholder={t("firewall.commentPlaceholder")} onChange={({ detail }) => update("comment", detail.value)} />
        </FormField>
        <Toggle checked={form.enable} description={t("firewall.rules.enableDescription")} onChange={({ detail }) => update("enable", detail.checked)}>
          {t("firewall.rules.enableRule")}
        </Toggle>
      </SpaceBetween>
    </FormModal>
  );
}
