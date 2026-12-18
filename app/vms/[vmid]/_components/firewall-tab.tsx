"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { EmptyState, formatMessage } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { setOptionalParameters } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { Translate, VmFirewallOptions, VmFirewallRule } from "./types";
import { encodeFormBody, errorText, fetchProxmox, guestPath, isEnabled, optionValue, textOrDash } from "./utils";

interface RuleForm {
  type: string;
  action: string;
  proto: string;
  source: string;
  dest: string;
  dport: string;
  comment: string;
  enable: boolean;
}

const EMPTY_RULE: RuleForm = { type: "in", action: "ACCEPT", proto: "", source: "", dest: "", dport: "", comment: "", enable: true };

function ruleForm(rule: VmFirewallRule): RuleForm {
  return {
    type: rule.type ?? "in",
    action: rule.action ?? "ACCEPT",
    proto: rule.proto ?? "",
    source: rule.source ?? "",
    dest: rule.dest ?? "",
    dport: rule.dport ?? "",
    comment: rule.comment ?? "",
    enable: isEnabled(rule.enable),
  };
}

function optionsForm(options: VmFirewallOptions | null) {
  return {
    enable: isEnabled(options?.enable),
    dhcp: isEnabled(options?.dhcp),
    macfilter: isEnabled(options?.macfilter ?? 1),
    policyIn: options?.policy_in ?? "DROP",
    policyOut: options?.policy_out ?? "ACCEPT",
  };
}

function typeOptions(t: Translate): SelectProps.Option[] {
  return [
    { label: t("vmDetail.firewall.typeIn"), value: "in" },
    { label: t("vmDetail.firewall.typeOut"), value: "out" },
    { label: t("vmDetail.firewall.typeGroup"), value: "group" },
  ];
}

function actionOptions(t: Translate): SelectProps.Option[] {
  return [
    { label: t("vmDetail.firewall.accept"), value: "ACCEPT" },
    { label: t("vmDetail.firewall.drop"), value: "DROP" },
    { label: t("vmDetail.firewall.reject"), value: "REJECT" },
  ];
}

function protocolOptions(t: Translate): SelectProps.Option[] {
  return [
    { label: t("vmDetail.firewall.anyProtocol"), value: "" },
    ...["tcp", "udp", "icmp", "icmpv6", "esp", "gre"].map((value) => ({ label: value === "icmpv6" ? "ICMPv6" : value.toUpperCase(), value })),
  ];
}

function labelFor(options: SelectProps.Option[], value: string | undefined) {
  const match = options.find((option) => (option.value ?? "").toLowerCase() === (value ?? "").toLowerCase());
  return match?.label ?? textOrDash(value);
}

/**
 * Firewall rules and options for the VM. Loads the first time the tab opens and keeps the data while the
 * user switches tabs; a node change (migration) discards the previous node's data.
 */
