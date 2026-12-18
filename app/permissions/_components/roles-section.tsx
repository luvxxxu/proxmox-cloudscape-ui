"use client";

import { useMemo, useRef, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Multiselect from "@cloudscape-design/components/multiselect";
import Pagination from "@cloudscape-design/components/pagination";
import Popover from "@cloudscape-design/components/popover";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EMPTY_VALUE, EmptyState, NoMatchState, formatMessage } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { AccessApiError, accessRequest, formRequest } from "../access-api";
import { isValidAccessId } from "../access-data";
import { headerCounter, matchesFilter, type RoleRow } from "./access-model";
import { AccessTablePreferences, LoadErrorAlert, defaultPreferences, preferenceTableProps, useSelectionLabels, useTablePreferences } from "./collection";
import FormModal, { OptionalLabel } from "./form-modal";
import { useAccessData, type AccessResource } from "./use-access-data";

const RESOURCES: AccessResource[] = ["roles"];
const DEFAULT_PREFERENCES = defaultPreferences(["roleid", "type", "privs"]);
/** Privileges shown inline before the rest move into a "+N more" popover. */
const VISIBLE_PRIVILEGES = 3;

type RoleDialog = { kind: "create" } | { kind: "edit"; role: RoleRow } | { kind: "delete"; role: RoleRow };

/** Compact privilege list: the first few as badges, the rest in a popover. */
function PrivilegeList({ role }: { role: RoleRow }) {
  const { t } = useTranslation();
  if (!role.privs.length) return <>{EMPTY_VALUE}</>;
  const rest = role.privs.length - VISIBLE_PRIVILEGES;
  return (
    <SpaceBetween direction="horizontal" size="xxs" alignItems="center">
      {role.privs.slice(0, VISIBLE_PRIVILEGES).map((privilege) => <Badge key={privilege}>{privilege}</Badge>)}
      {rest > 0 && (
        <Popover
          triggerType="text"
          size="large"
          position="top"
          header={formatMessage(t("permissions.roles.privilegesOf"), { name: role.roleid, count: role.privs.length })}
          content={
            <SpaceBetween direction="horizontal" size="xxs">
              {role.privs.map((privilege) => <Badge key={privilege}>{privilege}</Badge>)}
            </SpaceBetween>
          }
        >
          {formatMessage(t("permissions.roles.moreCount"), { count: rest })}
        </Popover>
      )}
    </SpaceBetween>
  );
}

