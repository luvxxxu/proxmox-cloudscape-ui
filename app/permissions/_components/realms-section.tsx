"use client";

import { useMemo, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EmptyState, NoMatchState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { accessRequest } from "../access-api";
import { headerCounter, isBuiltInRealm, isFlagSet, matchesFilter, type PveRealm } from "./access-model";
import { AccessTablePreferences, LoadErrorAlert, defaultPreferences, preferenceTableProps, useSelectionLabels, useTablePreferences } from "./collection";
import RealmFormModal, { realmTfaLabel, realmTypeLabel } from "./realm-form-modal";
import { useAccessData, type AccessResource } from "./use-access-data";

const RESOURCES: AccessResource[] = ["realms"];
const DEFAULT_PREFERENCES = defaultPreferences(["realm", "type", "comment", "default", "tfa"]);

type RealmDialog = { kind: "create" } | { kind: "edit"; realm: PveRealm } | { kind: "delete"; realm: PveRealm };

/** Authentication realms table view. The built-in pam and pve realms can't be deleted. */
export default function RealmsSection() {
  const { t } = useTranslation();
  usePageHelp("permissions.realms");
  const { addSuccess, addError } = useNotifications();
  const access = useAccessData(RESOURCES);
  const [preferences, setPreferences] = useTablePreferences("pve-access-realms-table", DEFAULT_PREFERENCES);
  const [dialog, setDialog] = useState<RealmDialog | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const ariaLabels = useSelectionLabels<PveRealm>((realm) => realm.realm);

  const columns = useMemo<TableProps.ColumnDefinition<PveRealm>[]>(() => [
    { id: "realm", header: t("permissions.realms.realm"), cell: (realm) => realm.realm, sortingField: "realm", isRowHeader: true, minWidth: 140 },
    { id: "type", header: t("permissions.realms.type"), cell: (realm) => realmTypeLabel(t, realm.type), sortingComparator: (a, b) => realmTypeLabel(t, a.type).localeCompare(realmTypeLabel(t, b.type)) },
    { id: "comment", header: t("permissions.realms.comment"), cell: (realm) => valueOrDash(realm.comment), sortingField: "comment", width: 280, minWidth: 160 },
    { id: "default", header: t("permissions.realms.default"), cell: (realm) => t(isFlagSet(realm.default) ? "common.yes" : "common.no"), sortingComparator: (a, b) => Number(isFlagSet(a.default)) - Number(isFlagSet(b.default)) },
    { id: "tfa", header: t("permissions.realms.tfa"), cell: (realm) => realmTfaLabel(t, realm.tfa), sortingComparator: (a, b) => realmTfaLabel(t, a.tfa).localeCompare(realmTfaLabel(t, b.tfa)), width: 250 },
  ], [t]);

  const emptyState = access.error
    ? <StatusIndicator type="error">{t("permissions.realms.loadFailed")}</StatusIndicator>
    : <EmptyState title={t("permissions.realms.empty")} description={t("permissions.realms.emptyDescription")} action={<Button onClick={() => setDialog({ kind: "create" })}>{t("permissions.realms.add")}</Button>} />;
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(access.realms, {
    filtering: {
      filteringFunction: (realm, text) => matchesFilter([realm.realm, realmTypeLabel(t, realm.type), realm.comment, realmTfaLabel(t, realm.tfa)], text),
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: "realm" },
  });
  const tableEmpty = filterProps.filteringText && access.realms.length
    ? <NoMatchState onClearFilter={() => actions.setFiltering("")} />
    : emptyState;

  const selectedId = collectionProps.selectedItems?.[0]?.realm;
  const selected = access.realms.find((realm) => realm.realm === selectedId) ?? null;
  const builtIn = selected ? isBuiltInRealm(selected) : false;

  /** Edit needs the complete configuration, which the realm list doesn't include. */
  const openEdit = async (realm: PveRealm) => {
    if (loadingEdit) return;
    setLoadingEdit(true);
    try {
      const details = await accessRequest<PveRealm>(`/api/proxmox/access/domains/${encodeURIComponent(realm.realm)}`);
      setDialog({ kind: "edit", realm: { ...realm, ...details } });
    } catch (cause) {
      addError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoadingEdit(false);
    }
  };

  const deleteRealm = async (realm: PveRealm) => {
    if (deleting) return;
    if (isBuiltInRealm(realm)) {
      addError(t("permissions.realms.builtInReason"));
      return;
    }
    setDeleting(true);
    try {
      await accessRequest<null>(`/api/proxmox/access/domains/${encodeURIComponent(realm.realm)}`, { method: "DELETE" });
      setDialog(null);
      actions.setSelectedItems([]);
      addSuccess(formatMessage(t("permissions.realms.deleted"), { name: realm.realm }));
      await access.reload();
    } catch (cause) {
      addError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SpaceBetween size="m">
      <LoadErrorAlert error={access.error} onRetry={() => void access.reload()} />
      <Table
        {...collectionProps}
        empty={tableEmpty}
        {...preferenceTableProps<PveRealm>(preferences)}
        variant="full-page"
        stickyHeader
        resizableColumns
        enableKeyboardNavigation
        selectionType="single"
        ariaLabels={ariaLabels}
        items={items}
        columnDefinitions={columns}
        loading={access.loading}
        loadingText={t("permissions.realms.loading")}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={access.loading && !access.realms.length ? undefined : headerCounter(selected ? 1 : 0, access.realms.length)}
            description={t("permissions.realms.description")}
            info={<InfoLink helpId="permissions.realms" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("permissions.realms.refresh")} loading={access.loading} onClick={() => void access.reload()} />
                <ButtonDropdown
                  disabled={!selected}
                  loading={loadingEdit}
                  onItemClick={({ detail }) => {
                    if (!selected) return;
                    if (detail.id === "edit") void openEdit(selected);
                    if (detail.id === "delete" && !isBuiltInRealm(selected)) setDialog({ kind: "delete", realm: selected });
                  }}
                  items={[
                    { id: "edit", text: t("common.edit") },
                    { id: "delete", text: t("common.delete"), disabled: builtIn, disabledReason: builtIn ? t("permissions.realms.builtInReason") : undefined },
                  ]}
                >
                  {t("common.actions")}
                </ButtonDropdown>
                <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("permissions.realms.add")}</Button>
              </SpaceBetween>
            }
          >
            {t("permissions.realms.title")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("permissions.realms.find")}
            filteringAriaLabel={t("permissions.realms.find")}
            countText={formatMessage(t("permissions.common.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <AccessTablePreferences
            preferences={preferences}
            onConfirm={setPreferences}
            pageSizeLabel={t("permissions.realms.pageSizeOption")}
            columns={[
              { id: "realm", label: t("permissions.realms.realm"), alwaysVisible: true },
              { id: "type", label: t("permissions.realms.type") },
              { id: "comment", label: t("permissions.realms.comment") },
              { id: "default", label: t("permissions.realms.default") },
              { id: "tfa", label: t("permissions.realms.tfa") },
            ]}
          />
        }
      />
      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <RealmFormModal
          realm={dialog.kind === "edit" ? dialog.realm : undefined}
          onDismiss={() => setDialog(null)}
          onSaved={async (realmId) => {
            const message = t(dialog.kind === "create" ? "permissions.realms.created" : "permissions.realms.updated");
            setDialog(null);
            addSuccess(formatMessage(message, { name: realmId }));
            await access.reload();
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteModal
          visible
          header={t("permissions.realms.deleteHeader")}
          resourceNames={[dialog.realm.realm]}
          consequences={t("permissions.realms.deleteConsequences")}
          requireConfirmation
          loading={deleting}
          onDismiss={() => setDialog(null)}
          onConfirm={() => void deleteRealm(dialog.realm)}
        />
      )}
    </SpaceBetween>
  );
}