export function useVmFirewall(node: string | undefined, vmid: number, active: boolean) {
  const { t } = useTranslation();
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [rules, setRules] = useState<VmFirewallRule[]>([]);
  const [options, setOptions] = useState<VmFirewallOptions | null>(null);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const nodeRef = useRef(node);
  useEffect(() => { nodeRef.current = node; }, [node]);

  const loadRules = useCallback(async () => {
    if (!node) return;
    const requestNode = node;
    try {
      setRulesLoading(true);
      const next = await fetchProxmox<VmFirewallRule[]>(guestPath(node, vmid, "/firewall/rules"));
      if (nodeRef.current !== requestNode) return;
      setRules((next ?? []).slice().sort((left, right) => left.pos - right.pos));
      setRulesError(null);
    } catch (loadError) {
      if (nodeRef.current !== requestNode) return;
      setRulesError(errorText(loadError, t("vmDetail.firewall.rulesLoadError")));
    } finally {
      if (nodeRef.current === requestNode) setRulesLoading(false);
    }
  }, [node, t, vmid]);

  const loadOptions = useCallback(async () => {
    if (!node) return;
    const requestNode = node;
    try {
      setOptionsLoading(true);
      const next = await fetchProxmox<VmFirewallOptions>(guestPath(node, vmid, "/firewall/options"));
      if (nodeRef.current !== requestNode) return;
      setOptions(next ?? {});
      setOptionsError(null);
    } catch (loadError) {
      if (nodeRef.current !== requestNode) return;
      setOptionsError(errorText(loadError, t("vmDetail.firewall.optionsLoadError")));
    } finally {
      if (nodeRef.current === requestNode) setOptionsLoading(false);
    }
  }, [node, t, vmid]);

  useEffect(() => {
    if (!active || !node || loadedFor === node) return;
    // Load the tab's data once per node; the loaded marker prevents repeat requests.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadedFor(node);
    setRules([]);
    setOptions(null);
    setRulesError(null);
    setOptionsError(null);
    void Promise.all([loadRules(), loadOptions()]);
  }, [active, loadOptions, loadRules, loadedFor, node]);

  const current = loadedFor === node;
  return {
    rules: current ? rules : [],
    options: current ? options : null,
    rulesLoading: current ? rulesLoading : active,
    optionsLoading: current ? optionsLoading : active,
    rulesError: current ? rulesError : null,
    optionsError: current ? optionsError : null,
    loadRules,
    loadOptions,
  };
}

