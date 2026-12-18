"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import TextFilter from "@cloudscape-design/components/text-filter";
import AppLink from "@/app/components/app-link";
import { EMPTY_VALUE, EmptyState, NoMatchState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { AccessApiError, accessRequest, formRequest } from "../access-api";
import { isValidAccessId } from "../access-data";
import { headerCounter, matchesFilter, userHref, type GroupRow } from "./access-model";
import { AccessTablePreferences, LoadErrorAlert, defaultPreferences, preferenceTableProps, useSelectionLabels, useTablePreferences } from "./collection";
import FormModal, { OptionalLabel } from "./form-modal";
import { useAccessData, type AccessResource } from "./use-access-data";

const RESOURCES: AccessResource[] = ["groups"];
const DEFAULT_PREFERENCES = defaultPreferences(["groupid", "comment", "members", "memberCount"]);

type GroupDialog = { kind: "create" } | { kind: "edit"; group: GroupRow } | { kind: "delete"; group: GroupRow };

function GroupFormModal({ group, onDismiss, onSaved }: { group?: GroupRow; onDismiss: () => void; onSaved: (groupid: string) => Promise<void> }) {
  const { t } = useTranslation();
  const mode = group ? "edit" : "create";
  const [groupid, setGroupid] = useState(group?.groupid ?? "");
  const [comment, setComment] = useState(group?.comment ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);

  const submit = async () => {
    if (busy.current) return;
    const id = groupid.trim();
    if (!isValidAccessId(id)) {
      setErrors({ groupid: t("permissions.groups.groupIdError") });
      return;
    }
    setErrors({});
    setSubmitError("");
    busy.current = true;
    setSubmitting(true);
    try {
      const params = new URLSearchParams();
      if (mode === "create") params.set("groupid", id);
      params.set("comment", comment.trim());
      const path = mode === "create" ? "/api/proxmox/access/groups" : `/api/proxmox/access/groups/${encodeURIComponent(id)}`;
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
      header={t(mode === "create" ? "permissions.groups.createHeader" : "permissions.groups.editHeader")}
      submitLabel={t(mode === "create" ? "permissions.groups.create" : "permissions.common.saveChanges")}
      submitting={submitting}
      errorText={submitError || undefined}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField label={t("permissions.groups.groupId")} constraintText={mode === "create" ? t("permissions.groups.groupIdConstraint") : undefined} errorText={errors.groupid}>
          <Input value={groupid} disabled={mode === "edit"} autoComplete="off" placeholder={t("permissions.groups.groupIdPlaceholder")} onChange={({ detail }) => setGroupid(detail.value)} />
        </FormField>
        <FormField label={<OptionalLabel>{t("permissions.groups.comment")}</OptionalLabel>} errorText={errors.comment}>
          <Textarea rows={2} value={comment} onChange={({ detail }) => setComment(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

/** Members as links to the user details pages. */
function MemberLinks({ users }: { users: string[] }) {
  if (!users.length) return <>{EMPTY_VALUE}</>;
  return (
    <>
      {users.map((userid, index) => (
        <Fragment key={userid}>
          {index > 0 && ", "}
          <AppLink href={userHref(userid)}>{userid}</AppLink>
        </Fragment>
      ))}
    </>
  );
}

/** Groups table view. */
export default function GroupsSection() {
  const { t } = useTranslation();
  usePageHelp("permissions.groups");
  const { addSuccess, addError } = useNotifications();
  const access = useAccessData(RESOURCES);
  const [preferences, setPreferences] = useTablePreferences("pve-access-groups-table", DEFAULT_PREFERENCES);
  const [dialog, setDialog] = useState<GroupDialog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const ariaLabels = useSelectionLabels<GroupRow>((group) => group.groupid);

  const columns = useMemo<TableProps.ColumnDefinition<GroupRow>[]>(() => [
    { id: "groupid", header: t("permissions.groups.groupId"), cell: (group) => group.groupid, sortingField: "groupid", isRowHeader: true, minWidth: 160 },
    { id: "comment", header: t("permissions.groups.comment"), cell: (group) => valueOrDash(group.comment), sortingField: "comment", minWidth: 200 },
    { id: "members", header: t("permissions.groups.members"), cell: (group) => <MemberLinks users={group.users} />, minWidth: 240 },
    { id: "memberCount", header: t("permissions.groups.memberCount"), cell: (group) => group.users.length, sortingComparator: (a, b) => a.users.length - b.users.length },
  ], [t]);

  const emptyState = access.error
    ? <StatusIndicator type="error">{t("permissions.groups.loadFailed")}</StatusIndicator>
    : <EmptyState title={t("permissions.groups.empty")} description={t("permissions.groups.emptyDescription")} action={<Button onClick={() => setDialog({ kind: "create" })}>{t("permissions.groups.create")}</Button>} />;
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(access.groups, {
    filtering: {
      filteringFunction: (group, text) => matchesFilter([group.groupid, group.comment, group.users.join(", ")], text),
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: "groupid" },
  });
  const tableEmpty = filterProps.filteringText && access.groups.length
    ? <NoMatchState onClearFilter={() => actions.setFiltering("")} />
    : emptyState;

  const selectedId = collectionProps.selectedItems?.[0]?.groupid;
  const selected = access.groups.find((group) => group.groupid === selectedId) ?? null;

  const deleteGroup = async (group: GroupRow) => {
    if (deleting) return;
    setDeleting(true);
    try {
      await accessRequest<null>(`/api/proxmox/access/groups/${encodeURIComponent(group.groupid)}`, { method: "DELETE" });
      setDialog(null);
      actions.setSelectedItems([]);
      addSuccess(formatMessage(t("permissions.groups.deleted"), { name: group.groupid }));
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
        {...preferenceTableProps<GroupRow>(preferences)}
        variant="full-page"
        stickyHeader
        resizableColumns
        enableKeyboardNavigation
        selectionType="single"
        ariaLabels={ariaLabels}
        items={items}
        columnDefinitions={columns}
        loading={access.loading}
        loadingText={t("permissions.groups.loading")}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={access.loading && !access.groups.length ? undefined : headerCounter(selected ? 1 : 0, access.groups.length)}
            description={t("permissions.groups.description")}
            info={<InfoLink helpId="permissions.groups" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("permissions.groups.refresh")} loading={access.loading} onClick={() => void access.reload()} />
                <ButtonDropdown
                  disabled={!selected}
                  onItemClick={({ detail }) => {
                    if (!selected) return;
                    setDialog(detail.id === "edit" ? { kind: "edit", group: selected } : { kind: "delete", group: selected });
                  }}
                  items={[
                    { id: "edit", text: t("common.edit") },
                    { id: "delete", text: t("common.delete") },
                  ]}
                >
                  {t("common.actions")}
                </ButtonDropdown>
                <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("permissions.groups.create")}</Button>
              </SpaceBetween>
            }
          >
            {t("permissions.groups.title")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("permissions.groups.find")}
            filteringAriaLabel={t("permissions.groups.find")}
            countText={formatMessage(t("permissions.common.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <AccessTablePreferences
            preferences={preferences}
            onConfirm={setPreferences}
            pageSizeLabel={t("permissions.groups.pageSizeOption")}
            columns={[
              { id: "groupid", label: t("permissions.groups.groupId"), alwaysVisible: true },
              { id: "comment", label: t("permissions.groups.comment") },
              { id: "members", label: t("permissions.groups.members") },
              { id: "memberCount", label: t("permissions.groups.memberCount") },
            ]}
          />
        }
      />
      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <GroupFormModal
          group={dialog.kind === "edit" ? dialog.group : undefined}
          onDismiss={() => setDialog(null)}
          onSaved={async (groupid) => {
            const message = t(dialog.kind === "create" ? "permissions.groups.created" : "permissions.groups.updated");
            setDialog(null);
            addSuccess(formatMessage(message, { name: groupid }));
            await access.reload();
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteModal
          visible
          header={t("permissions.groups.deleteHeader")}
          resourceNames={[dialog.group.groupid]}
          consequences={dialog.group.users.length
            ? formatMessage(t("permissions.groups.deleteConsequences"), { count: dialog.group.users.length })
            : undefined}
          loading={deleting}
          onDismiss={() => setDialog(null)}
          onConfirm={() => void deleteGroup(dialog.group)}
        />
      )}
    </SpaceBetween>
  );
}
