"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import SpaceBetween from "@cloudscape-design/components/space-between";
import AppLink from "@/app/components/app-link";
import DeleteModal from "@/app/components/delete-modal";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useNotifications } from "@/app/components/notifications";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage } from "@/app/cluster/_shared/api";
import { CollectionTable, type CollectionColumn } from "@/app/cluster/_shared/collection-table";
import { FIREWALL_PATHS, type FirewallIpSet } from "../_components/firewall-model";
import { NameCommentModal } from "../_components/name-comment-modal";

type Dialog = { kind: "create" } | { kind: "edit"; ipSet: FirewallIpSet } | { kind: "delete"; ipSets: FirewallIpSet[] };

export default function IpSetsPage() {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const [ipSets, setIpSets] = useState<FirewallIpSet[]>([]);
  const [selected, setSelected] = useState<FirewallIpSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [force, setForce] = useState(false);
  usePageHelp("firewall.ipSets");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = ((await apiGet<FirewallIpSet[]>(FIREWALL_PATHS.ipSets)) ?? []).slice().sort((a, b) => a.name.localeCompare(b.name));
      setIpSets(next);
      setSelected((current) => current.flatMap((item) => next.filter((ipSet) => ipSet.name === item.name)));
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("firewall.failedToLoadIpSets")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  const deleteIpSets = useCallback(async (targets: FirewallIpSet[], deleteEntries: boolean) => {
    setDeleting(true);
    const failures: string[] = [];
    for (const target of targets) {
      try {
        // Proxmox VE reads DELETE parameters from the query string.
        await apiSend(`${FIREWALL_PATHS.ipSet(target.name)}${deleteEntries ? "?force=1" : ""}`, "DELETE", new URLSearchParams());
        addSuccess(formatMessage(t("firewall.ipSets.deleted"), { name: target.name }));
      } catch (deleteError) {
        failures.push(`${target.name}: ${errorMessage(deleteError, t("firewall.deleteIpSetFailed"))}`);
      }
    }
    if (failures.length) addError(failures.join("; "));
    setSelected([]);
    setDeleting(false);
    setDialog(null);
    await load();
  }, [addError, addSuccess, load, t]);

  const columns = useMemo<CollectionColumn<FirewallIpSet>[]>(() => [
    {
      id: "name",
      header: t("common.name"),
      cell: (ipSet) => <AppLink href={`/firewall/ip-sets/${encodeURIComponent(ipSet.name)}`}>{ipSet.name}</AppLink>,
      sortingField: "name",
      isRowHeader: true,
      alwaysVisible: true,
    },
    { id: "reference", header: t("firewall.ipSets.reference"), cell: (ipSet) => `+${ipSet.name}`, sortingField: "name" },
    { id: "comment", header: t("firewall.common.description"), cell: (ipSet) => valueOrDash(ipSet.comment), sortingField: "comment" },
  ], [t]);

  const single = selected.length === 1 ? selected[0] : null;

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert type="error" header={t("firewall.failedToLoadIpSets")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}
      <CollectionTable<FirewallIpSet>
        items={ipSets}
        columns={columns}
        trackBy={(item) => item.name}
        itemLabel={(item) => item.name}
        loading={loading && !ipSets.length}
        loadingText={t("firewall.loadingIpSets")}
        preferencesKey="firewall-ip-sets"
        pageSizeLabel={t("firewall.ipSets.pageSizeLabel")}
        title={t("firewall.ipSets.pageTitle")}
        description={t("firewall.ipSets.pageDescription")}
        info={<InfoLink helpId="firewall.ipSets" />}
        filteringPlaceholder={t("firewall.findIpSets")}
        selectionType="multi"
        selectedItems={selected}
        onSelectionChange={setSelected}
        empty={
          <EmptyState
            title={t("firewall.noIpSets")}
            description={t("firewall.ipSets.emptyDescription")}
            action={<Button onClick={() => setDialog({ kind: "create" })}>{t("firewall.ipSets.create")}</Button>}
          />
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("firewall.ipSets.refreshLabel")} loading={loading && ipSets.length > 0} onClick={() => void load()} />
            <Button disabled={!single} onClick={() => single && setDialog({ kind: "edit", ipSet: single })}>{t("common.edit")}</Button>
            <Button disabled={!selected.length} onClick={() => { setForce(false); setDialog({ kind: "delete", ipSets: selected }); }}>{t("common.delete")}</Button>
            <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("firewall.ipSets.create")}</Button>
          </SpaceBetween>
        }
      />

      {dialog?.kind === "create" || dialog?.kind === "edit" ? (
        <NameCommentModal
          key={dialog.kind === "edit" ? dialog.ipSet.name : "create"}
          kind="ipset"
          existing={dialog.kind === "edit" ? { name: dialog.ipSet.name, comment: dialog.ipSet.comment, digest: dialog.ipSet.digest } : null}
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
        header={dialog?.kind === "delete" && dialog.ipSets.length > 1 ? formatMessage(t("firewall.ipSets.deleteManyTitle"), { count: dialog.ipSets.length }) : t("firewall.deleteIpSetModalTitle")}
        resourceNames={dialog?.kind === "delete" ? dialog.ipSets.map((ipSet) => ipSet.name) : []}
        consequences={t("firewall.ipSets.deleteConsequences")}
        loading={deleting}
        onDismiss={() => setDialog(null)}
        onConfirm={() => { if (dialog?.kind === "delete") void deleteIpSets(dialog.ipSets, force); }}
      >
        <Checkbox checked={force} description={t("firewall.ipSets.forceDescription")} onChange={({ detail }) => setForce(detail.checked)}>
          {t("firewall.ipSets.force")}
        </Checkbox>
      </DeleteModal>
    </SpaceBetween>
  );
}