function RoleFormModal({ role, privilegeOptions, onDismiss, onSaved }: {
  role?: RoleRow;
  privilegeOptions: string[];
  onDismiss: () => void;
  onSaved: (roleid: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const mode = role ? "edit" : "create";
  const [roleid, setRoleid] = useState(role?.roleid ?? "");
  const [privs, setPrivs] = useState<string[]>(role?.privs ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const options = useMemo(() => [...new Set([...privilegeOptions, ...privs])].sort().map((value) => ({ label: value, value })), [privilegeOptions, privs]);

  const submit = async () => {
    if (busy.current) return;
    const id = roleid.trim();
    if (!isValidAccessId(id)) {
      setErrors({ roleid: t("permissions.roles.roleIdError") });
      return;
    }
    setErrors({});
    setSubmitError("");
    busy.current = true;
    setSubmitting(true);
    try {
      const params = new URLSearchParams();
      if (mode === "create") params.set("roleid", id);
      params.set("privs", privs.join(","));
      const path = mode === "create" ? "/api/proxmox/access/roles" : `/api/proxmox/access/roles/${encodeURIComponent(id)}`;
      await accessRequest<null>(path, formRequest(mode === "create" ? "POST" : "PUT", params));
      await onSaved(id);
    } catch (cause) {
      if (cause instanceof AccessApiError) setErrors(cause.fields);
      setSubmitError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      header={t(mode === "create" ? "permissions.roles.createHeader" : "permissions.roles.editHeader")}
      submitLabel={t(mode === "create" ? "permissions.roles.create" : "permissions.common.saveChanges")}
      submitting={submitting}
      errorText={submitError || undefined}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField label={t("permissions.roles.roleId")} constraintText={mode === "create" ? t("permissions.roles.roleIdConstraint") : undefined} errorText={errors.roleid}>
          <Input value={roleid} disabled={mode === "edit"} autoComplete="off" placeholder={t("permissions.roles.roleIdPlaceholder")} onChange={({ detail }) => setRoleid(detail.value)} />
        </FormField>
        <FormField label={<OptionalLabel>{t("permissions.roles.privileges")}</OptionalLabel>} description={t("permissions.roles.privilegesDescription")} errorText={errors.privs}>
          <Multiselect
            filteringType="auto"
            selectedOptions={privs.map((value) => ({ label: value, value }))}
            options={options}
            placeholder={t("permissions.roles.privilegesPlaceholder")}
            tokenLimit={8}
            i18nStrings={{ tokenLimitShowMore: t("permissions.roles.showMore"), tokenLimitShowFewer: t("permissions.roles.showFewer") }}
            onChange={({ detail }) => setPrivs(detail.selectedOptions.map((option) => option.value ?? "").filter(Boolean))}
          />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

/** Roles table view. Built-in roles are read-only. */
export default function RolesSection() {
  const { t } = useTranslation();
  usePageHelp("permissions.roles");
  const { addSuccess, addError } = useNotifications();
  const access = useAccessData(RESOURCES);
  const [preferences, setPreferences] = useTablePreferences("pve-access-roles-table", DEFAULT_PREFERENCES);
  const [dialog, setDialog] = useState<RoleDialog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const ariaLabels = useSelectionLabels<RoleRow>((role) => role.roleid);
  const privilegeOptions = useMemo(() => [...new Set(access.roles.flatMap((role) => role.privs))], [access.roles]);
  const typeLabel = (role: RoleRow) => t(role.special ? "permissions.roles.builtIn" : "permissions.roles.custom");

  const columns = useMemo<TableProps.ColumnDefinition<RoleRow>[]>(() => [
    { id: "roleid", header: t("permissions.roles.roleId"), cell: (role) => role.roleid, sortingField: "roleid", isRowHeader: true, width: 220, minWidth: 160 },
    { id: "type", header: t("permissions.roles.type"), cell: (role) => t(role.special ? "permissions.roles.builtIn" : "permissions.roles.custom"), sortingComparator: (a, b) => Number(a.special) - Number(b.special), width: 140 },
    { id: "privs", header: t("permissions.roles.privileges"), cell: (role) => <PrivilegeList role={role} />, sortingComparator: (a, b) => a.privs.length - b.privs.length, minWidth: 360 },
  ], [t]);

  const emptyState = access.error
    ? <StatusIndicator type="error">{t("permissions.roles.loadFailed")}</StatusIndicator>
    : <EmptyState title={t("permissions.roles.empty")} description={t("permissions.roles.emptyDescription")} action={<Button onClick={() => setDialog({ kind: "create" })}>{t("permissions.roles.create")}</Button>} />;
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(access.roles, {
    filtering: {
      filteringFunction: (role, text) => matchesFilter([role.roleid, role.privs.join(", "), typeLabel(role)], text),
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: "roleid" },
  });
  const tableEmpty = filterProps.filteringText && access.roles.length
    ? <NoMatchState onClearFilter={() => actions.setFiltering("")} />
    : emptyState;

  const selectedId = collectionProps.selectedItems?.[0]?.roleid;
  const selected = access.roles.find((role) => role.roleid === selectedId) ?? null;
  const builtInReason = selected?.special ? t("permissions.roles.builtInReason") : undefined;

  const deleteRole = async (role: RoleRow) => {
    if (role.special || deleting) return;
    setDeleting(true);
    try {
      await accessRequest<null>(`/api/proxmox/access/roles/${encodeURIComponent(role.roleid)}`, { method: "DELETE" });
      setDialog(null);
      actions.setSelectedItems([]);
      addSuccess(formatMessage(t("permissions.roles.deleted"), { name: role.roleid }));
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
        {...preferenceTableProps<RoleRow>(preferences)}
        variant="full-page"
        stickyHeader
        resizableColumns
        enableKeyboardNavigation
        selectionType="single"
        ariaLabels={ariaLabels}
        items={items}
        columnDefinitions={columns}
        loading={access.loading}
        loadingText={t("permissions.roles.loading")}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={access.loading && !access.roles.length ? undefined : headerCounter(selected ? 1 : 0, access.roles.length)}
            description={t("permissions.roles.description")}
            info={<InfoLink helpId="permissions.roles" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("permissions.roles.refresh")} loading={access.loading} onClick={() => void access.reload()} />
                <ButtonDropdown
                  disabled={!selected}
                  onItemClick={({ detail }) => {
                    if (!selected || selected.special) return;
                    setDialog(detail.id === "edit" ? { kind: "edit", role: selected } : { kind: "delete", role: selected });
                  }}
                  items={[
                    { id: "edit", text: t("common.edit"), disabled: Boolean(selected?.special), disabledReason: builtInReason },
                    { id: "delete", text: t("common.delete"), disabled: Boolean(selected?.special), disabledReason: builtInReason },
                  ]}
                >
                  {t("common.actions")}
                </ButtonDropdown>
                <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("permissions.roles.create")}</Button>
              </SpaceBetween>
            }
          >
            {t("permissions.roles.title")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("permissions.roles.find")}
            filteringAriaLabel={t("permissions.roles.find")}
            countText={formatMessage(t("permissions.common.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <AccessTablePreferences
            preferences={preferences}
            onConfirm={setPreferences}
            pageSizeLabel={t("permissions.roles.pageSizeOption")}
            columns={[
              { id: "roleid", label: t("permissions.roles.roleId"), alwaysVisible: true },
              { id: "type", label: t("permissions.roles.type") },
              { id: "privs", label: t("permissions.roles.privileges") },
            ]}
          />
        }
      />
      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <RoleFormModal
          role={dialog.kind === "edit" ? dialog.role : undefined}
          privilegeOptions={privilegeOptions}
          onDismiss={() => setDialog(null)}
          onSaved={async (roleid) => {
            const message = t(dialog.kind === "create" ? "permissions.roles.created" : "permissions.roles.updated");
            setDialog(null);
            addSuccess(formatMessage(message, { name: roleid }));
            await access.reload();
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteModal
          visible
          header={t("permissions.roles.deleteHeader")}
          resourceNames={[dialog.role.roleid]}
          consequences={<Box variant="span">{t("permissions.roles.deleteConsequences")}</Box>}
          requireConfirmation
          loading={deleting}
          onDismiss={() => setDialog(null)}
          onConfirm={() => void deleteRole(dialog.role)}
        />
      )}
    </SpaceBetween>
  );
}
