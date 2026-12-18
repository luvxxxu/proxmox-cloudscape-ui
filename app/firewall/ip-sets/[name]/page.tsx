"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import DeleteModal from "@/app/components/delete-modal";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import { useNotifications } from "@/app/components/notifications";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage, isFlagSet } from "@/app/cluster/_shared/api";
import { CollectionTable, type CollectionColumn } from "@/app/cluster/_shared/collection-table";
import { FIREWALL_PATHS, decodeSegment, type FirewallIpSet, type FirewallIpSetEntry } from "../../_components/firewall-model";
import { IpSetEntryModal } from "../../_components/ip-set-entry-modal";
import { NameCommentModal } from "../../_components/name-comment-modal";

type Dialog =
  | { kind: "edit" }
  | { kind: "delete" }
  | { kind: "addEntry" }
  | { kind: "editEntry"; entry: FirewallIpSetEntry }
  | { kind: "removeEntries"; entries: FirewallIpSetEntry[] };

export default function IpSetDetailPage() {
  const params = useParams<{ name: string }>();
  const name = decodeSegment(params.name);
  return <IpSetDetails key={name} name={name} />;
}

function IpSetDetails({ name }: { name: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { addSuccess, addError } = useNotifications();
  const [ipSet, setIpSet] = useState<FirewallIpSet | null>(null);
  const [entries, setEntries] = useState<FirewallIpSetEntry[]>([]);
  const [selected, setSelected] = useState<FirewallIpSetEntry[]>([]);
  const [status, setStatus] = useState<"loading" | "loaded" | "missing" | "error">("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [force, setForce] = useState(false);
  usePageHelp("firewall.ipSets");
  usePageBreadcrumbs([
    { text: "Proxmox VE", href: "/" },
    { text: t("shell.ipSets"), href: "/firewall/ip-sets" },
    { text: name, href: `/firewall/ip-sets/${encodeURIComponent(name)}` },
  ]);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const sets = (await apiGet<FirewallIpSet[]>(FIREWALL_PATHS.ipSets)) ?? [];
      const match = sets.find((item) => item.name === name) ?? null;
      setIpSet(match);
      if (!match) {
        setStatus("missing");
        return;
      }
      const next = ((await apiGet<FirewallIpSetEntry[]>(FIREWALL_PATHS.ipSet(name))) ?? []).slice().sort((a, b) => a.cidr.localeCompare(b.cidr));
      setEntries(next);
      setSelected((current) => current.flatMap((item) => next.filter((entry) => entry.cidr === item.cidr)));
      setStatus("loaded");
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("firewall.failedToLoadEntries")));
      setStatus((current) => (current === "loading" ? "error" : current));
    } finally {
      setRefreshing(false);
    }
  }, [name, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  const deleteIpSet = async () => {
    setBusy(true);
    try {
      await apiSend(`${FIREWALL_PATHS.ipSet(name)}${force ? "?force=1" : ""}`, "DELETE", new URLSearchParams());
      addSuccess(formatMessage(t("firewall.ipSets.deleted"), { name }));
      router.push("/firewall/ip-sets");
    } catch (deleteError) {
      addError(errorMessage(deleteError, t("firewall.deleteIpSetFailed")));
      setBusy(false);
      setDialog(null);
    }
  };

  const removeEntries = async (targets: FirewallIpSetEntry[]) => {
    setBusy(true);
    const failures: string[] = [];
    for (const target of targets) {
      try {
        await apiSend(FIREWALL_PATHS.ipSetEntry(name, target.cidr), "DELETE", new URLSearchParams());
      } catch (removeError) {
        failures.push(`${target.cidr}: ${errorMessage(removeError, t("firewall.ipSets.entryDeleteFailed"))}`);
      }
    }
    if (failures.length) addError(failures.join("; "));
    if (failures.length < targets.length) addSuccess(formatMessage(t("firewall.ipSets.entriesDeleted"), { count: targets.length - failures.length }));
    setSelected([]);
    setBusy(false);
    setDialog(null);
    await load();
  };

  const matchLabel = useCallback((entry: FirewallIpSetEntry) => (isFlagSet(entry.nomatch) ? t("firewall.ipSets.excluded") : t("firewall.ipSets.included")), [t]);

  const columns = useMemo<CollectionColumn<FirewallIpSetEntry>[]>(() => [
    {
      id: "cidr",
      header: t("firewall.ipSets.address"),
      cell: (entry) => <CopyToClipboard variant="inline" textToCopy={entry.cidr} copyButtonAriaLabel={t("firewall.common.copy")} copySuccessText={t("firewall.common.copied")} copyErrorText={t("firewall.common.copyFailed")} />,
      sortingField: "cidr",
      isRowHeader: true,
      alwaysVisible: true,
    },
    {
      id: "match",
      header: t("firewall.ipSets.match"),
      cell: (entry) => (isFlagSet(entry.nomatch) ? <StatusIndicator type="stopped">{matchLabel(entry)}</StatusIndicator> : <StatusIndicator type="success">{matchLabel(entry)}</StatusIndicator>),
      sortingComparator: (a, b) => Number(isFlagSet(a.nomatch)) - Number(isFlagSet(b.nomatch)),
      filterText: matchLabel,
    },
    { id: "comment", header: t("firewall.common.description"), cell: (entry) => valueOrDash(entry.comment), sortingField: "comment" },
  ], [matchLabel, t]);

  if (status === "missing") {
    return (
      <SpaceBetween size="l">
        <Header variant="h1">{name}</Header>
        <Alert type="error" header={t("firewall.ipSets.notFound")} action={<Button onClick={() => router.push("/firewall/ip-sets")}>{t("firewall.ipSets.backToList")}</Button>}>
          {formatMessage(t("firewall.ipSets.notFoundDescription"), { name })}
        </Alert>
      </SpaceBetween>
    );
  }

  const single = selected.length === 1 ? selected[0] : null;
  const excluded = entries.filter((entry) => isFlagSet(entry.nomatch)).length;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={ipSet?.comment || undefined}
        info={<InfoLink helpId="firewall.ipSets" />}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!ipSet} onClick={() => setDialog({ kind: "edit" })}>{t("common.edit")}</Button>
            <Button disabled={!ipSet} onClick={() => { setForce(false); setDialog({ kind: "delete" }); }}>{t("common.delete")}</Button>
          </SpaceBetween>
        }
      >
        {name}
      </Header>

      {error ? (
        <Alert type="error" header={t("firewall.failedToLoadEntries")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      <Container header={<Header variant="h2">{t("firewall.common.details")}</Header>}>
        {status === "loading" ? <StatusIndicator type="loading">{t("firewall.loadingIpSets")}</StatusIndicator> : (
          <KeyValuePairs
            columns={3}
            items={[
              { label: t("firewall.ipSets.reference"), value: <CopyToClipboard variant="inline" textToCopy={`+${name}`} copyButtonAriaLabel={t("firewall.common.copy")} copySuccessText={t("firewall.common.copied")} copyErrorText={t("firewall.common.copyFailed")} /> },
              { label: t("firewall.common.description"), value: valueOrDash(ipSet?.comment) },
              { label: t("firewall.ipSets.entriesSummary"), value: formatMessage(t("firewall.ipSets.entriesSummaryValue"), { total: entries.length, excluded }) },
            ]}
          />
        )}
      </Container>

      <CollectionTable<FirewallIpSetEntry>
        items={entries}
        columns={columns}
        trackBy={(entry) => entry.cidr}
        itemLabel={(entry) => entry.cidr}
        loading={status === "loading"}
        loadingText={t("firewall.loadingEntries")}
        preferencesKey="firewall-ip-set-entries"
        pageSizeLabel={t("firewall.ipSets.entriesPageSizeLabel")}
        title={t("firewall.entries")}
        description={t("firewall.ipSets.entriesDescription")}
        variant="container"
        filteringPlaceholder={t("firewall.ipSets.findEntries")}
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={setSelected}
        empty={
          <EmptyState
            title={t("firewall.noIpSetEntries")}
            description={t("firewall.ipSets.noEntriesDescription")}
            action={<Button onClick={() => setDialog({ kind: "addEntry" })}>{t("firewall.ipSets.addEntry")}</Button>}
          />
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("firewall.ipSets.refreshEntries")} loading={refreshing && status !== "loading"} onClick={() => void load()} />
            <Button disabled={!single} onClick={() => single && setDialog({ kind: "editEntry", entry: single })}>{t("common.edit")}</Button>
            <Button disabled={!selected.length} onClick={() => setDialog({ kind: "removeEntries", entries: selected })}>{t("common.delete")}</Button>
            <Button variant="primary" disabled={!ipSet} onClick={() => setDialog({ kind: "addEntry" })}>{t("firewall.ipSets.addEntry")}</Button>
          </SpaceBetween>
        }
      />

      {dialog?.kind === "edit" && ipSet ? (
        <NameCommentModal
          kind="ipset"
          existing={{ name: ipSet.name, comment: ipSet.comment, digest: ipSet.digest }}
          onDismiss={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            addSuccess(message);
            void load();
          }}
        />
      ) : null}

      {dialog?.kind === "addEntry" || dialog?.kind === "editEntry" ? (
        <IpSetEntryModal
          key={dialog.kind === "editEntry" ? dialog.entry.cidr : "add"}
          ipSet={name}
          entry={dialog.kind === "editEntry" ? dialog.entry : null}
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
        header={t("firewall.deleteIpSetModalTitle")}
        resourceNames={[name]}
        consequences={t("firewall.ipSets.deleteConsequences")}
        loading={busy}
        onDismiss={() => setDialog(null)}
        onConfirm={() => void deleteIpSet()}
      >
        <Checkbox checked={force} description={t("firewall.ipSets.forceDescription")} onChange={({ detail }) => setForce(detail.checked)}>
          {t("firewall.ipSets.force")}
        </Checkbox>
      </DeleteModal>

      <DeleteModal
        visible={dialog?.kind === "removeEntries"}
        header={dialog?.kind === "removeEntries" && dialog.entries.length > 1 ? formatMessage(t("firewall.ipSets.deleteEntriesTitle"), { count: dialog.entries.length }) : t("firewall.ipSets.deleteEntryTitle")}
        resourceNames={dialog?.kind === "removeEntries" ? dialog.entries.map((entry) => entry.cidr) : []}
        loading={busy}
        onDismiss={() => setDialog(null)}
        onConfirm={() => { if (dialog?.kind === "removeEntries") void removeEntries(dialog.entries); }}
      />
    </SpaceBetween>
  );
}