export default function FirewallTab({ node, vmid, state }: { node: string; vmid: number; state: ReturnType<typeof useVmFirewall> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const { rules, options, rulesLoading, optionsLoading, rulesError, optionsError, loadRules, loadOptions } = state;
  const [selectedPos, setSelectedPos] = useState<number | null>(null);
  const selected = rules.find((rule) => rule.pos === selectedPos) ?? null;
  const [modal, setModal] = useState<"create" | "edit" | "delete" | "options" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const types = typeOptions(t);
  const actions = actionOptions(t);
  const protocols = protocolOptions(t);
  const current = optionsForm(options);
  const onOff = (value: boolean) => (
    <ResourceStatus kind="generic" status={value ? "active" : "disabled"} label={value ? t("vmDetail.firewall.enabled") : t("vmDetail.firewall.disabled")} />
  );

  const removeRule = async (rule: VmFirewallRule) => {
    try {
      setDeleting(true);
      setDeleteError(null);
      await fetchProxmox(guestPath(node, vmid, `/firewall/rules/${rule.pos}`), { method: "DELETE", ...encodeFormBody(new URLSearchParams()) });
      setModal(null);
      setSelectedPos(null);
      addSuccess(t("vmDetail.firewall.ruleDeleted"));
      await loadRules();
    } catch (removeError) {
      setDeleteError(errorText(removeError, t("vmDetail.firewall.ruleDeleteFailed")));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SpaceBetween size="l">
      {rulesError && (
        <Alert type="error" header={t("vmDetail.firewall.rulesLoadError")} action={<Button onClick={() => void loadRules()}>{t("common.retry")}</Button>}>
          {rulesError}
        </Alert>
      )}
      <Table
        variant="container"
        wrapLines
        trackBy="pos"
        items={rules}
        loading={rulesLoading && rules.length === 0}
        loadingText={t("vmDetail.firewall.loadingRules")}
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedPos(detail.selectedItems[0]?.pos ?? null)}
        ariaLabels={{
          selectionGroupLabel: t("vmDetail.firewall.selectionGroup"),
          itemSelectionLabel: (_, item) => formatMessage(t("vmDetail.firewall.ruleName"), { pos: item.pos }),
        }}
        columnDefinitions={[
          { id: "pos", header: t("vmDetail.firewall.position"), cell: ({ pos }) => String(pos), isRowHeader: true, width: 100 },
          { id: "enable", header: t("common.status"), cell: (rule) => onOff(isEnabled(rule.enable)), minWidth: 130 },
          { id: "type", header: t("vmDetail.firewall.type"), cell: ({ type }) => labelFor(types, type) },
          { id: "action", header: t("vmDetail.firewall.action"), cell: ({ action }) => labelFor(actions, action) },
          { id: "proto", header: t("vmDetail.firewall.protocol"), cell: ({ proto }) => (proto ? labelFor(protocols, proto) : t("vmDetail.firewall.anyProtocol")) },
          { id: "source", header: t("vmDetail.firewall.source"), cell: ({ source }) => textOrDash(source) },
          { id: "dest", header: t("vmDetail.firewall.destination"), cell: ({ dest }) => textOrDash(dest) },
          { id: "dport", header: t("vmDetail.firewall.destinationPort"), cell: ({ dport }) => textOrDash(dport) },
          { id: "comment", header: t("vmDetail.firewall.comment"), cell: ({ comment }) => textOrDash(comment) },
        ]}
        empty={
          <EmptyState
            title={t("vmDetail.firewall.emptyRules")}
            description={t("vmDetail.firewall.emptyRulesDescription")}
            action={<Button onClick={() => setModal("create")}>{t("vmDetail.firewall.addRule")}</Button>}
          />
        }
        header={
          <Header
            variant="h2"
            counter={selected ? `(1/${rules.length})` : `(${rules.length})`}
            info={<InfoLink helpId="vmDetail.firewall" />}
            description={t("vmDetail.firewall.rulesDescription")}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("vmDetail.firewall.refreshRules")} loading={rulesLoading} onClick={() => void loadRules()} />
                <Button disabled={!selected} onClick={() => setModal("edit")}>{t("common.edit")}</Button>
                <Button disabled={!selected} onClick={() => { setDeleteError(null); setModal("delete"); }}>{t("common.delete")}</Button>
                <Button variant="primary" onClick={() => setModal("create")}>{t("vmDetail.firewall.addRule")}</Button>
              </SpaceBetween>
            }
          >
            {t("vmDetail.firewall.rulesTitle")}
          </Header>
        }
      />
      <Container
        header={
          <Header
            variant="h2"
            description={t("vmDetail.firewall.optionsDescription")}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("vmDetail.firewall.refreshOptions")} loading={optionsLoading} onClick={() => void loadOptions()} />
                <Button onClick={() => setModal("options")}>{t("common.edit")}</Button>
              </SpaceBetween>
            }
          >
            {t("vmDetail.firewall.optionsTitle")}
          </Header>
        }
      >
        {optionsError ? (
          <Alert type="error" header={t("vmDetail.firewall.optionsLoadError")} action={<Button onClick={() => void loadOptions()}>{t("common.retry")}</Button>}>
            {optionsError}
          </Alert>
        ) : !options ? (
          <StatusIndicator type="loading">{t("vmDetail.firewall.loadingOptions")}</StatusIndicator>
        ) : (
          <KeyValuePairs
            columns={3}
            items={[
              { label: t("vmDetail.firewall.firewall"), value: onOff(current.enable) },
              { label: t("vmDetail.firewall.dhcp"), value: onOff(current.dhcp) },
              { label: t("vmDetail.firewall.macFilter"), value: onOff(current.macfilter) },
              { label: t("vmDetail.firewall.policyIn"), value: labelFor(actions, current.policyIn) },
              { label: t("vmDetail.firewall.policyOut"), value: labelFor(actions, current.policyOut) },
            ]}
          />
        )}
      </Container>
      {(modal === "create" || (modal === "edit" && selected)) && (
        <RuleModal
          node={node}
          vmid={vmid}
          rule={modal === "edit" ? selected : null}
          onDismiss={() => setModal(null)}
          onSaved={async (created) => {
            addSuccess(created ? t("vmDetail.firewall.ruleCreated") : t("vmDetail.firewall.ruleUpdated"));
            setModal(null);
            await loadRules();
          }}
        />
      )}
      {modal === "options" && (
        <OptionsModal
          node={node}
          vmid={vmid}
          options={options}
          onDismiss={() => setModal(null)}
          onSaved={async () => {
            addSuccess(t("vmDetail.firewall.optionsUpdated"));
            setModal(null);
            await loadOptions();
          }}
        />
      )}
      <DeleteModal
        visible={modal === "delete" && !!selected}
        header={t("vmDetail.firewall.deleteHeader")}
        resourceNames={selected ? [formatMessage(t("vmDetail.firewall.ruleName"), { pos: selected.pos })] : []}
        loading={deleting}
        onDismiss={() => { setModal(null); setDeleteError(null); }}
        onConfirm={() => { if (selected) void removeRule(selected); }}
      >
        {deleteError && <Alert type="error">{deleteError}</Alert>}
      </DeleteModal>
    </SpaceBetween>
  );
}

