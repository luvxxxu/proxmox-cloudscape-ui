"use client";

import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import AppLink from "@/app/components/app-link";
import DeleteModal from "@/app/components/delete-modal";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage, isFlagSet } from "@/app/cluster/_shared/api";
import { CollectionTable, type CollectionColumn } from "@/app/cluster/_shared/collection-table";
import { ruleTypeLabel, type FirewallRule } from "./firewall-model";
import { RuleModal } from "./rule-modal";

type Dialog = { kind: "create" } | { kind: "edit"; rule: FirewallRule } | { kind: "delete"; rule: FirewallRule };

export function RuleEnabled({ enable }: { enable?: number | boolean }) {
  const { t } = useTranslation();
  return isFlagSet(enable)
    ? <StatusIndicator type="success">{t("firewall.enabled")}</StatusIndicator>
    : <StatusIndicator type="stopped">{t("firewall.disabled")}</StatusIndicator>;
}

/**
 * Ordered firewall rules with selection-based actions: edit, enable or disable, move up or down, and delete.
 * Used for the datacenter rules (full page) and for the rules of one security group (container).
 */
export function RulesTable({ basePath, variant, title, description, info, preferencesKey, allowGroupType, onLoaded }: {
  /** Collection path: GET lists rules, POST adds one, and `${basePath}/${pos}` addresses one rule. */
  basePath: string;
  variant: "full-page" | "container";
  title: string;
  description?: ReactNode;
  info?: ReactNode;
  preferencesKey: string;
  allowGroupType: boolean;
  onLoaded?: (rules: FirewallRule[]) => void;
}) {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const [rules, setRules] = useState<FirewallRule[]>([]);
  const [selected, setSelected] = useState<FirewallRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);

  /** Reload the rules. `selectPos` keeps the selection on a rule that moved. */
  const load = useCallback(async (selectPos?: number) => {
    setLoading(true);
    try {
      const next = ((await apiGet<FirewallRule[]>(basePath)) ?? []).slice().sort((a, b) => a.pos - b.pos);
      setRules(next);
      setSelected((current) => selectPos !== undefined
        ? next.filter((rule) => rule.pos === selectPos)
        : current.flatMap((item) => next.filter((rule) => rule.pos === item.pos)));
      setError(null);
      onLoaded?.(next);
    } catch (loadError) {
      setError(errorMessage(loadError, t("firewall.failedToLoadRules")));
    } finally {
      setLoading(false);
    }
  }, [basePath, onLoaded, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  const rule = selected.length === 1 ? selected[0] : null;
  const lastPos = rules.length ? rules[rules.length - 1].pos : 0;

  const runAction = useCallback(async (target: FirewallRule, action: "enable" | "disable" | "up" | "down") => {
    setBusy(true);
    try {
      const params = new URLSearchParams();
      if (action === "enable" || action === "disable") params.set("enable", action === "enable" ? "1" : "0");
      // Proxmox inserts the rule before position `moveto`, counted before the move.
      if (action === "up") params.set("moveto", String(target.pos - 1));
      if (action === "down") params.set("moveto", String(target.pos + 2));
      await apiSend(`${basePath}/${target.pos}`, "PUT", params);
      if (action === "enable") addSuccess(formatMessage(t("firewall.rules.enabledSuccess"), { pos: target.pos }));
      if (action === "disable") addSuccess(formatMessage(t("firewall.rules.disabledSuccess"), { pos: target.pos }));
      await load(action === "up" ? target.pos - 1 : action === "down" ? target.pos + 1 : target.pos);
    } catch (actionError) {
      addError(errorMessage(actionError, t("firewall.updateRuleFailed")));
    } finally {
      setBusy(false);
    }
  }, [addError, addSuccess, basePath, load, t]);

  const deleteRule = useCallback(async (target: FirewallRule) => {
    setBusy(true);
    try {
      await apiSend(`${basePath}/${target.pos}`, "DELETE", new URLSearchParams());
      addSuccess(t("firewall.deleteRuleSuccess"));
      setSelected([]);
      await load();
    } catch (deleteError) {
      addError(errorMessage(deleteError, t("firewall.deleteRuleFailed")));
    } finally {
      setBusy(false);
      setDialog(null);
    }
  }, [addError, addSuccess, basePath, load, t]);

  const columns = useMemo<CollectionColumn<FirewallRule>[]>(() => [
    { id: "pos", header: t("firewall.position"), cell: (item) => String(item.pos), sortingField: "pos", isRowHeader: true, alwaysVisible: true, width: 130 },
    { id: "enable", header: t("firewall.rules.state"), cell: (item) => <RuleEnabled enable={item.enable} />, width: 140, sortingComparator: (a, b) => Number(isFlagSet(a.enable)) - Number(isFlagSet(b.enable)), filterText: (item) => (isFlagSet(item.enable) ? t("firewall.enabled") : t("firewall.disabled")) },
    { id: "type", header: t("firewall.rules.direction"), cell: (item) => ruleTypeLabel(item.type, t), sortingField: "type", filterText: (item) => ruleTypeLabel(item.type, t) },
    {
      id: "action",
      header: t("firewall.action"),
      cell: (item) => (item.type === "group" && item.action
        ? <AppLink href={`/firewall/security-groups/${encodeURIComponent(item.action)}`}>{item.action}</AppLink>
        : valueOrDash(item.action)),
      sortingField: "action",
    },
    { id: "macro", header: t("firewall.macro"), cell: (item) => valueOrDash(item.macro), sortingField: "macro" },
    { id: "proto", header: t("firewall.protocol"), cell: (item) => valueOrDash(item.proto), sortingField: "proto" },
    { id: "source", header: t("firewall.source"), cell: (item) => valueOrDash(item.source), sortingField: "source", width: 170 },
    { id: "dest", header: t("firewall.destination"), cell: (item) => valueOrDash(item.dest), sortingField: "dest", width: 170 },
    { id: "dport", header: t("firewall.destinationPort"), cell: (item) => valueOrDash(item.dport), sortingField: "dport" },
    { id: "sport", header: t("firewall.sourcePort"), cell: (item) => valueOrDash(item.sport), sortingField: "sport", defaultHidden: true },
    { id: "iface", header: t("firewall.rules.interface"), cell: (item) => valueOrDash(item.iface), sortingField: "iface", defaultHidden: true },
    { id: "log", header: t("firewall.rules.logLevel"), cell: (item) => valueOrDash(item.log), sortingField: "log", defaultHidden: true },
    { id: "comment", header: t("firewall.comment"), cell: (item) => valueOrDash(item.comment), sortingField: "comment" },
  ], [t]);

  const enabled = rule ? isFlagSet(rule.enable) : false;

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert type="error" header={t("firewall.failedToLoadRules")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}
      <CollectionTable<FirewallRule>
        items={rules}
        columns={columns}
        trackBy={(item) => String(item.pos)}
        itemLabel={(item) => formatMessage(t("firewall.rules.ruleName"), { pos: item.pos })}
        loading={loading && !rules.length}
        loadingText={t("firewall.loadingRules")}
        preferencesKey={preferencesKey}
        pageSizeLabel={t("firewall.rules.pageSizeLabel")}
        title={title}
        description={description}
        info={info}
        variant={variant}
        filteringPlaceholder={t("firewall.findRules")}
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={setSelected}
        empty={
          <EmptyState
            title={t("firewall.noRules")}
            description={t("firewall.rules.noRulesDescription")}
            action={<Button onClick={() => setDialog({ kind: "create" })}>{t("firewall.addRule")}</Button>}
          />
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("firewall.rules.refreshLabel")} loading={loading && rules.length > 0} onClick={() => void load()} />
            <ButtonDropdown
              disabled={!rule}
              loading={busy}
              items={[
                { id: "edit", text: t("common.edit") },
                { id: "enable", text: t("firewall.rules.enable"), disabled: enabled },
                { id: "disable", text: t("firewall.rules.disable"), disabled: !enabled },
                { id: "up", text: t("firewall.rules.moveUp"), disabled: !rule || rule.pos === 0, iconName: "arrow-up" },
                { id: "down", text: t("firewall.rules.moveDown"), disabled: !rule || rule.pos === lastPos, iconName: "arrow-down" },
                { id: "delete", text: t("common.delete") },
              ]}
              onItemClick={({ detail }) => {
                if (!rule) return;
                if (detail.id === "edit") setDialog({ kind: "edit", rule });
                if (detail.id === "delete") setDialog({ kind: "delete", rule });
                if (detail.id === "enable" || detail.id === "disable" || detail.id === "up" || detail.id === "down") void runAction(rule, detail.id);
              }}
            >
              {t("common.actions")}
            </ButtonDropdown>
            <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("firewall.addRule")}</Button>
          </SpaceBetween>
        }
      />

      {dialog?.kind === "create" || dialog?.kind === "edit" ? (
        <RuleModal
          key={dialog.kind === "edit" ? `edit-${dialog.rule.pos}` : "create"}
          basePath={basePath}
          rule={dialog.kind === "edit" ? dialog.rule : null}
          allowGroupType={allowGroupType}
          onDismiss={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            addSuccess(message);
            void load();
          }}
        />
      ) : null}

      <DeleteModal
        visible={dialog?.kind === "delete"}
        header={t("firewall.deleteRuleModalTitle")}
        resourceNames={dialog?.kind === "delete" ? [formatMessage(t("firewall.rules.ruleName"), { pos: dialog.rule.pos })] : []}
        consequences={dialog?.kind === "delete" ? t("firewall.rules.deleteConsequences") : undefined}
        loading={busy}
        onDismiss={() => setDialog(null)}
        onConfirm={() => { if (dialog?.kind === "delete") void deleteRule(dialog.rule); }}
      />
    </SpaceBetween>
  );
}
