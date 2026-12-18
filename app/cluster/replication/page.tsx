"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import AppLink from "@/app/components/app-link";
import DeleteModal from "@/app/components/delete-modal";
import { EmptyState, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { useNotifications } from "@/app/components/notifications";
import { useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage, formatDuration, formatTimestamp } from "@/app/cluster/_shared/api";
import { CollectionTable, type CollectionColumn } from "@/app/cluster/_shared/collection-table";
import { LogModal } from "@/app/cluster/_shared/log-modal";
import { guestHref } from "@/app/cluster/_shared/guests";
import { ReplicationModal } from "./_components/replication-modal";
import { isJobDisabled, replicationState, type ReplicationJob } from "./_components/replication-model";

type Dialog = { kind: "create" } | { kind: "edit"; job: ReplicationJob } | { kind: "delete"; job: ReplicationJob } | { kind: "log"; job: ReplicationJob };

function ReplicationStatus({ job }: { job: ReplicationJob }) {
  const { t } = useTranslation();
  switch (replicationState(job)) {
    case "disabled": return <ResourceStatus kind="generic" status="disabled" />;
    case "syncing": return <ResourceStatus kind="task" status="running" label={t("cluster.replication.syncing")} />;
    case "failed": return <ResourceStatus kind="task" status="error" />;
    case "ok": return <ResourceStatus kind="task" status="OK" label={t("cluster.replication.ok")} />;
    default: return <ResourceStatus kind="generic" status="pending" label={t("cluster.replication.notSynced")} />;
  }
}

export default function ClusterReplicationPage() {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const [jobs, setJobs] = useState<ReplicationJob[]>([]);
  const [selected, setSelected] = useState<ReplicationJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  usePageHelp("cluster.replication");

  const loadJobs = useCallback(async () => {
    setLoading(true);
    try {
      const [nextJobs, nodes] = await Promise.all([
        apiGet<ReplicationJob[]>("/api/proxmox/cluster/replication"),
        apiGet<Array<{ node: string; status: string }>>("/api/proxmox/nodes"),
      ]);
      const onlineNodes = (nodes ?? []).filter((node) => node.status === "online");
      const liveResults = await Promise.allSettled(onlineNodes.map(async ({ node }) => {
        const statuses = await apiGet<ReplicationJob[]>(`/api/proxmox/nodes/${encodeURIComponent(node)}/replication`);
        return (statuses ?? []).map((status) => ({ ...status, source: node }));
      }));
      const liveJobs = new Map(liveResults.flatMap((result) => (result.status === "fulfilled" ? result.value : [])).map((job) => [job.id, job]));
      const merged = (nextJobs ?? [])
        .map((job) => ({ ...job, ...liveJobs.get(job.id), guest: job.guest ?? job.id.split("-")[0] }))
        .sort((a, b) => a.id.localeCompare(b.id));
      setJobs(merged);
      setSelected((current) => current.flatMap((item) => merged.filter((job) => job.id === item.id)));
      const failures = liveResults.flatMap((result, index) => (result.status === "rejected" ? [`${onlineNodes[index].node}: ${errorMessage(result.reason, String(result.reason))}`] : []));
      setWarning(failures.length ? failures.join("; ") : null);
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("cluster.replication.failedToLoad")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useResourceTaskRefresh(loadJobs);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void loadJobs();
  }, [loadJobs]);

  const runNow = useCallback(async (job: ReplicationJob) => {
    if (!job.source || isJobDisabled(job)) return;
    setBusy(true);
    try {
      await apiSend(`/api/proxmox/nodes/${encodeURIComponent(job.source)}/replication/${encodeURIComponent(job.id)}/schedule_now`, "POST");
      addSuccess(t("cluster.replication.runQueued"));
      await loadJobs();
    } catch (runError) {
      addError(errorMessage(runError, t("cluster.replication.runFailed")));
    } finally {
      setBusy(false);
    }
  }, [addError, addSuccess, loadJobs, t]);

  const deleteJob = useCallback(async (job: ReplicationJob) => {
    setBusy(true);
    try {
      await apiSend(`/api/proxmox/cluster/replication/${encodeURIComponent(job.id)}`, "DELETE");
      addSuccess(t("cluster.replication.deleteSuccess"));
      setSelected([]);
      setDialog(null);
      await loadJobs();
    } catch (deleteError) {
      setDialog(null);
      addError(errorMessage(deleteError, t("cluster.replication.deleteFailed")));
    } finally {
      setBusy(false);
    }
  }, [addError, addSuccess, loadJobs, t]);

  const columns = useMemo<CollectionColumn<ReplicationJob>[]>(() => [
    { id: "id", header: t("cluster.replication.jobId"), cell: (job) => job.id, sortingField: "id", isRowHeader: true, alwaysVisible: true },
    {
      id: "guest",
      header: t("cluster.replication.guest"),
      cell: (job) => {
        const href = job.guest !== undefined ? guestHref(job.guest, job.vmtype) : null;
        return href ? <AppLink href={href}>{String(job.guest)}</AppLink> : valueOrDash(job.guest);
      },
      sortingComparator: (a, b) => Number(a.guest ?? 0) - Number(b.guest ?? 0),
      filterText: (job) => String(job.guest ?? ""),
    },
    { id: "source", header: t("cluster.replication.sourceNode"), cell: (job) => valueOrDash(job.source), sortingField: "source" },
    { id: "target", header: t("cluster.replication.targetNode"), cell: (job) => valueOrDash(job.target), sortingField: "target" },
    { id: "schedule", header: t("cluster.replication.schedule"), cell: (job) => valueOrDash(job.schedule), sortingField: "schedule" },
    { id: "status", header: t("cluster.replication.status"), cell: (job) => <ReplicationStatus job={job} />, width: 150, sortingComparator: (a, b) => replicationState(a).localeCompare(replicationState(b)), filterText: (job) => replicationState(job) },
    { id: "lastSync", header: t("cluster.replication.lastSync"), cell: (job) => formatTimestamp(job.last_sync), width: 190, sortingComparator: (a, b) => (a.last_sync ?? 0) - (b.last_sync ?? 0), filterText: (job) => formatTimestamp(job.last_sync) },
    { id: "nextSync", header: t("cluster.replication.nextSync"), cell: (job) => formatTimestamp(job.next_sync), width: 190, sortingComparator: (a, b) => (a.next_sync ?? 0) - (b.next_sync ?? 0), filterText: (job) => formatTimestamp(job.next_sync) },
    { id: "duration", header: t("cluster.replication.duration"), cell: (job) => formatDuration(job.duration, t), sortingComparator: (a, b) => (a.duration ?? 0) - (b.duration ?? 0) },
    { id: "failCount", header: t("cluster.replication.failCount"), cell: (job) => valueOrDash(job.fail_count), sortingComparator: (a, b) => (a.fail_count ?? 0) - (b.fail_count ?? 0) },
    { id: "error", header: t("cluster.replication.error"), cell: (job) => valueOrDash(job.error), sortingField: "error" },
    { id: "rate", header: t("cluster.replication.rateLimit"), cell: (job) => (job.rate !== undefined && job.rate !== "" ? `${job.rate} MiB/s` : "-"), sortingComparator: (a, b) => Number(a.rate ?? 0) - Number(b.rate ?? 0), defaultHidden: true },
    { id: "type", header: t("cluster.replication.type"), cell: (job) => valueOrDash(job.type), sortingField: "type", defaultHidden: true },
    { id: "comment", header: t("cluster.replication.comment"), cell: (job) => valueOrDash(job.comment), sortingField: "comment", defaultHidden: true },
  ], [t]);

  const job = selected.length === 1 ? selected[0] : null;
  const canRun = !!job && !!job.source && !isJobDisabled(job);

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert type="error" header={t("cluster.replication.failedToLoad")} action={<Button onClick={() => void loadJobs()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}
      {warning ? <Alert type="warning" header={t("cluster.replication.partialStatus")}>{warning}</Alert> : null}

      <CollectionTable<ReplicationJob>
        items={jobs}
        columns={columns}
        trackBy={(item) => item.id}
        itemLabel={(item) => item.id}
        loading={loading && !jobs.length}
        loadingText={t("cluster.replication.loading")}
        preferencesKey="cluster-replication"
        pageSizeLabel={t("cluster.replication.pageSizeLabel")}
        title={t("cluster.replication.pageTitle")}
        description={t("cluster.replication.pageDescription")}
        info={<InfoLink helpId="cluster.replication" />}
        filteringPlaceholder={t("cluster.replication.findJobs")}
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={setSelected}
        empty={
          <EmptyState
            title={t("cluster.replication.noJobs")}
            description={t("cluster.replication.noJobsDescription")}
            action={<Button onClick={() => setDialog({ kind: "create" })}>{t("cluster.replication.createJob")}</Button>}
          />
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("cluster.replication.refreshLabel")} loading={loading && jobs.length > 0} onClick={() => void loadJobs()} />
            <ButtonDropdown
              disabled={!job}
              loading={busy}
              items={[
                { id: "run", text: t("cluster.replication.runNow"), disabled: !canRun, disabledReason: job && !canRun ? t("cluster.replication.runDisabledReason") : undefined },
                { id: "log", text: t("cluster.replication.showLog"), disabled: !job?.source },
                { id: "edit", text: t("common.edit") },
                { id: "delete", text: t("common.delete") },
              ]}
              onItemClick={({ detail }) => {
                if (!job) return;
                if (detail.id === "run") void runNow(job);
                if (detail.id === "log") setDialog({ kind: "log", job });
                if (detail.id === "edit") setDialog({ kind: "edit", job });
                if (detail.id === "delete") setDialog({ kind: "delete", job });
              }}
            >
              {t("common.actions")}
            </ButtonDropdown>
            <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>{t("cluster.replication.createJob")}</Button>
          </SpaceBetween>
        }
      />

      {dialog?.kind === "create" || dialog?.kind === "edit" ? (
        <ReplicationModal
          key={dialog.kind === "edit" ? dialog.job.id : "create"}
          job={dialog.kind === "edit" ? dialog.job : null}
          existingIds={jobs.map((item) => item.id)}
          onDismiss={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            addSuccess(message);
            void loadJobs();
          }}
        />
      ) : null}

      {dialog?.kind === "log" && dialog.job.source ? (
        <LogModal
          key={dialog.job.id}
          header={t("cluster.replication.logTitle")}
          path={`/api/proxmox/nodes/${encodeURIComponent(dialog.job.source)}/replication/${encodeURIComponent(dialog.job.id)}/log`}
          onDismiss={() => setDialog(null)}
          summary={
            <KeyValuePairs
              columns={4}
              items={[
                { label: t("cluster.replication.jobId"), value: dialog.job.id },
                { label: t("cluster.replication.status"), value: <ReplicationStatus job={dialog.job} /> },
                { label: t("cluster.replication.lastSync"), value: formatTimestamp(dialog.job.last_sync) },
                { label: t("cluster.replication.duration"), value: formatDuration(dialog.job.duration, t) },
              ]}
            />
          }
        />
      ) : null}

      <DeleteModal
        visible={dialog?.kind === "delete"}
        header={t("cluster.replication.deleteModalTitle")}
        resourceNames={dialog?.kind === "delete" ? [dialog.job.id] : []}
        consequences={t("cluster.replication.deleteConsequences")}
        loading={busy}
        onDismiss={() => setDialog(null)}
        onConfirm={() => { if (dialog?.kind === "delete") void deleteJob(dialog.job); }}
      />
    </SpaceBetween>
  );
}
