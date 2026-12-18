"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import AppLink from "@/app/components/app-link";
import { EmptyState, NoMatchState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { accessRequest } from "../access-api";
import { ChangePasswordModal } from "../user-security";
import {
  ROOT_USER,
  accountState,
  formatDate,
  getRealm,
  headerCounter,
  matchesFilter,
  userDisplayName,
  userGroups,
  userHref,
  type PveUser,
} from "./access-model";
import { AccountStatus, TfaStatus } from "./access-status";
import { AccessTablePreferences, LoadErrorAlert, defaultPreferences, preferenceTableProps, useSelectionLabels, useTablePreferences } from "./collection";
import { useAccessData, type AccessResource } from "./use-access-data";
import UserFormModal from "./user-form-modal";

const RESOURCES: AccessResource[] = ["users", "groups", "realms", "tfa"];
const COLUMN_IDS = ["userid", "name", "email", "realm", "status", "expire", "groups", "tfa", "comment"];
const DEFAULT_PREFERENCES = defaultPreferences(COLUMN_IDS, ["email"]);
const STATE_ORDER = { enabled: 0, expired: 1, disabled: 2 };

type UserDialog = { kind: "create" } | { kind: "edit"; user: PveUser } | { kind: "password"; userid: string } | { kind: "delete"; user: PveUser };

/** Users table view: every Proxmox VE user account, with create, edit, password, and delete actions. */
export default function UsersSection() {
  const { t } = useTranslation();
  usePageHelp("permissions.users");
  const router = useRouter();
  const { addSuccess, addError } = useNotifications();
  const access = useAccessData(RESOURCES);
  const [preferences, setPreferences] = useTablePreferences("pve-access-users-table", DEFAULT_PREFERENCES);
  const [dialog, setDialog] = useState<UserDialog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const usersFailed = access.errors.some((entry) => entry.resource === "users");
  const ariaLabels = useSelectionLabels<PveUser>((user) => user.userid);

  const columns = useMemo<TableProps.ColumnDefinition<PveUser>[]>(() => [
    {
      id: "userid",
      header: t("permissions.users.userId"),
      cell: (user) => <AppLink href={userHref(user.userid)}>{user.userid}</AppLink>,
      sortingField: "userid",
      isRowHeader: true,
      width: 180,
      minWidth: 160,
    },
    { id: "name", header: t("permissions.users.name"), cell: (user) => valueOrDash(userDisplayName(user)), sortingComparator: (a, b) => userDisplayName(a).localeCompare(userDisplayName(b)), width: 180 },
    { id: "email", header: t("permissions.users.email"), cell: (user) => valueOrDash(user.email), sortingField: "email", width: 220 },
    { id: "realm", header: t("permissions.users.realm"), cell: (user) => valueOrDash(getRealm(user)), sortingComparator: (a, b) => getRealm(a).localeCompare(getRealm(b)), width: 110 },
    { id: "status", header: t("permissions.users.status"), cell: (user) => <AccountStatus user={user} />, sortingComparator: (a, b) => STATE_ORDER[accountState(a)] - STATE_ORDER[accountState(b)], width: 130 },
    {
      id: "expire",
      header: t("permissions.users.expires"),
      cell: (user) => user.expire ? formatDate(user.expire) : t("permissions.common.never"),
      sortingComparator: (a, b) => (a.expire || Number.MAX_SAFE_INTEGER) - (b.expire || Number.MAX_SAFE_INTEGER),
      width: 130,
    },
    { id: "groups", header: t("permissions.users.groups"), cell: (user) => valueOrDash(userGroups(user).join(", ")), width: 160 },
    { id: "tfa", header: t("permissions.users.tfa"), cell: (user) => <TfaStatus user={user} summary={access.tfa?.get(user.userid)} known={access.tfa !== null} />, width: 250 },
    { id: "comment", header: t("permissions.users.comment"), cell: (user) => valueOrDash(user.comment), width: 240, minWidth: 160 },
  ], [access.tfa, t]);

  const emptyState = usersFailed
    ? <StatusIndicator type="error">{t("permissions.users.loadFailed")}</StatusIndicator>
    : <EmptyState title={t("permissions.users.empty")} description={t("permissions.users.emptyDescription")} action={<Button onClick={() => setDialog({ kind: "create" })}>{t("permissions.users.create")}</Button>} />;
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(access.users, {
    filtering: {
      filteringFunction: (user, text) => matchesFilter([user.userid, userDisplayName(user), user.email, getRealm(user), userGroups(user).join(", "), user.comment], text),
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: "userid" },
  });
  const tableEmpty = filterProps.filteringText && access.users.length
    ? <NoMatchState onClearFilter={() => actions.setFiltering("")} />
    : emptyState;

  const selectedId = collectionProps.selectedItems?.[0]?.userid;
  const selected = access.users.find((user) => user.userid === selectedId) ?? null;

  const onAction = (id: string) => {
    if (!selected) return;
    if (id === "edit") setDialog({ kind: "edit", user: selected });
    if (id === "password") setDialog({ kind: "password", userid: selected.userid });
    if (id === "tokens") router.push(`${userHref(selected.userid)}?tab=tokens`);
    if (id === "tfa") router.push(`${userHref(selected.userid)}?tab=tfa`);
    if (id === "delete" && selected.userid !== ROOT_USER) setDialog({ kind: "delete", user: selected });
  };

  const deleteUser = async (user: PveUser) => {
    if (user.userid === ROOT_USER || deleting) return;
    setDeleting(true);
    try {
      await accessRequest<null>(`/api/proxmox/access/users/${encodeURIComponent(user.userid)}`, { method: "DELETE" });
      setDialog(null);
      actions.setSelectedItems([]);
      addSuccess(formatMessage(t("permissions.users.deleted"), { name: user.userid }));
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
        {...preferenceTableProps<PveUser>(preferences)}
        variant="full-page"
        stickyHeader
        resizableColumns
        enableKeyboardNavigation
        selectionType="single"
        ariaLabels={ariaLabels}
        items={items}
        columnDefinitions={columns}
        loading={access.loading}
        loadingText={t("permissions.users.loading")}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={access.loading && !access.users.length ? undefined : headerCounter(selected ? 1 : 0, access.users.length)}
            description={t("permissions.users.description")}
            info={<InfoLink helpId="permissions.users" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("permissions.users.refresh")} loading={access.loading} onClick={() => void access.reload()} />
                <ButtonDropdown
                  disabled={!selected}
                  onItemClick={({ detail }) => onAction(detail.id)}
                  items={[
                    { id: "edit", text: t("common.edit") },
                    { id: "password", text: t("permissions.users.changePassword") },
                    { id: "tokens", text: t("permissions.users.manageTokens") },
                    { id: "tfa", text: t("permissions.users.manageTfa") },
                    {
                      id: "delete",
                      text: t("common.delete"),
                      disabled: selected?.userid === ROOT_USER,
                      disabledReason: selected?.userid === ROOT_USER ? t("permissions.users.rootDeleteReason") : undefined,
                    },
                  ]}
                >
                  {t("common.actions")}
                </ButtonDropdown>
                <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("permissions.users.create")}</Button>
              </SpaceBetween>
            }
          >
            {t("permissions.users.title")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("permissions.users.find")}
            filteringAriaLabel={t("permissions.users.find")}
            countText={formatMessage(t("permissions.common.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <AccessTablePreferences
            preferences={preferences}
            onConfirm={setPreferences}
            pageSizeLabel={t("permissions.users.pageSizeOption")}
            columns={[
              { id: "userid", label: t("permissions.users.userId"), alwaysVisible: true },
              { id: "name", label: t("permissions.users.name") },
              { id: "email", label: t("permissions.users.email") },
              { id: "realm", label: t("permissions.users.realm") },
              { id: "status", label: t("permissions.users.status") },
              { id: "expire", label: t("permissions.users.expires") },
              { id: "groups", label: t("permissions.users.groups") },
              { id: "tfa", label: t("permissions.users.tfa") },
              { id: "comment", label: t("permissions.users.comment") },
            ]}
          />
        }
      />
      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <UserFormModal
          mode={dialog.kind}
          user={dialog.kind === "edit" ? dialog.user : undefined}
          groups={access.groups}
          realms={access.realms}
          onDismiss={() => setDialog(null)}
          onSaved={async (userid) => {
            const message = t(dialog.kind === "create" ? "permissions.users.created" : "permissions.users.updated");
            setDialog(null);
            addSuccess(formatMessage(message, { name: userid }));
            await access.reload();
          }}
        />
      )}
      {dialog?.kind === "password" && <ChangePasswordModal userid={dialog.userid} onDismiss={() => setDialog(null)} />}
      {dialog?.kind === "delete" && (
        <DeleteModal
          visible
          header={t("permissions.users.deleteHeader")}
          resourceNames={[dialog.user.userid]}
          consequences={t("permissions.users.deleteConsequences")}
          requireConfirmation
          loading={deleting}
          onDismiss={() => setDialog(null)}
          onConfirm={() => void deleteUser(dialog.user)}
        />
      )}
    </SpaceBetween>
  );
}
