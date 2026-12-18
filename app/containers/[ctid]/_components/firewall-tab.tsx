"use client";

import { useCallback, useEffect, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import Toggle from "@cloudscape-design/components/toggle";
import { EMPTY_VALUE, EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { setOptionalParameters } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { ContainerScope } from "./types";
import { containerPath, encodeFormBody, errorText, fetchProxmox, optionValue } from "./utils";

interface FirewallRule {
  pos: number;
  type?: string;
  action?: string;
  macro?: string;
  proto?: string;
  source?: string;
  dest?: string;
  dport?: string;
  comment?: string;
  enable?: number | boolean;
}

interface FirewallOptions {
  enable?: number | boolean;
  dhcp?: number | boolean;
  macfilter?: number | boolean;
  policy_in?: string;
  policy_out?: string;
}

interface OptionsForm { enable: boolean; dhcp: boolean; macfilter: boolean; policyIn: string; policyOut: string }
interface RuleForm { type: string; action: string; proto: string; source: string; dest: string; dport: string; comment: string; enable: boolean }

const flag = (value?: number | boolean | null) => value === 1 || value === true;

function optionsForm(options: FirewallOptions | null): OptionsForm {
  return {
    enable: flag(options?.enable),
    dhcp: flag(options?.dhcp),
    macfilter: flag(options?.macfilter ?? 1),
    policyIn: options?.policy_in ?? "DROP",
    policyOut: options?.policy_out ?? "ACCEPT",
  };
}

function ruleForm(rule: FirewallRule | null): RuleForm {
  return {
    type: rule?.type ?? "in",
    action: rule?.action ?? "ACCEPT",
    proto: rule?.proto ?? "",
    source: rule?.source ?? "",
    dest: rule?.dest ?? "",
    dport: rule?.dport ?? "",
    comment: rule?.comment ?? "",
    enable: flag(rule?.enable ?? true),
  };
}

type Dialog = "create" | "edit" | "delete" | "options" | null;

/**
 * Firewall tab: the container firewall options and its rules. Both load the first time the tab
 * opens; mount the tab with a key per node.
 */
export default function FirewallTab({ scope, active }: { scope: ContainerScope; active: boolean }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [rules, setRules] = useState<FirewallRule[]>([]);
  const [options, setOptions] = useState<FirewallOptions | null>(null);
  const [rulesLoading, setRulesLoading] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [selected, setSelected] = useState<FirewallRule[]>([]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [rule, setRule] = useState<RuleForm>(ruleForm(null));
  const [optionValues, setOptionValues] = useState<OptionsForm>(optionsForm(null));
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const path = `${containerPath(scope.node, scope.vmid)}/firewall`;

  const loadRules = useCallback(async () => {
    try {
      setRulesLoading(true);
      const next = await fetchProxmox<FirewallRule[]>(`${path}/rules`);
      setRules((next ?? []).slice().sort((left, right) => left.pos - right.pos));
      setRulesError(null);
    } catch (error) {
      setRulesError(errorText(error, t("containerDetail.firewall.rulesLoadFailed")));
    } finally {
      setRulesLoading(false);
    }
  }, [path, t]);

  const loadOptions = useCallback(async () => {
    try {
      setOptionsLoading(true);
      const next = await fetchProxmox<FirewallOptions>(`${path}/options`);
      setOptions(next ?? {});
      setOptionsError(null);
    } catch (error) {
      setOptionsError(errorText(error, t("containerDetail.firewall.optionsLoadFailed")));
    } finally {
      setOptionsLoading(false);
    }
  }, [path, t]);

  useEffect(() => {
    if (!active || initialized) return;
    // Load rules and options once, the first time the tab opens; the refresh buttons reload them.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInitialized(true);
    void Promise.all([loadRules(), loadOptions()]);
  }, [active, initialized, loadOptions, loadRules]);

  const selection = selected.filter((item) => rules.some((entry) => entry.pos === item.pos));
  const target = selection[0] ?? null;

  const typeOptions = [
    { label: t("containerDetail.firewall.in"), value: "in" },
    { label: t("containerDetail.firewall.out"), value: "out" },
    { label: t("containerDetail.firewall.group"), value: "group" },
  ];
  const actionOptions = [
    { label: t("containerDetail.firewall.accept"), value: "ACCEPT" },
    { label: t("containerDetail.firewall.drop"), value: "DROP" },
    { label: t("containerDetail.firewall.reject"), value: "REJECT" },
  ];
  const protocolOptions = [
    { label: t("containerDetail.firewall.anyProtocol"), value: "" },
    { label: "TCP", value: "tcp" },
    { label: "UDP", value: "udp" },
    { label: "ICMP", value: "icmp" },
    { label: "ICMPv6", value: "icmpv6" },
  ];
  const labelFor = (list: { label: string; value: string }[], value?: string) => {
    const match = list.find((option) => option.value.toLowerCase() === (value ?? "").toLowerCase());
    return match ? match.label : valueOrDash(value);
  };

  const open = (next: Dialog) => {
    setActionError(null);
    if (next === "create") setRule(ruleForm(null));
    if (next === "edit") setRule(ruleForm(target));
    if (next === "options") setOptionValues(optionsForm(options));
    setDialog(next);
  };
  const close = () => {
    setDialog(null);
    setActionError(null);
  };

  const run = async (request: () => Promise<void>, failure: string) => {
    try {
      setSubmitting(true);
      setActionError(null);
      await request();
    } catch (error) {
      setActionError(errorText(error, failure));
    } finally {
      setSubmitting(false);
    }
  };

  const submitRule = (mode: "create" | "edit") => {
    const failure = t(mode === "create" ? "containerDetail.firewall.ruleCreateFailed" : "containerDetail.firewall.ruleUpdateFailed");
    if (mode === "edit" && !target) {
      setActionError(failure);
      return;
    }
    void run(async () => {
      const params = new URLSearchParams();
      params.set("type", rule.type || "in");
      params.set("action", rule.action || "ACCEPT");
      params.set("enable", rule.enable ? "1" : "0");
      setOptionalParameters(params, { proto: rule.proto, source: rule.source, dest: rule.dest, dport: rule.dport, comment: rule.comment }, mode === "edit");
      await fetchProxmox(mode === "create" ? `${path}/rules` : `${path}/rules/${target?.pos ?? 0}`, { method: mode === "create" ? "POST" : "PUT", ...encodeFormBody(params) });
      addSuccess(t(mode === "create" ? "containerDetail.firewall.ruleCreated" : "containerDetail.firewall.ruleUpdated"));
      close();
      await loadRules();
    }, failure);
  };

  const deleteRule = () => {
    if (!target) return;
    void run(async () => {
      await fetchProxmox(`${path}/rules/${target.pos}`, { method: "DELETE", ...encodeFormBody(new URLSearchParams()) });
      addSuccess(t("containerDetail.firewall.ruleDeleted"));
      close();
      setSelected([]);
      await loadRules();
    }, t("containerDetail.firewall.ruleDeleteFailed"));
  };

  const saveOptions = () => {
    void run(async () => {
      const params = new URLSearchParams();
      params.set("enable", optionValues.enable ? "1" : "0");
      params.set("dhcp", optionValues.dhcp ? "1" : "0");
      params.set("macfilter", optionValues.macfilter ? "1" : "0");
      params.set("policy_in", optionValues.policyIn || "DROP");
      params.set("policy_out", optionValues.policyOut || "ACCEPT");
      await fetchProxmox(`${path}/options`, { method: "PUT", ...encodeFormBody(params) });
      addSuccess(formatMessage(t("containerDetail.firewall.optionsUpdated"), { id: scope.vmid }));
      close();
      await loadOptions();
    }, t("containerDetail.firewall.optionsFailed"));
  };

  const shownOptions = optionsForm(options);
  const onOff = (value: boolean) => <StatusIndicator type={value ? "success" : "stopped"}>{value ? t("containerDetail.firewall.on") : t("containerDetail.firewall.off")}</StatusIndicator>;
  const ruleFields = (
    <>
      <FormField label={t("containerDetail.firewall.direction")}>
        <Select selectedOption={typeOptions.find((option) => option.value === rule.type) ?? null} options={typeOptions} onChange={({ detail }) => setRule((current) => ({ ...current, type: optionValue(detail.selectedOption) || "in" }))} />
      </FormField>
      <FormField label={t("containerDetail.firewall.action")}>
        <Select selectedOption={actionOptions.find((option) => option.value === rule.action) ?? null} options={actionOptions} onChange={({ detail }) => setRule((current) => ({ ...current, action: optionValue(detail.selectedOption) || "ACCEPT" }))} />
      </FormField>
      <FormField label={t("containerDetail.firewall.protocol")}>
        <Select selectedOption={protocolOptions.find((option) => option.value === rule.proto) ?? null} options={protocolOptions} onChange={({ detail }) => setRule((current) => ({ ...current, proto: optionValue(detail.selectedOption) }))} />
      </FormField>
      <FormField label={t("containerDetail.firewall.source")} description={t("containerDetail.firewall.sourceDescription")}>
        <Input value={rule.source} onChange={({ detail }) => setRule((current) => ({ ...current, source: detail.value }))} />
      </FormField>
      <FormField label={t("containerDetail.firewall.destination")} description={t("containerDetail.firewall.destinationDescription")}>
        <Input value={rule.dest} onChange={({ detail }) => setRule((current) => ({ ...current, dest: detail.value }))} />
      </FormField>
      <FormField label={t("containerDetail.firewall.destinationPort")} description={t("containerDetail.firewall.destinationPortDescription")}>
        <Input value={rule.dport} onChange={({ detail }) => setRule((current) => ({ ...current, dport: detail.value }))} />
      </FormField>
      <FormField label={t("containerDetail.firewall.comment")}>
        <Textarea value={rule.comment} rows={2} onChange={({ detail }) => setRule((current) => ({ ...current, comment: detail.value }))} />
      </FormField>
      <Toggle checked={rule.enable} onChange={({ detail }) => setRule((current) => ({ ...current, enable: detail.checked }))}>
        {t("containerDetail.firewall.enableRule")}
      </Toggle>
    </>
  );

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description={t("containerDetail.firewall.optionsDescription")}
            info={<InfoLink helpId="containerDetail.firewall" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("containerDetail.firewall.refreshOptions")} loading={optionsLoading} onClick={() => void loadOptions()} />
                <Button disabled={optionsLoading} onClick={() => open("options")}>{t("containerDetail.firewall.editOptions")}</Button>
              </SpaceBetween>
            }
          >
            {t("containerDetail.firewall.options")}
          </Header>
        }
      >
        <SpaceBetween size="m">
          {optionsError ? (
            <Alert type="error" header={t("containerDetail.firewall.optionsLoadFailed")} action={<Button onClick={() => void loadOptions()}>{t("common.retry")}</Button>}>
              {optionsError}
            </Alert>
          ) : null}
          {optionsLoading && !options ? (
            <StatusIndicator type="loading">{t("containerDetail.firewall.loadingOptions")}</StatusIndicator>
          ) : (
            <KeyValuePairs
              columns={4}
              items={[
                { label: t("containerDetail.firewall.enabled"), value: onOff(shownOptions.enable) },
                { label: t("containerDetail.firewall.dhcp"), value: onOff(shownOptions.dhcp) },
                { label: t("containerDetail.firewall.macfilter"), value: onOff(shownOptions.macfilter) },
                { label: t("containerDetail.firewall.policyIn"), value: labelFor(actionOptions, shownOptions.policyIn) },
                { label: t("containerDetail.firewall.policyOut"), value: labelFor(actionOptions, shownOptions.policyOut) },
              ]}
            />
          )}
        </SpaceBetween>
      </Container>
      {rulesError ? (
        <Alert type="error" header={t("containerDetail.firewall.rulesLoadFailed")} action={<Button onClick={() => void loadRules()}>{t("common.retry")}</Button>}>
          {rulesError}
        </Alert>
      ) : null}
      <Table
        variant="container"
        trackBy="pos"
        items={rules}
        wrapLines
        loading={rulesLoading}
        loadingText={t("containerDetail.firewall.loadingRules")}
        selectionType="single"
        selectedItems={selection}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        ariaLabels={{
          selectionGroupLabel: t("containerDetail.firewall.selectionGroup"),
          itemSelectionLabel: (_, item) => formatMessage(t("containerDetail.firewall.selectItem"), { pos: item.pos }),
        }}
        header={
          <Header
            variant="h2"
            counter={selection.length ? `(1/${rules.length})` : `(${rules.length})`}
            description={t("containerDetail.firewall.rulesDescription")}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("containerDetail.firewall.refreshRules")} loading={rulesLoading} onClick={() => void loadRules()} />
                <Button disabled={!target} onClick={() => open("edit")}>{t("containerDetail.firewall.editRule")}</Button>
                <Button disabled={!target} onClick={() => open("delete")}>{t("containerDetail.firewall.deleteRule")}</Button>
                <Button variant="primary" onClick={() => open("create")}>{t("containerDetail.firewall.addRule")}</Button>
              </SpaceBetween>
            }
          >
            {t("containerDetail.firewall.rules")}
          </Header>
        }
        columnDefinitions={[
          { id: "pos", header: t("containerDetail.firewall.position"), cell: ({ pos }) => String(pos), isRowHeader: true },
          { id: "enable", header: t("containerDetail.firewall.status"), cell: ({ enable }) => onOff(flag(enable)), minWidth: 130 },
          { id: "type", header: t("containerDetail.firewall.direction"), cell: ({ type }) => labelFor(typeOptions, type) },
          { id: "action", header: t("containerDetail.firewall.action"), cell: ({ action }) => labelFor(actionOptions, action) },
          {
            id: "service",
            header: t("containerDetail.firewall.service"),
            cell: ({ macro, proto }) => (macro ? macro : proto ? labelFor(protocolOptions, proto) : EMPTY_VALUE),
          },
          { id: "source", header: t("containerDetail.firewall.source"), cell: ({ source }) => valueOrDash(source) },
          { id: "dest", header: t("containerDetail.firewall.destination"), cell: ({ dest }) => valueOrDash(dest) },
          { id: "dport", header: t("containerDetail.firewall.destinationPort"), cell: ({ dport }) => valueOrDash(dport) },
          { id: "comment", header: t("containerDetail.firewall.comment"), cell: ({ comment }) => valueOrDash(comment) },
        ]}
        empty={
          <EmptyState
            title={t("containerDetail.firewall.noRules")}
            description={t("containerDetail.firewall.noRulesDescription")}
            action={<Button onClick={() => open("create")}>{t("containerDetail.firewall.addRule")}</Button>}
          />
        }
      />
      <FormModal
        visible={dialog === "create" || dialog === "edit"}
        header={t(dialog === "edit" ? "containerDetail.firewall.editRuleTitle" : "containerDetail.firewall.addRuleTitle")}
        submitLabel={dialog === "edit" ? t("common.save") : t("containerDetail.firewall.addRule")}
        loading={submitting}
        error={actionError}
        onDismiss={close}
        onSubmit={() => submitRule(dialog === "edit" ? "edit" : "create")}
      >
        {ruleFields}
      </FormModal>
      <FormModal
        visible={dialog === "options"}
        header={t("containerDetail.firewall.editOptionsTitle")}
        submitLabel={t("common.save")}
        loading={submitting}
        error={actionError}
        errorHeader={t("containerDetail.firewall.optionsFailed")}
        onDismiss={close}
        onSubmit={saveOptions}
      >
        <Toggle checked={optionValues.enable} onChange={({ detail }) => setOptionValues((current) => ({ ...current, enable: detail.checked }))}>
          {t("containerDetail.firewall.enabled")}
        </Toggle>
        <Toggle checked={optionValues.dhcp} description={t("containerDetail.firewall.dhcpDescription")} onChange={({ detail }) => setOptionValues((current) => ({ ...current, dhcp: detail.checked }))}>
          {t("containerDetail.firewall.dhcp")}
        </Toggle>
        <Toggle checked={optionValues.macfilter} description={t("containerDetail.firewall.macfilterDescription")} onChange={({ detail }) => setOptionValues((current) => ({ ...current, macfilter: detail.checked }))}>
          {t("containerDetail.firewall.macfilter")}
        </Toggle>
        <FormField label={t("containerDetail.firewall.policyIn")}>
          <Select selectedOption={actionOptions.find((option) => option.value === optionValues.policyIn) ?? null} options={actionOptions} onChange={({ detail }) => setOptionValues((current) => ({ ...current, policyIn: optionValue(detail.selectedOption) || "DROP" }))} />
        </FormField>
        <FormField label={t("containerDetail.firewall.policyOut")}>
          <Select selectedOption={actionOptions.find((option) => option.value === optionValues.policyOut) ?? null} options={actionOptions} onChange={({ detail }) => setOptionValues((current) => ({ ...current, policyOut: optionValue(detail.selectedOption) || "ACCEPT" }))} />
        </FormField>
      </FormModal>
      <DeleteModal
        visible={dialog === "delete"}
        header={t("containerDetail.firewall.deleteRuleTitle")}
        resourceNames={[formatMessage(t("containerDetail.firewall.ruleName"), { pos: target?.pos ?? "" })]}
        loading={submitting}
        onDismiss={close}
        onConfirm={deleteRule}
      >
        {actionError ? <Alert type="error" header={t("containerDetail.firewall.ruleDeleteFailed")}>{actionError}</Alert> : null}
      </DeleteModal>
    </SpaceBetween>
  );
}
