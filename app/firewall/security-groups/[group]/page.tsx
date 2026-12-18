"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import DeleteModal from "@/app/components/delete-modal";
import { formatMessage, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import { useNotifications } from "@/app/components/notifications";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage, isFlagSet } from "@/app/cluster/_shared/api";
import { FIREWALL_PATHS, decodeSegment, type FirewallGroup, type FirewallRule } from "../../_components/firewall-model";
import { NameCommentModal } from "../../_components/name-comment-modal";
import { RulesTable } from "../../_components/rules-table";

export default function SecurityGroupDetailPage() {
  const params = useParams<{ group: string }>();
  const name = decodeSegment(params.group);
  return <SecurityGroupDetails key={name} name={name} />;
}

function SecurityGroupDetails({ name }: { name: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { addSuccess, addError } = useNotifications();
  const [group, setGroup] = useState<FirewallGroup | null>(null);
  const [status, setStatus] = useState<"loading" | "loaded" | "missing" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [rules, setRules] = useState<FirewallRule[] | null>(null);
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);
  usePageHelp("firewall.securityGroups");
  usePageBreadcrumbs([
    { text: "Proxmox VE", href: "/" },
    { text: t("shell.securityGroups"), href: "/firewall/security-groups" },
    { text: name, href: `/firewall/security-groups/${encodeURIComponent(name)}` },
  ]);

  const load = useCallback(async () => {
    try {
      const groups = (await apiGet<FirewallGroup[]>(FIREWALL_PATHS.groups)) ?? [];
      const match = groups.find((item) => item.group === name) ?? null;
      setGroup(match);
      setStatus(match ? "loaded" : "missing");
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("firewall.failedToLoadGroups")));
      setStatus("error");
    }
  }, [name, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  const deleteGroup = async () => {
    setDeleting(true);
    try {
      await apiSend(FIREWALL_PATHS.group(name), "DELETE", new URLSearchParams());
      addSuccess(formatMessage(t("firewall.groupDeleted"), { name }));
      router.push("/firewall/security-groups");
    } catch (deleteError) {
      addError(errorMessage(deleteError, t("firewall.deleteGroupFailed")));
      setDeleting(false);
      setDialog(null);
    }
  };

  if (status === "missing") {
    return (
      <SpaceBetween size="l">
        <Header variant="h1">{name}</Header>
        <Alert type="error" header={t("firewall.groups.notFound")} action={<Button onClick={() => router.push("/firewall/security-groups")}>{t("firewall.groups.backToList")}</Button>}>
          {formatMessage(t("firewall.groups.notFoundDescription"), { name })}
        </Alert>
      </SpaceBetween>
    );
  }

  const enabledRules = rules ? rules.filter((rule) => isFlagSet(rule.enable)).length : null;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={group?.comment || undefined}
        info={<InfoLink helpId="firewall.securityGroups" />}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!group} onClick={() => setDialog("edit")}>{t("common.edit")}</Button>
            <Button disabled={!group} onClick={() => setDialog("delete")}>{t("common.delete")}</Button>
          </SpaceBetween>
        }
      >
        {name}
      </Header>

      {error ? (
        <Alert type="error" header={t("firewall.failedToLoadGroups")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      <Container header={<Header variant="h2">{t("firewall.common.details")}</Header>}>
        {status === "loading" ? <StatusIndicator type="loading">{t("firewall.loadingGroups")}</StatusIndicator> : (
          <KeyValuePairs
            columns={3}
            items={[
              { label: t("common.name"), value: name },
              { label: t("firewall.common.description"), value: valueOrDash(group?.comment) },
              { label: t("firewall.groups.rulesEnabled"), value: rules && enabledRules !== null ? formatMessage(t("firewall.groups.rulesEnabledValue"), { enabled: enabledRules, total: rules.length }) : "-" },
            ]}
          />
        )}
      </Container>

      <RulesTable
        basePath={FIREWALL_PATHS.group(name)}
        variant="container"
        title={t("firewall.groups.rulesTitle")}
        description={t("firewall.groups.rulesDescription")}
        preferencesKey="firewall-group-rules"
        allowGroupType={false}
        onLoaded={setRules}
      />

      {dialog === "edit" && group ? (
        <NameCommentModal
          kind="group"
          existing={{ name: group.group, comment: group.comment, digest: group.digest }}
          onDismiss={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            addSuccess(message);
            void load();
          }}
        />
      ) : null}

      <DeleteModal
        visible={dialog === "delete"}
        header={t("firewall.deleteGroupModalTitle")}
        resourceNames={[name]}
        consequences={t("firewall.groups.deleteConsequences")}
        loading={deleting}
        onDismiss={() => setDialog(null)}
        onConfirm={() => void deleteGroup()}
      />
    </SpaceBetween>
  );
}