function RuleModal({ node, vmid, rule, onDismiss, onSaved }: { node: string; vmid: number; rule: VmFirewallRule | null; onDismiss: () => void; onSaved: (created: boolean) => Promise<void> }) {
  const { t } = useTranslation();
  const [form, setForm] = useState<RuleForm>(() => (rule ? ruleForm(rule) : EMPTY_RULE));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (patch: Partial<RuleForm>) => setForm((current) => ({ ...current, ...patch }));
  const editing = rule !== null;
  const types = typeOptions(t);
  const actions = actionOptions(t);
  const protocols = protocolOptions(t);

  const save = async () => {
    try {
      setSaving(true);
      setError(null);
      const params = new URLSearchParams();
      params.set("type", form.type || "in");
      params.set("action", form.action || "ACCEPT");
      params.set("enable", form.enable ? "1" : "0");
      setOptionalParameters(params, { proto: form.proto, source: form.source, dest: form.dest, dport: form.dport, comment: form.comment }, editing);
      await fetchProxmox(guestPath(node, vmid, editing ? `/firewall/rules/${rule.pos}` : "/firewall/rules"), {
        method: editing ? "PUT" : "POST",
        ...encodeFormBody(params),
      });
      await onSaved(!editing);
    } catch (saveError) {
      setError(errorText(saveError, t(editing ? "vmDetail.firewall.ruleUpdateFailed" : "vmDetail.firewall.ruleCreateFailed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      visible
      size="medium"
      header={editing ? formatMessage(t("vmDetail.firewall.editRuleHeader"), { pos: rule.pos }) : t("vmDetail.firewall.addRule")}
      submitLabel={editing ? t("vmDetail.saveChanges") : t("vmDetail.firewall.addRule")}
      loading={saving}
      error={error}
      onDismiss={onDismiss}
      onSubmit={() => void save()}
    >
      <FormField label={t("vmDetail.firewall.type")}>
        <Select selectedOption={types.find((option) => option.value === form.type) ?? null} options={types} onChange={({ detail }) => update({ type: optionValue(detail.selectedOption) || "in" })} />
      </FormField>
      <FormField label={t("vmDetail.firewall.action")}>
        <Select selectedOption={actions.find((option) => option.value === form.action) ?? null} options={actions} onChange={({ detail }) => update({ action: optionValue(detail.selectedOption) || "ACCEPT" })} />
      </FormField>
      <FormField label={t("vmDetail.firewall.protocol")}>
        <Select selectedOption={protocols.find((option) => option.value === form.proto) ?? null} options={protocols} onChange={({ detail }) => update({ proto: optionValue(detail.selectedOption) })} />
      </FormField>
      <FormField label={t("vmDetail.firewall.source")} description={t("vmDetail.firewall.addressDescription")}>
        <Input value={form.source} placeholder={t("vmDetail.firewall.sourcePlaceholder")} onChange={({ detail }) => update({ source: detail.value })} />
      </FormField>
      <FormField label={t("vmDetail.firewall.destination")} description={t("vmDetail.firewall.addressDescription")}>
        <Input value={form.dest} placeholder={t("vmDetail.firewall.destinationPlaceholder")} onChange={({ detail }) => update({ dest: detail.value })} />
      </FormField>
      <FormField label={t("vmDetail.firewall.destinationPort")} description={t("vmDetail.firewall.portDescription")}>
        <Input value={form.dport} placeholder={t("vmDetail.firewall.portPlaceholder")} onChange={({ detail }) => update({ dport: detail.value })} />
      </FormField>
      <FormField label={<>{t("vmDetail.firewall.comment")} <i>- {t("vmDetail.optional")}</i></>}>
        <Input value={form.comment} placeholder={t("vmDetail.firewall.commentPlaceholder")} onChange={({ detail }) => update({ comment: detail.value })} />
      </FormField>
      <Checkbox checked={form.enable} description={t("vmDetail.firewall.enableDescription")} onChange={({ detail }) => update({ enable: detail.checked })}>
        {t("vmDetail.firewall.enableRule")}
      </Checkbox>
    </FormModal>
  );
}

function OptionsModal({ node, vmid, options, onDismiss, onSaved }: { node: string; vmid: number; options: VmFirewallOptions | null; onDismiss: () => void; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(() => optionsForm(options));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (patch: Partial<ReturnType<typeof optionsForm>>) => setForm((current) => ({ ...current, ...patch }));
  const actions = actionOptions(t);

  const save = async () => {
    try {
      setSaving(true);
      setError(null);
      const params = new URLSearchParams();
      params.set("enable", form.enable ? "1" : "0");
      params.set("dhcp", form.dhcp ? "1" : "0");
      params.set("macfilter", form.macfilter ? "1" : "0");
      params.set("policy_in", form.policyIn || "DROP");
      params.set("policy_out", form.policyOut || "ACCEPT");
      await fetchProxmox(guestPath(node, vmid, "/firewall/options"), { method: "PUT", ...encodeFormBody(params) });
      await onSaved();
    } catch (saveError) {
      setError(errorText(saveError, t("vmDetail.firewall.optionsUpdateFailed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal visible header={t("vmDetail.firewall.editOptions")} submitLabel={t("vmDetail.saveChanges")} loading={saving} error={error} onDismiss={onDismiss} onSubmit={() => void save()}>
      <Checkbox checked={form.enable} description={t("vmDetail.firewall.firewallDescription")} onChange={({ detail }) => update({ enable: detail.checked })}>
        {t("vmDetail.firewall.firewall")}
      </Checkbox>
      <Checkbox checked={form.dhcp} description={t("vmDetail.firewall.dhcpDescription")} onChange={({ detail }) => update({ dhcp: detail.checked })}>
        {t("vmDetail.firewall.dhcp")}
      </Checkbox>
      <Checkbox checked={form.macfilter} description={t("vmDetail.firewall.macFilterDescription")} onChange={({ detail }) => update({ macfilter: detail.checked })}>
        {t("vmDetail.firewall.macFilter")}
      </Checkbox>
      <FormField label={t("vmDetail.firewall.policyIn")} description={t("vmDetail.firewall.policyInDescription")}>
        <Select selectedOption={actions.find((option) => option.value === form.policyIn) ?? null} options={actions} onChange={({ detail }) => update({ policyIn: optionValue(detail.selectedOption) || "DROP" })} />
      </FormField>
      <FormField label={t("vmDetail.firewall.policyOut")} description={t("vmDetail.firewall.policyOutDescription")}>
        <Select selectedOption={actions.find((option) => option.value === form.policyOut) ?? null} options={actions} onChange={({ detail }) => update({ policyOut: optionValue(detail.selectedOption) || "ACCEPT" })} />
      </FormField>
    </FormModal>
  );
}

