"use client";

import { useMemo, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Autosuggest from "@cloudscape-design/components/autosuggest";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import Toggle from "@cloudscape-design/components/toggle";
import { EmptyState, formatMessage, NoMatchState, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { setOptionalParameters } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import { requestResource } from "@/app/lib/resource-request";
import { EditModal, errorMessage, FORM_HEADERS, nodePath, SectionError, useNodeResource } from "./shared";
import type { PveNodeFirewallLogEntry, PveNodeFirewallOptions, PveNodeFirewallRule } from "./types";

interface RuleForm {
  type: string;
  action: string;
  macro: string;
  proto: string;
  source: string;
  dest: string;
  dport: string;
  sport: string;
  comment: string;
  enable: number;
}

const DIRECTIONS = ["in", "out", "group"];
const LOG_LEVELS = ["nolog", "emerg", "alert", "crit", "err", "warning", "notice", "info", "debug"];

function RuleEnabled({ enable }: { enable?: number }) {
  const { t } = useTranslation();
  return <StatusIndicator type={enable ? "success" : "stopped"}>{t(enable ? "nodeDetail.firewallRules.enabled" : "nodeDetail.firewallRules.disabled")}</StatusIndicator>;
}

function RulesSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const rules = useNodeResource<PveNodeFirewallRule[]>(nodePath(node, "firewall/rules"), t("nodeDetail.failedToLoadFirewallRules"), refreshToken);
  const items = useMemo(() => (Array.isArray(rules.data) ? rules.data : []), [rules.data]);
  const [form, setForm] = useState<RuleForm | null>(null);
  const [editPos, setEditPos] = useState<number | null>(null);
  const [formErrors, setFormErrors] = useState<{ type?: string; action?: string }>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const columns: TableProps.ColumnDefinition<PveNodeFirewallRule>[] = [
    { id: "pos", header: t("nodeDetail.firewallPosition"), cell: ({ pos }) => valueOrDash(pos === undefined ? undefined : String(pos)), isRowHeader: true, width: 100 },
    { id: "enable", header: t("common.status"), cell: ({ enable }) => <RuleEnabled enable={enable} /> },
    { id: "type", header: t("nodeDetail.firewallRules.direction"), cell: ({ type }) => (type && DIRECTIONS.includes(type) ? t(`nodeDetail.firewallRules.directions.${type}`) : valueOrDash(type)) },
    { id: "action", header: t("nodeDetail.firewallAction"), cell: ({ action }) => valueOrDash(action) },
    { id: "macro", header: t("nodeDetail.firewallMacro"), cell: ({ macro }) => valueOrDash(macro) },
    { id: "proto", header: t("nodeDetail.firewallProtocol"), cell: ({ proto }) => valueOrDash(proto) },
    { id: "source", header: t("nodeDetail.firewallSource"), cell: ({ source }) => valueOrDash(source) },
    { id: "dest", header: t("nodeDetail.firewallDest"), cell: ({ dest }) => valueOrDash(dest) },
    { id: "dport", header: t("nodeDetail.firewallRules.destinationPort"), cell: ({ dport }) => valueOrDash(dport) },
    { id: "sport", header: t("nodeDetail.firewallSport"), cell: ({ sport }) => valueOrDash(sport) },
    { id: "comment", header: t("nodeDetail.firewallComment"), cell: ({ comment }) => valueOrDash(comment) },
  ];
  const { items: visibleItems, collectionProps } = useCollection(items, {
    selection: { trackBy: (item) => String(item.pos ?? item.type ?? "rule"), keepSelection: true },
  });
  const selected = collectionProps.selectedItems?.[0];
  const rule = selected ? items.find((item) => item.pos === selected.pos) : undefined;

  const openForm = (target?: PveNodeFirewallRule) => {
    setEditPos(target?.pos ?? null);
    setForm({
      type: target?.type ?? "",
      action: target?.action ?? "",
      macro: target?.macro ?? "",
      proto: target?.proto ?? "",
      source: target?.source ?? "",
      dest: target?.dest ?? "",
      dport: target?.dport ?? "",
      sport: target?.sport ?? "",
      comment: target?.comment ?? "",
      enable: target ? target.enable ?? 0 : 1,
    });
    setFormErrors({});
    setSaveError(null);
  };

  const save = async () => {
    if (!form) return;
    const errors = {
      type: form.type.trim() ? undefined : t("nodeDetail.firewallRules.directionRequired"),
      action: form.action.trim() ? undefined : t("nodeDetail.firewallRules.actionRequired"),
    };
    if (errors.type || errors.action) {
      setFormErrors(errors);
      return;
    }
    const editing = editPos !== null;
    try {
      setSaving(true);
      setSaveError(null);
      const body = new URLSearchParams({ type: form.type.trim(), action: form.action.trim(), enable: String(form.enable) });
      setOptionalParameters(body, {
        macro: form.macro, proto: form.proto, source: form.source,
        dest: form.dest, dport: form.dport, sport: form.sport, comment: form.comment,
      }, editing);
      await requestResource(editing ? nodePath(node, `firewall/rules/${editPos}`) : nodePath(node, "firewall/rules"), {
        method: editing ? "PUT" : "POST",
        headers: FORM_HEADERS,
        body: body.toString(),
      });
      addSuccess(t(editing ? "nodeDetail.firewallRuleUpdated" : "nodeDetail.firewallRuleCreated"));
      setForm(null);
      await rules.reload();
    } catch (failure) {
      setSaveError(errorMessage(failure, t(editing ? "nodeDetail.failedToUpdateFirewallRule" : "nodeDetail.failedToCreateFirewallRule")));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (deleteTarget === null) return;
    try {
      setDeleting(true);
      setDeleteError(null);
      await requestResource(nodePath(node, `firewall/rules/${deleteTarget}`), { method: "DELETE", headers: FORM_HEADERS, body: new URLSearchParams().toString() });
      addSuccess(t("nodeDetail.firewallRuleDeleted"));
      setDeleteTarget(null);
      await rules.reload();
    } catch (failure) {
      setDeleteError(errorMessage(failure, t("nodeDetail.failedToDeleteFirewallRule")));
    } finally {
      setDeleting(false);
    }
  };

  const text = (key: keyof Omit<RuleForm, "enable">, label: string, description?: string, placeholder?: string) => (
    <FormField label={label} description={description}>
      <Input value={form?.[key] ?? ""} placeholder={placeholder} onChange={({ detail }) => setForm((current) => current && { ...current, [key]: detail.value })} />
    </FormField>
  );

  return (
    <SpaceBetween size="s">
      <SectionError header={t("nodeDetail.failedToLoadFirewallRules")} error={rules.error} onRetry={() => void rules.reload()} />
      <Table
        {...collectionProps}
        variant="container"
        items={visibleItems}
        columnDefinitions={columns}
        selectionType="single"
        trackBy={(item) => String(item.pos ?? item.type ?? "rule")}
        loading={rules.loading && !rules.loaded}
        loadingText={t("nodeDetail.firewallRules.loading")}
        resizableColumns
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: t("nodeDetail.nodeFirewallRules"),
          itemSelectionLabel: (_selection, item) => formatMessage(t("nodeDetail.firewallRules.ruleName"), { pos: item.pos ?? "" }),
          allItemsSelectionLabel: () => t("nodeDetail.nodeFirewallRules"),
        }}
        empty={<EmptyState title={t("nodeDetail.noFirewallRules")} description={t("nodeDetail.firewallRules.emptyDescription")} action={<Button onClick={() => openForm()}>{t("nodeDetail.firewallRules.add")}</Button>} />}
        header={
          <Header
            variant="h2"
            counter={rule ? `(1/${items.length})` : `(${items.length})`}
            description={t("nodeDetail.firewallRules.description")}
            info={<InfoLink helpId="nodeDetail.firewall" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("nodeDetail.firewallRules.refresh")} loading={rules.loading && rules.loaded} onClick={() => void rules.reload()} />
                <Button disabled={!rule} onClick={() => rule && openForm(rule)}>{t("common.edit")}</Button>
                <Button disabled={!rule || rule.pos === undefined} onClick={() => { if (rule?.pos !== undefined) { setDeleteError(null); setDeleteTarget(rule.pos); } }}>{t("common.delete")}</Button>
                <Button onClick={() => openForm()}>{t("nodeDetail.firewallRules.add")}</Button>
              </SpaceBetween>
            }
          >
            {t("nodeDetail.nodeFirewallRules")}
          </Header>
        }
      />
      {form && (
        <EditModal
          header={t(editPos === null ? "nodeDetail.firewallRules.addTitle" : "nodeDetail.firewallRules.editTitle")}
          primaryLabel={t(editPos === null ? "nodeDetail.firewallRules.add" : "nodeDetail.edit.save")}
          size="medium"
          saving={saving}
          error={saveError}
          onDismiss={() => setForm(null)}
          onSave={() => void save()}
        >
          <ColumnLayout columns={2}>
            <FormField label={t("nodeDetail.firewallRules.direction")} errorText={formErrors.type}>
              <Select
                selectedOption={form.type ? { value: form.type, label: DIRECTIONS.includes(form.type) ? t(`nodeDetail.firewallRules.directions.${form.type}`) : form.type } : null}
                placeholder={t("nodeDetail.firewallRules.directionPlaceholder")}
                options={DIRECTIONS.map((value) => ({ value, label: t(`nodeDetail.firewallRules.directions.${value}`) }))}
                onChange={({ detail }) => { setForm((current) => current && { ...current, type: detail.selectedOption.value ?? "" }); setFormErrors((current) => ({ ...current, type: undefined })); }}
              />
            </FormField>
            <FormField label={t("nodeDetail.firewallAction")} description={t("nodeDetail.firewallRules.actionDescription")} errorText={formErrors.action}>
              <Autosuggest
                value={form.action}
                options={["ACCEPT", "DROP", "REJECT"].map((value) => ({ value }))}
                enteredTextLabel={(value) => formatMessage(t("nodeDetail.timeSettings.useValue"), { value })}
                ariaLabel={t("nodeDetail.firewallAction")}
                placeholder={t("nodeDetail.firewallRules.actionPlaceholder")}
                onChange={({ detail }) => { setForm((current) => current && { ...current, action: detail.value }); setFormErrors((current) => ({ ...current, action: undefined })); }}
              />
            </FormField>
            {text("macro", t("nodeDetail.firewallMacro"), t("nodeDetail.firewallRules.macroDescription"))}
            {text("proto", t("nodeDetail.firewallProtocol"), undefined, t("nodeDetail.firewallRules.protocolPlaceholder"))}
            {text("source", t("nodeDetail.firewallSource"), undefined, t("nodeDetail.firewallRules.addressPlaceholder"))}
            {text("dest", t("nodeDetail.firewallDest"), undefined, t("nodeDetail.firewallRules.addressPlaceholder"))}
            {text("sport", t("nodeDetail.firewallSport"), undefined, t("nodeDetail.firewallRules.portPlaceholder"))}
            {text("dport", t("nodeDetail.firewallRules.destinationPort"), undefined, t("nodeDetail.firewallRules.portPlaceholder"))}
          </ColumnLayout>
          {text("comment", t("nodeDetail.firewallComment"))}
          <Checkbox checked={form.enable === 1} onChange={({ detail }) => setForm((current) => current && { ...current, enable: detail.checked ? 1 : 0 })}>
            {t("nodeDetail.firewallRules.enableRule")}
          </Checkbox>
        </EditModal>
      )}
      {deleteTarget !== null && (
        <DeleteModal
          visible
          header={t("nodeDetail.deleteFirewallRule")}
          resourceNames={[formatMessage(t("nodeDetail.firewallRules.ruleName"), { pos: deleteTarget })]}
          loading={deleting}
          onDismiss={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDelete()}
        >
          {deleteError ? <Alert type="error">{deleteError}</Alert> : null}
        </DeleteModal>
      )}
    </SpaceBetween>
  );
}

function OptionsSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const options = useNodeResource<PveNodeFirewallOptions>(nodePath(node, "firewall/options"), t("nodeDetail.failedToLoadFirewallOptions"), refreshToken);
  const data = options.data && !Array.isArray(options.data) ? options.data : undefined;
  const [form, setForm] = useState<Record<"enable" | "log_level_in" | "log_level_out" | "ndp" | "smurf_log_level" | "tcp_flags_log_level", string> | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const open = () => {
    setForm({
      enable: String(data?.enable ?? 1),
      log_level_in: data?.log_level_in ?? "nolog",
      log_level_out: data?.log_level_out ?? "nolog",
      ndp: String(data?.ndp ?? 1),
      smurf_log_level: String(data?.smurf_log_level ?? "nolog"),
      tcp_flags_log_level: data?.tcp_flags_log_level ?? "nolog",
    });
    setSaveError(null);
  };

  const save = async () => {
    if (!form) return;
    try {
      setSaving(true);
      setSaveError(null);
      const body = new URLSearchParams({
        enable: form.enable.trim(),
        log_level_in: form.log_level_in.trim(),
        log_level_out: form.log_level_out.trim(),
        ndp: form.ndp.trim(),
        smurf_log_level: form.smurf_log_level.trim(),
        tcp_flags_log_level: form.tcp_flags_log_level.trim(),
      });
      await requestResource(nodePath(node, "firewall/options"), { method: "PUT", headers: FORM_HEADERS, body: body.toString() });
      addSuccess(t("nodeDetail.firewallOptionsUpdated"));
      setForm(null);
      await options.reload();
    } catch (failure) {
      setSaveError(errorMessage(failure, t("nodeDetail.failedToUpdateFirewallOptions")));
    } finally {
      setSaving(false);
    }
  };

  const logLevel = (key: "log_level_in" | "log_level_out" | "smurf_log_level" | "tcp_flags_log_level", label: string) => (
    <FormField label={label}>
      <Select
        selectedOption={form ? { value: form[key], label: form[key] } : null}
        options={LOG_LEVELS.map((value) => ({ value, label: value }))}
        onChange={({ detail }) => setForm((current) => current && { ...current, [key]: detail.selectedOption.value ?? "nolog" })}
      />
    </FormField>
  );

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={t("nodeDetail.firewallOptionsSection.description")}
          actions={<Button ariaLabel={t("nodeDetail.editFirewallOptions")} disabled={options.loading && !options.loaded} onClick={open}>{t("common.edit")}</Button>}
        >
          {t("nodeDetail.nodeFirewallOptions")}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <SectionError header={t("nodeDetail.failedToLoadFirewallOptions")} error={options.error} onRetry={() => void options.reload()} />
        {options.loading && !options.loaded ? (
          <StatusIndicator type="loading">{t("common.loading")}</StatusIndicator>
        ) : (
          <KeyValuePairs
            columns={3}
            items={[
              { label: t("nodeDetail.firewallOptionsSection.firewall"), value: <RuleEnabled enable={data?.enable ? 1 : 0} /> },
              { label: t("nodeDetail.firewallNdp"), value: t(data?.ndp ? "common.yes" : "common.no") },
              { label: t("nodeDetail.firewallLogLevelIn"), value: valueOrDash(data?.log_level_in) },
              { label: t("nodeDetail.firewallLogLevelOut"), value: valueOrDash(data?.log_level_out) },
              { label: t("nodeDetail.firewallLogSmurfs"), value: valueOrDash(data?.smurf_log_level ?? "nolog") },
              { label: t("nodeDetail.firewallTcpFlagsLogLevel"), value: valueOrDash(data?.tcp_flags_log_level) },
            ]}
          />
        )}
      </SpaceBetween>
      {form && (
        <EditModal header={t("nodeDetail.editFirewallOptions")} saving={saving} error={saveError} onDismiss={() => setForm(null)} onSave={() => void save()}>
          <Toggle checked={form.enable === "1"} onChange={({ detail }) => setForm((current) => current && { ...current, enable: detail.checked ? "1" : "0" })}>
            {t("nodeDetail.firewallEnable")}
          </Toggle>
          <Toggle checked={form.ndp === "1"} onChange={({ detail }) => setForm((current) => current && { ...current, ndp: detail.checked ? "1" : "0" })}>
            {t("nodeDetail.firewallOptionsSection.ndpToggle")}
          </Toggle>
          <ColumnLayout columns={2}>
            {logLevel("log_level_in", t("nodeDetail.firewallLogLevelIn"))}
            {logLevel("log_level_out", t("nodeDetail.firewallLogLevelOut"))}
            {logLevel("smurf_log_level", t("nodeDetail.firewallLogSmurfs"))}
            {logLevel("tcp_flags_log_level", t("nodeDetail.firewallTcpFlagsLogLevel"))}
          </ColumnLayout>
        </EditModal>
      )}
    </Container>
  );
}

function LogSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const log = useNodeResource<PveNodeFirewallLogEntry[]>(nodePath(node, "firewall/log?limit=50"), t("nodeDetail.failedToLoadFirewallLog"), refreshToken);
  const entries = useMemo(() => (Array.isArray(log.data) ? log.data : []), [log.data]);
  const columns: TableProps.ColumnDefinition<PveNodeFirewallLogEntry>[] = [
    { id: "n", header: t("nodeDetail.lineNumber"), cell: ({ n }) => valueOrDash(n === undefined ? undefined : String(n)), isRowHeader: true, width: 90 },
    { id: "t", header: t("nodeDetail.firewallLogEntry"), cell: ({ t: message }) => valueOrDash(message) },
  ];
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(entries, {
    filtering: {
      filteringFunction: ({ n, t: message }, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        return !query || [String(n ?? ""), message ?? ""].some((value) => value.toLowerCase().includes(query));
      },
      empty: <EmptyState title={t("nodeDetail.noFirewallLog")} />,
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    pagination: { pageSize: 20 },
  });
  return (
    <SpaceBetween size="s">
      <SectionError header={t("nodeDetail.failedToLoadFirewallLog")} error={log.error} onRetry={() => void log.reload()} />
      <Table
        {...collectionProps}
        variant="container"
        items={items}
        columnDefinitions={columns}
        trackBy={({ n, t: message }) => `${n ?? 0}-${message ?? "log"}`}
        loading={log.loading && !log.loaded}
        loadingText={t("nodeDetail.firewallLogSection.loading")}
        contentDensity="compact"
        wrapLines
        resizableColumns
        enableKeyboardNavigation
        header={
          <Header
            variant="h2"
            counter={`(${entries.length})`}
            description={t("nodeDetail.firewallLogSection.description")}
            actions={<Button iconName="refresh" ariaLabel={t("nodeDetail.firewallLogSection.refresh")} loading={log.loading && log.loaded} onClick={() => void log.reload()} />}
          >
            {t("nodeDetail.nodeFirewallLog")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("nodeDetail.firewallLogSection.findPlaceholder")}
            filteringAriaLabel={t("nodeDetail.firewallLogSection.findPlaceholder")}
            countText={formatMessage(t("nodes.list.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
    </SpaceBetween>
  );
}

/** Firewall tab: node firewall rules, options, and log. */
export default function FirewallTab({ node, refreshToken }: { node: string; refreshToken: number }) {
  return (
    <SpaceBetween size="l">
      <RulesSection node={node} refreshToken={refreshToken} />
      <OptionsSection node={node} refreshToken={refreshToken} />
      <LogSection node={node} refreshToken={refreshToken} />
    </SpaceBetween>
  );
}
