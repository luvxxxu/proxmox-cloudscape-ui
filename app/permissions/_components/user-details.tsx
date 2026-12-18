"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import Tabs from "@cloudscape-design/components/tabs";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { accessRequest } from "../access-api";
import { ApiTokensPanel, ChangePasswordModal, EffectivePermissionsPanel, TwoFactorPanel } from "../user-security";
import { ROOT_USER, formatDate, getRealm, userDisplayName, userGroups, userHref, userTokenIds, type GroupRow } from "./access-model";
import { AccountStatus, TfaStatus } from "./access-status";
import { LoadErrorAlert } from "./collection";
import { realmTypeLabel } from "./realm-form-modal";
import { useAccessData, type AccessResource } from "./use-access-data";
import UserFormModal from "./user-form-modal";

const RESOURCES: AccessResource[] = ["users", "groups", "realms", "tfa"];
export const USER_TABS = ["groups", "tokens", "tfa", "permissions"] as const;
export type UserTab = (typeof USER_TABS)[number];

export function isUserTab(value: string | null | undefined): value is UserTab {
  return USER_TABS.includes(value as UserTab);
}

/** User details: profile summary, then group membership, API tokens, two-factor authentication, and effective permissions. */
export default function UserDetails({ userid, initialTab = "groups" }: { userid: string; initialTab?: UserTab }) {
  const { t } = useTranslation();
  usePageHelp("permissions.userDetail");
  usePageBreadcrumbs([
    { text: "Proxmox VE", href: "/" },
    { text: t("shell.users"), href: "/permissions/users" },
    { text: userid, href: userHref(userid) },
  ]);
  const router = useRouter();
  const { addSuccess, addError } = useNotifications();
  const access = useAccessData(RESOURCES);
  const [tab, setTab] = useState<string>(initialTab);
  const [dialog, setDialog] = useState<"edit" | "password" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const user = access.users.find((entry) => entry.userid === userid) ?? null;
  const usersFailed = access.errors.some((entry) => entry.resource === "users");
  const notFound = !access.loading && !usersFailed && !user;
  const isRoot = userid === ROOT_USER;
  const memberGroups = useMemo<GroupRow[]>(() => {
    if (!user) return [];
    const byId = new Map(access.groups.map((group) => [group.groupid, group]));
    return userGroups(user).map((groupid) => byId.get(groupid) ?? { groupid, users: [] });
  }, [access.groups, user]);

  const realmId = user ? getRealm(user) : "";
  const realmType = access.realms.find((realm) => realm.realm === realmId)?.type ?? user?.["realm-type"];

  const deleteUser = async () => {
    if (isRoot || deleting) return;
    setDeleting(true);
    try {
      await accessRequest<null>(`/api/proxmox/access/users/${encodeURIComponent(userid)}`, { method: "DELETE" });
      setDialog(null);
      addSuccess(formatMessage(t("permissions.users.deleted"), { name: userid }));
      router.push("/permissions/users");
    } catch (cause) {
      addError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setDeleting(false);
    }
  };

  const loadingValue = <StatusIndicator type="loading">{t("permissions.common.loading")}</StatusIndicator>;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={user ? userDisplayName(user) || undefined : undefined}
        info={<InfoLink helpId="permissions.userDetail" />}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!user || isRoot}
              disabledReason={isRoot ? t("permissions.users.rootDeleteReason") : undefined}
              onClick={() => setDialog("delete")}
            >
              {t("common.delete")}
            </Button>
            <Button disabled={!user} onClick={() => setDialog("password")}>{t("permissions.users.changePassword")}</Button>
            <Button disabled={!user} onClick={() => setDialog("edit")}>{t("common.edit")}</Button>
          </SpaceBetween>
        }
      >
        {userid}
      </Header>

      <LoadErrorAlert error={access.error} onRetry={() => void access.reload()} />
      {notFound && (
        <Alert
          type="error"
          header={t("permissions.userDetail.notFoundHeader")}
          action={<Button onClick={() => router.push("/permissions/users")}>{t("permissions.userDetail.viewUsers")}</Button>}
        >
          {formatMessage(t("permissions.userDetail.notFound"), { name: userid })}
        </Alert>
      )}

      {!notFound && (
        <Container header={<Header variant="h2">{t("permissions.userDetail.details")}</Header>}>
          <KeyValuePairs
            columns={4}
            items={[
              {
                label: t("permissions.users.userId"),
                value: <CopyToClipboard variant="inline" textToCopy={userid} copyButtonAriaLabel={t("permissions.userDetail.copyUserId")} copySuccessText={t("permissions.common.copied")} copyErrorText={t("permissions.common.copyFailed")} />,
              },
              { label: t("permissions.users.name"), value: user ? valueOrDash(userDisplayName(user)) : loadingValue },
              { label: t("permissions.users.email"), value: user ? valueOrDash(user.email) : loadingValue },
              { label: t("permissions.users.realm"), value: user ? (realmType ? `${realmId} (${realmTypeLabel(t, realmType)})` : valueOrDash(realmId)) : loadingValue },
              { label: t("permissions.users.status"), value: user ? <AccountStatus user={user} /> : loadingValue },
              { label: t("permissions.users.expires"), value: user ? (user.expire ? formatDate(user.expire) : t("permissions.common.never")) : loadingValue },
              { label: t("permissions.users.tfa"), value: user ? <TfaStatus user={user} summary={access.tfa?.get(userid)} known={access.tfa !== null} /> : loadingValue },
              { label: t("permissions.userDetail.tokenCount"), value: user ? userTokenIds(user).length : loadingValue },
              { label: t("permissions.users.comment"), value: user ? valueOrDash(user.comment) : loadingValue },
            ]}
          />
        </Container>
      )}

      {!notFound && (
        <Tabs
          activeTabId={tab}
          onChange={({ detail }) => setTab(detail.activeTabId)}
          ariaLabel={t("permissions.userDetail.tabsLabel")}
          tabs={[
            {
              id: "groups",
              label: t("permissions.userDetail.groupsTab"),
              content: (
                <Table
                  variant="container"
                  items={memberGroups}
                  trackBy="groupid"
                  loading={access.loading && !user}
                  loadingText={t("permissions.groups.loading")}
                  empty={<EmptyState title={t("permissions.userDetail.noGroups")} description={t("permissions.userDetail.noGroupsDescription")} action={<Button disabled={!user} onClick={() => setDialog("edit")}>{t("permissions.userDetail.editGroups")}</Button>} />}
                  header={
                    <Header
                      variant="h2"
                      counter={`(${memberGroups.length})`}
                      description={t("permissions.userDetail.groupsDescription")}
                      actions={<Button disabled={!user} onClick={() => setDialog("edit")}>{t("permissions.userDetail.editGroups")}</Button>}
                    >
                      {t("permissions.userDetail.groupsTab")}
                    </Header>
                  }
                  columnDefinitions={[
                    { id: "groupid", header: t("permissions.groups.groupId"), cell: (group) => group.groupid, isRowHeader: true },
                    { id: "comment", header: t("permissions.groups.comment"), cell: (group) => valueOrDash(group.comment) },
                  ]}
                />
              ),
            },
            { id: "tokens", label: t("permissions.userDetail.tokensTab"), content: <ApiTokensPanel userid={userid} onChanged={access.reload} /> },
            { id: "tfa", label: t("permissions.userDetail.tfaTab"), content: <TwoFactorPanel userid={userid} onChanged={access.reload} /> },
            { id: "permissions", label: t("permissions.userDetail.permissionsTab"), content: <EffectivePermissionsPanel userid={userid} /> },
          ]}
        />
      )}

      {dialog === "edit" && user && (
        <UserFormModal
          mode="edit"
          user={user}
          groups={access.groups}
          realms={access.realms}
          onDismiss={() => setDialog(null)}
          onSaved={async () => {
            setDialog(null);
            addSuccess(formatMessage(t("permissions.users.updated"), { name: userid }));
            await access.reload();
          }}
        />
      )}
      {dialog === "password" && <ChangePasswordModal userid={userid} onDismiss={() => setDialog(null)} />}
      {dialog === "delete" && (
        <DeleteModal
          visible
          header={t("permissions.users.deleteHeader")}
          resourceNames={[userid]}
          consequences={t("permissions.users.deleteConsequences")}
          requireConfirmation
          loading={deleting}
          onDismiss={() => setDialog(null)}
          onConfirm={() => void deleteUser()}
        />
      )}
    </SpaceBetween>
  );
}
