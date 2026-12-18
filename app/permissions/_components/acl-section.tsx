"use client";

import { useMemo, useRef, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Pagination from "@cloudscape-design/components/pagination";
import RadioGroup from "@cloudscape-design/components/radio-group";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import AppLink from "@/app/components/app-link";
import { EmptyState, NoMatchState, formatMessage } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { AccessApiError, accessRequest, formRequest } from "../access-api";
import { aclKey, headerCounter, matchesFilter, tokenOwner, userHref, userTokenIds, type AclRow, type AclSubjectType, type GroupRow, type PveUser, type RoleRow } from "./access-model";
import { AccessTablePreferences, LoadErrorAlert, defaultPreferences, preferenceTableProps, useSelectionLabels, useTablePreferences } from "./collection";
import FormModal from "./form-modal";
import { useAccessData, type AccessResource } from "./use-access-data";

const RESOURCES: AccessResource[] = ["acl", "users", "groups", "roles"];
const DEFAULT_PREFERENCES = defaultPreferences(["path", "ugid", "type", "roleid", "propagate"]);
const SUBJECT_TYPES: AclSubjectType[] = ["user", "group", "token"];

interface AclFormState { path: string; subjectType: AclSubjectType; subjectId: string; roleid: string; propagate: boolean }

function subjectParam(type: AclSubjectType) {
  return type === "group" ? "groups" : type === "token" ? "tokens" : "users";
}

/** Grants a role to a user, group, or API token on a path (PUT /access/acl). */
function AddPermissionModal({ users, groups, roles, onDismiss, onSaved }: {
  users: PveUser[];
  groups: GroupRow[];
  roles: RoleRow[];
  onDismiss: () => void;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const tokenIds = useMemo(() => users.flatMap((user) => userTokenIds(user).map((tokenid) => `${user.userid}!${tokenid}`)), [users]);
  const [form, setForm] = useState<AclFormState>(() => ({
    path: "/",
    subjectType: users.length > 0 ? "user" : groups.length > 0 ? "group" : tokenIds.length > 0 ? "token" : "user",
    subjectId: "",
    roleid: "",
    propagate: true,
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const update = (patch: Partial<AclFormState>) => setForm((current) => ({ ...current, ...patch }));

  const subjectOptions = useMemo<SelectProps.Option[]>(() => {
    if (form.subjectType === "group") return groups.map((group) => ({ label: group.groupid, value: group.groupid, description: group.comment }));
    if (form.subjectType === "token") return tokenIds.map((id) => ({ label: id, value: id }));
    return users.map((user) => ({ label: user.userid, value: user.userid }));
  }, [form.subjectType, groups, tokenIds, users]);
  const roleOptions = useMemo<SelectProps.Option[]>(() => roles.map((role) => ({
    label: role.roleid,
    value: role.roleid,
    description: formatMessage(t("permissions.acl.privilegeCount"), { count: role.privs.length }),
  })), [roles, t]);

  const submit = async () => {
    if (busy.current) return;
    const path = form.path.trim();
    const nextErrors: Record<string, string> = {};
    if (!path.startsWith("/") || /\s|\/\/|(?:^|\/)\.\.?(?:\/|$)/.test(path)) nextErrors.path = t("permissions.acl.pathError");
    if (!form.subjectId.trim()) nextErrors.subject = t(`permissions.acl.subjectError.${form.subjectType}`);
    if (!form.roleid.trim()) nextErrors.role = t("permissions.acl.roleError");
    setErrors(nextErrors);
    setSubmitError("");
    if (Object.keys(nextErrors).length) return;
    busy.current = true;
    setSubmitting(true);
    try {
      const params = new URLSearchParams();
      params.set("path", path);
      params.set("roles", form.roleid.trim());
      params.set("propagate", form.propagate ? "1" : "0");
      params.set(subjectParam(form.subjectType), form.subjectId.trim());
      await accessRequest<null>("/api/proxmox/access/acl", formRequest("PUT", params));
      await onSaved();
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
      header={t("permissions.acl.addHeader")}
      submitLabel={t("permissions.acl.add")}
      submitting={submitting}
      errorText={submitError || undefined}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField label={t("permissions.acl.path")} description={t("permissions.acl.pathDescription")} info={<InfoLink helpId="permissions.acl.path" />} errorText={errors.path}>
          <Input value={form.path} autoComplete="off" placeholder="/" onChange={({ detail }) => update({ path: detail.value })} />
        </FormField>
        <FormField label={t("permissions.acl.grantTo")}>
          <RadioGroup
            direction="horizontal"
            value={form.subjectType}
            items={SUBJECT_TYPES.map((type) => ({ value: type, label: t(`permissions.acl.types.${type}`) }))}
            onChange={({ detail }) => update({ subjectType: detail.value as AclSubjectType, subjectId: "" })}
          />
        </FormField>
        <FormField label={t(`permissions.acl.types.${form.subjectType}`)} errorText={errors.subject ?? errors.users ?? errors.groups ?? errors.tokens}>
          <Select
            filteringType="auto"
            selectedOption={subjectOptions.find((option) => option.value === form.subjectId) ?? null}
            options={subjectOptions}
            placeholder={t(`permissions.acl.subjectPlaceholder.${form.subjectType}`)}
            empty={t(`permissions.acl.subjectEmpty.${form.subjectType}`)}
            onChange={({ detail }) => update({ subjectId: detail.selectedOption.value ?? "" })}
          />
        </FormField>
        <FormField label={t("permissions.acl.role")} errorText={errors.role ?? errors.roles}>
          <Select
            filteringType="auto"
            selectedOption={roleOptions.find((option) => option.value === form.roleid) ?? null}
            options={roleOptions}
            placeholder={t("permissions.acl.rolePlaceholder")}
            onChange={({ detail }) => update({ roleid: detail.selectedOption.value ?? "" })}
          />
        </FormField>
        <FormField label={t("permissions.acl.propagate")}>
          <Checkbox checked={form.propagate} description={t("permissions.acl.propagateDescription")} onChange={({ detail }) => update({ propagate: detail.checked })}>
            {t("permissions.acl.propagateLabel")}
          </Checkbox>
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

/** User, group, or API token of a permission. Users and tokens link to the (owning) user's details. */
function SubjectCell({ entry }: { entry: AclRow }) {
  if (entry.type === "group") return <>{entry.ugid}</>;
  return <AppLink href={userHref(entry.type === "token" ? tokenOwner(entry.ugid) : entry.ugid)}>{entry.ugid}</AppLink>;
}

/** Permissions (ACL entries) table view. */
export default function AclSection() {
  const { t } = useTranslation();
  usePageHelp("permissions.acl");
  const { addSuccess, addError } = useNotifications();
  const access = useAccessData(RESOURCES);
  const [preferences, setPreferences] = useTablePreferences("pve-access-acl-table", DEFAULT_PREFERENCES);
  const [dialog, setDialog] = useState<{ kind: "add" } | { kind: "delete"; entry: AclRow } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const aclFailed = access.errors.some((entry) => entry.resource === "acl");
  const entryName = (entry: AclRow) => formatMessage(t("permissions.acl.entryName"), { role: entry.roleid, subject: entry.ugid, path: entry.path });
  const ariaLabels = useSelectionLabels<AclRow>(entryName);

  const columns = useMemo<TableProps.ColumnDefinition<AclRow>[]>(() => [
    { id: "path", header: t("permissions.acl.path"), cell: (entry) => entry.path, sortingField: "path", isRowHeader: true, minWidth: 160 },
    { id: "ugid", header: t("permissions.acl.subject"), cell: (entry) => <SubjectCell entry={entry} />, sortingField: "ugid", minWidth: 200 },
    { id: "type", header: t("permissions.acl.type"), cell: (entry) => t(`permissions.acl.types.${entry.type}`), sortingField: "type" },
    { id: "roleid", header: t("permissions.acl.role"), cell: (entry) => entry.roleid, sortingField: "roleid" },
    { id: "propagate", header: t("permissions.acl.propagate"), cell: (entry) => t(entry.propagate ? "common.yes" : "common.no"), sortingComparator: (a, b) => Number(a.propagate) - Number(b.propagate) },
  ], [t]);

  const emptyState = aclFailed
    ? <StatusIndicator type="error">{t("permissions.acl.loadFailed")}</StatusIndicator>
    : <EmptyState title={t("permissions.acl.empty")} description={t("permissions.acl.emptyDescription")} action={<Button onClick={() => setDialog({ kind: "add" })}>{t("permissions.acl.add")}</Button>} />;
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(access.acls, {
    filtering: {
      filteringFunction: (entry, text) => matchesFilter([entry.path, entry.ugid, entry.roleid, t(`permissions.acl.types.${entry.type}`)], text),
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: aclKey },
  });
  const tableEmpty = filterProps.filteringText && access.acls.length
    ? <NoMatchState onClearFilter={() => actions.setFiltering("")} />
    : emptyState;

  const selectedKey = collectionProps.selectedItems?.[0] ? aclKey(collectionProps.selectedItems[0]) : null;
  const selected = access.acls.find((entry) => aclKey(entry) === selectedKey) ?? null;

  const deleteEntry = async (entry: AclRow) => {
    if (deleting) return;
    setDeleting(true);
    try {
      const params = new URLSearchParams();
      params.set("path", entry.path);
      params.set("roles", entry.roleid);
      params.set("delete", "1");
      params.set("propagate", entry.propagate ? "1" : "0");
      params.set(subjectParam(entry.type), entry.ugid);
      await accessRequest<null>("/api/proxmox/access/acl", formRequest("PUT", params));
      setDialog(null);
      actions.setSelectedItems([]);
      addSuccess(formatMessage(t("permissions.acl.deleted"), { name: entryName(entry) }));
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
        {...preferenceTableProps<AclRow>(preferences)}
        variant="full-page"
        stickyHeader
        resizableColumns
        enableKeyboardNavigation
        selectionType="single"
        ariaLabels={ariaLabels}
        items={items}
        columnDefinitions={columns}
        loading={access.loading}
        loadingText={t("permissions.acl.loading")}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={access.loading && !access.acls.length ? undefined : headerCounter(selected ? 1 : 0, access.acls.length)}
            description={t("permissions.acl.description")}
            info={<InfoLink helpId="permissions.acl" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("permissions.acl.refresh")} loading={access.loading} onClick={() => void access.reload()} />
                <Button disabled={!selected} onClick={() => selected && setDialog({ kind: "delete", entry: selected })}>{t("common.delete")}</Button>
                <Button variant="primary" onClick={() => setDialog({ kind: "add" })}>{t("permissions.acl.add")}</Button>
              </SpaceBetween>
            }
          >
            {t("permissions.acl.title")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("permissions.acl.find")}
            filteringAriaLabel={t("permissions.acl.find")}
            countText={formatMessage(t("permissions.common.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <AccessTablePreferences
            preferences={preferences}
            onConfirm={setPreferences}
            pageSizeLabel={t("permissions.acl.pageSizeOption")}
            columns={[
              { id: "path", label: t("permissions.acl.path"), alwaysVisible: true },
              { id: "ugid", label: t("permissions.acl.subject") },
              { id: "type", label: t("permissions.acl.type") },
              { id: "roleid", label: t("permissions.acl.role") },
              { id: "propagate", label: t("permissions.acl.propagate") },
            ]}
          />
        }
      />
      {dialog?.kind === "add" && (
        <AddPermissionModal
          users={access.users}
          groups={access.groups}
          roles={access.roles}
          onDismiss={() => setDialog(null)}
          onSaved={async () => {
            setDialog(null);
            addSuccess(t("permissions.acl.added"));
            await access.reload();
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteModal
          visible
          header={t("permissions.acl.deleteHeader")}
          resourceNames={[entryName(dialog.entry)]}
          consequences={t("permissions.acl.deleteConsequences")}
          loading={deleting}
          onDismiss={() => setDialog(null)}
          onConfirm={() => void deleteEntry(dialog.entry)}
        />
      )}
    </SpaceBetween>
  );
}
