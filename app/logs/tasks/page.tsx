"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import type { PropertyFilterProps } from "@cloudscape-design/components/property-filter";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { EmptyState, valueOrDash } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { ResourceStatus, resourceStatus } from "@/app/components/resource-status";
import { requestResource, useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { errorMessage, formatDuration, formatTimestamp } from "@/app/cluster/_shared/api";
import { CollectionTable, type CollectionColumn } from "@/app/cluster/_shared/collection-table";
import { LogModal } from "@/app/cluster/_shared/log-modal";
import { taskDescription } from "@/app/lib/task-label";

interface NodeSummary {
  node: string;
  status: "online" | "offline" | "unknown";
}

interface TaskSummary {
  upid: string;
  type?: string;
  id?: string;
  user?: string;
  status?: string;
  starttime?: number;
  endtime?: number;
}

interface TaskItem extends TaskSummary {
  key: string;
  node: string;
  /** Display label of the status, used by the property filter. */
  statusLabel: string;
}

const TASK_LOG_LIMIT = 500;

export default function TaskHistoryPage() {
  const { t } = useTranslation();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [selected, setSelected] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [logTask, setLogTask] = useState<TaskItem | null>(null);
  usePageHelp("logs.tasks");

  const statusLabel = useCallback((status?: string) => {
    const { labelKey } = resourceStatus("task", status);
    return labelKey ? t(labelKey) : status ?? "";
  }, [t]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const nodes = (await requestResource<NodeSummary[]>("/api/proxmox/nodes")) ?? [];
      const onlineNodes = nodes.filter(({ status }) => status === "online");
      const results = await Promise.allSettled(onlineNodes.map(async ({ node }) => {
        const nodeTasks = await requestResource<TaskSummary[]>(`/api/proxmox/nodes/${encodeURIComponent(node)}/tasks?limit=100&start=0`);
        return (nodeTasks ?? []).map((task): TaskItem => ({ ...task, key: `${node}:${task.upid}`, node, statusLabel: statusLabel(task.status) }));
      }));
      const merged = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []))
        .sort((a, b) => (b.starttime ?? 0) - (a.starttime ?? 0));
      const failures = results.flatMap((result, index) => (result.status === "rejected"
        ? [`${onlineNodes[index].node}: ${errorMessage(result.reason, t("logs.failedToLoadTasks"))}`] : []));
      setTasks(merged);
      setSelected((current) => current.flatMap((item) => merged.filter((task) => task.key === item.key)));
      setWarning(failures.length ? failures.join("; ") : null);
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("logs.failedToLoadTasks")));
    } finally {
      setLoading(false);
    }
  }, [statusLabel, t]);

  useResourceTaskRefresh(loadTasks);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void loadTasks();
  }, [loadTasks]);

  const columns = useMemo<CollectionColumn<TaskItem>[]>(() => [
    {
      id: "type",
      header: t("logs.history.task"),
      cell: (task) => (
        <Link variant="primary" onFollow={() => setLogTask(task)} ariaLabel={`${task.type ? taskDescription(t, task.type, task.id) : task.upid} ${t("logs.history.viewLog")}`}>
          {task.type ? taskDescription(t, task.type, task.id) : task.upid}
        </Link>
      ),
      sortingField: "type",
      width: 240,
      isRowHeader: true,
      alwaysVisible: true,
    },
    { id: "id", header: t("logs.history.object"), cell: (task) => valueOrDash(task.id), sortingField: "id" },
    { id: "node", header: t("logs.history.node"), cell: (task) => task.node, sortingField: "node" },
    { id: "user", header: t("logs.user"), cell: (task) => valueOrDash(task.user), sortingField: "user" },
    { id: "status", header: t("common.status"), cell: (task) => <ResourceStatus kind="task" status={task.status} />, sortingField: "statusLabel", width: 230 },
    { id: "starttime", header: t("logs.startTime"), cell: (task) => formatTimestamp(task.starttime), width: 190, sortingComparator: (a, b) => (a.starttime ?? 0) - (b.starttime ?? 0) },
    { id: "endtime", header: t("logs.endTime"), cell: (task) => formatTimestamp(task.endtime), width: 190, sortingComparator: (a, b) => (a.endtime ?? 0) - (b.endtime ?? 0) },
    {
      id: "duration",
      header: t("logs.history.duration"),
      cell: (task) => (task.starttime && task.endtime ? formatDuration(task.endtime - task.starttime, t) : "-"),
      sortingComparator: (a, b) => ((a.endtime ?? 0) - (a.starttime ?? 0)) - ((b.endtime ?? 0) - (b.starttime ?? 0)),
    },
    { id: "exitStatus", header: t("logs.history.exitStatus"), cell: (task) => valueOrDash(task.status), sortingField: "status", defaultHidden: true },
    { id: "upid", header: t("logs.history.upid"), cell: (task) => task.upid, sortingField: "upid", defaultHidden: true },
  ], [t]);

  const filteringProperties = useMemo<PropertyFilterProps.FilteringProperty[]>(() => [
    { key: "node", propertyLabel: t("logs.history.node"), groupValuesLabel: t("logs.history.nodeValues"), operators: ["=", "!="] },
    { key: "type", propertyLabel: t("logs.history.task"), groupValuesLabel: t("logs.history.taskValues"), operators: ["=", "!=", ":"] },
    { key: "id", propertyLabel: t("logs.history.object"), groupValuesLabel: t("logs.history.objectValues"), operators: ["=", "!=", ":"] },
    { key: "user", propertyLabel: t("logs.user"), groupValuesLabel: t("logs.history.userValues"), operators: ["=", "!=", ":"] },
    { key: "statusLabel", propertyLabel: t("common.status"), groupValuesLabel: t("logs.history.statusValues"), operators: ["=", "!="] },
  ], [t]);

  const task = selected.length === 1 ? selected[0] : null;

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert type="error" header={t("logs.failedToLoadTasks")} action={<Button onClick={() => void loadTasks()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}
      {warning ? <Alert type="warning" header={t("logs.history.partialFailure")}>{warning}</Alert> : null}

      <CollectionTable<TaskItem>
        items={tasks}
        columns={columns}
        trackBy={(item) => item.key}
        itemLabel={(item) => `${item.type ?? ""} ${item.id ?? ""}`.trim() || item.upid}
        loading={loading && !tasks.length}
        loadingText={t("logs.loadingTasks")}
        preferencesKey="logs-tasks"
        pageSizeLabel={t("logs.history.pageSizeLabel")}
        title={t("logs.history.pageTitle")}
        description={t("logs.history.pageDescription")}
        info={<InfoLink helpId="logs.tasks" />}
        filteringPlaceholder={t("logs.history.filterPlaceholder")}
        filteringProperties={filteringProperties}
        defaultSortingColumn="starttime"
        defaultSortingDescending
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={setSelected}
        empty={<EmptyState title={t("logs.history.noTasks")} description={t("logs.noTaskHistory")} />}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("logs.history.refreshLabel")} loading={loading && tasks.length > 0} onClick={() => void loadTasks()} />
            <Button disabled={!task} onClick={() => task && setLogTask(task)}>{t("logs.history.viewLog")}</Button>
          </SpaceBetween>
        }
      />

      {logTask ? (
        <LogModal
          key={logTask.key}
          header={t("logs.history.logTitle")}
          path={`/api/proxmox/nodes/${encodeURIComponent(logTask.node)}/tasks/${encodeURIComponent(logTask.upid)}/log?limit=${TASK_LOG_LIMIT}`}
          onDismiss={() => setLogTask(null)}
          summary={
            <KeyValuePairs
              columns={4}
              items={[
                { label: t("logs.history.task"), value: valueOrDash(logTask.type) },
                { label: t("logs.history.object"), value: valueOrDash(logTask.id) },
                { label: t("logs.history.node"), value: logTask.node },
                { label: t("common.status"), value: <ResourceStatus kind="task" status={logTask.status} /> },
                { label: t("logs.user"), value: valueOrDash(logTask.user) },
                { label: t("logs.startTime"), value: formatTimestamp(logTask.starttime) },
                { label: t("logs.endTime"), value: formatTimestamp(logTask.endtime) },
                { label: t("logs.history.exitStatus"), value: valueOrDash(logTask.status) },
              ]}
            />
          }
        />
      ) : null}
    </SpaceBetween>
  );
}
