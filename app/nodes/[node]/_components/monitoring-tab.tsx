"use client";

import { useMemo, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import LineChart, { type LineChartProps } from "@cloudscape-design/components/line-chart";
import Pagination from "@cloudscape-design/components/pagination";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EmptyState, formatMessage, NoMatchState } from "@/app/components/collection-states";
import { InfoLink } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { useTranslation } from "@/app/lib/use-translation";
import { formatBytes, formatDuration, formatTimestamp } from "../../_components/format";
import { nodePath, SectionError, useNodeResource } from "./shared";
import type { PveNodeSyslogEntry, PveRrdPoint, PveTask } from "./types";
import { taskDescription } from "@/app/lib/task-label";

type Timeframe = "hour" | "day" | "week" | "month" | "year";
const TIMEFRAMES: Timeframe[] = ["hour", "day", "week", "month", "year"];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function tickFormatter(timeframe: Timeframe) {
  return (value: Date) => {
    if (timeframe === "hour" || timeframe === "day") return `${pad(value.getHours())}:${pad(value.getMinutes())}`;
    if (timeframe === "year") return `${value.getFullYear()}-${pad(value.getMonth() + 1)}`;
    return `${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  };
}

function series(points: PveRrdPoint[], pick: (point: PveRrdPoint) => number | undefined) {
  return points.flatMap((point) => {
    const value = pick(point);
    return value !== undefined && Number.isFinite(value) ? [{ x: new Date(point.time * 1000), y: value }] : [];
  });
}

function PerformanceCharts({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const [timeframe, setTimeframe] = useState<Timeframe>("hour");
  const rrd = useNodeResource<PveRrdPoint[]>(nodePath(node, `rrddata?timeframe=${timeframe}&cf=AVERAGE`), t("nodeDetail.charts.failedToLoad"), refreshToken);
  const points = useMemo(() => (Array.isArray(rrd.data) ? rrd.data : []), [rrd.data]);
  const formatX = tickFormatter(timeframe);
  const xDomain = points.length > 1 ? [new Date(points[0].time * 1000), new Date(points[points.length - 1].time * 1000)] : undefined;
  const percent = (value: number) => `${value.toFixed(1)}%`;
  const bytes = (value: number) => formatBytes(value);
  const rate = (value: number) => formatMessage(t("nodeDetail.charts.perSecond"), { value: formatBytes(value) });
  const memoryTotal = [...points].reverse().find((point) => point.memtotal)?.memtotal;

  const chartProps = (title: string): Partial<LineChartProps<Date>> => ({
    height: 180,
    hideFilter: true,
    xScaleType: "time",
    xDomain,
    statusType: rrd.loading && !rrd.loaded ? "loading" : rrd.error ? "error" : "finished",
    loadingText: t("nodeDetail.charts.loading"),
    errorText: rrd.error ?? undefined,
    recoveryText: t("common.retry"),
    onRecoveryClick: () => void rrd.reload(),
    ariaLabel: title,
    empty: <EmptyState title={t("nodeDetail.charts.noData")} description={t("nodeDetail.charts.noDataDescription")} />,
    noMatch: <EmptyState title={t("nodeDetail.charts.noData")} />,
    i18nStrings: {
      xTickFormatter: formatX,
      legendAriaLabel: t("common.legend"),
      chartAriaRoleDescription: t("nodeDetail.charts.lineChart"),
      detailPopoverDismissAriaLabel: t("common.dismiss"),
    },
  });

  const charts: { id: string; title: string; description: string; series: LineChartProps<Date>["series"]; yDomain?: number[]; yFormatter: (value: number) => string; hideLegend?: boolean }[] = [
    {
      id: "cpu",
      title: t("nodeDetail.charts.cpu"),
      description: t("nodeDetail.charts.cpuDescription"),
      series: [
        { title: t("nodeDetail.cpuUsage"), type: "line", data: series(points, (point) => point.cpu !== undefined ? point.cpu * 100 : undefined), valueFormatter: percent },
        { title: t("nodeDetail.overview.ioDelay"), type: "line", data: series(points, (point) => point.iowait !== undefined ? point.iowait * 100 : undefined), valueFormatter: percent },
      ],
      yDomain: [0, 100],
      yFormatter: (value) => `${value}%`,
    },
    {
      id: "memory",
      title: t("nodeDetail.charts.memory"),
      description: t("nodeDetail.charts.memoryDescription"),
      series: [
        { title: t("nodeDetail.charts.memoryUsed"), type: "line", data: series(points, (point) => point.memused), valueFormatter: bytes },
        { title: t("nodeDetail.charts.swapUsed"), type: "line", data: series(points, (point) => point.swapused), valueFormatter: bytes },
        ...(memoryTotal ? [{ title: t("nodeDetail.charts.memoryTotal"), type: "threshold" as const, y: memoryTotal, valueFormatter: bytes }] : []),
      ],
      yDomain: memoryTotal ? [0, memoryTotal] : undefined,
      yFormatter: bytes,
    },
    {
      id: "network",
      title: t("nodeDetail.charts.network"),
      description: t("nodeDetail.charts.networkDescription"),
      series: [
        { title: t("nodeDetail.charts.inbound"), type: "line", data: series(points, (point) => point.netin), valueFormatter: rate },
        { title: t("nodeDetail.charts.outbound"), type: "line", data: series(points, (point) => point.netout), valueFormatter: rate },
      ],
      yFormatter: rate,
    },
    {
      id: "load",
      title: t("nodeDetail.charts.load"),
      description: t("nodeDetail.charts.loadDescription"),
      series: [
        { title: t("nodeDetail.overview.loadAverage"), type: "line", data: series(points, (point) => point.loadavg), valueFormatter: (value) => value.toFixed(2) },
      ],
      yFormatter: (value) => value.toFixed(1),
      hideLegend: true,
    },
  ];

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={t(`nodeDetail.charts.range.${timeframe}Description`)}
          info={<InfoLink helpId="nodeDetail.monitoring" />}
          actions={
            <SegmentedControl
              label={t("nodeDetail.charts.timeRange")}
              selectedId={timeframe}
              onChange={({ detail }) => setTimeframe(detail.selectedId as Timeframe)}
              options={TIMEFRAMES.map((id) => ({ id, text: t(`nodeDetail.charts.range.${id}`) }))}
            />
          }
        >
          {t("nodeDetail.charts.title")}
        </Header>
      }
    >
      <ColumnLayout columns={2} variant="text-grid">
        {charts.map((chart) => {
          // Drop series without data so the legend only lists what the node reports.
          const visible = chart.series.filter((entry) => entry.type === "threshold" || entry.data.length > 0);
          return (
            <SpaceBetween size="xs" key={chart.id}>
              <Box variant="h3" padding="n">{chart.title}</Box>
              <Box variant="small" color="text-body-secondary">{chart.description}</Box>
              <LineChart
                {...chartProps(chart.title)}
                series={visible.some((entry) => entry.type !== "threshold") ? visible : []}
                yDomain={chart.yDomain}
                hideLegend={chart.hideLegend || visible.length < 2}
                i18nStrings={{ ...chartProps(chart.title).i18nStrings, yTickFormatter: chart.yFormatter }}
              />
            </SpaceBetween>
          );
        })}
      </ColumnLayout>
    </Container>
  );
}

function TaskHistory({ tasks }: { tasks: PveTask[] }) {
  const { t } = useTranslation();
  const columns: TableProps.ColumnDefinition<PveTask>[] = [
    { id: "task", header: t("nodeDetail.task"), cell: ({ type, id }) => taskDescription(t, type, id), isRowHeader: true, sortingField: "type" },
    { id: "status", header: t("common.status"), cell: ({ status, endtime }) => <ResourceStatus kind="task" status={endtime || status ? status ?? "unknown" : "running"} /> },
    { id: "user", header: t("nodeDetail.user"), cell: ({ user }) => user, sortingField: "user" },
    { id: "starttime", header: t("nodeDetail.taskList.startTime"), cell: ({ starttime }) => formatTimestamp(starttime), sortingField: "starttime" },
    { id: "duration", header: t("nodeDetail.taskList.duration"), cell: ({ starttime, endtime }) => (endtime ? formatDuration(endtime - starttime, t) : formatDuration(undefined, t)) },
  ];
  const { items, collectionProps, paginationProps } = useCollection(tasks, {
    sorting: { defaultState: { sortingColumn: columns[3], isDescending: true } },
    pagination: { pageSize: 10 },
  });
  return (
    <Table
      {...collectionProps}
      variant="container"
      items={items}
      columnDefinitions={columns}
      trackBy="upid"
      resizableColumns
      enableKeyboardNavigation
      empty={<EmptyState title={t("nodeDetail.noRecentTasks")} description={t("nodeDetail.taskList.emptyDescription")} />}
      header={<Header variant="h2" counter={`(${tasks.length})`} description={t("nodeDetail.taskList.description")}>{t("nodeDetail.taskList.title")}</Header>}
      pagination={<Pagination {...paginationProps} />}
    />
  );
}

function SystemLog({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const syslog = useNodeResource<PveNodeSyslogEntry[]>(nodePath(node, "syslog?start=0&limit=500"), t("nodeDetail.failedToLoadSyslog"), refreshToken);
  const entries = useMemo(() => (Array.isArray(syslog.data) ? syslog.data : []), [syslog.data]);
  const columns: TableProps.ColumnDefinition<PveNodeSyslogEntry>[] = [
    { id: "n", header: t("nodeDetail.lineNumber"), cell: ({ n }) => String(n), isRowHeader: true, width: 90 },
    { id: "t", header: t("nodeDetail.message"), cell: ({ t: message }) => message },
  ];
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(entries, {
    filtering: {
      filteringFunction: ({ n, t: message }, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        return !query || [String(n), message].some((value) => value.toLowerCase().includes(query));
      },
      empty: <EmptyState title={t("nodeDetail.noSyslogEntries")} />,
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    pagination: { pageSize: 25 },
  });
  const counter = filterProps.filteringText ? `(${filteredItemsCount ?? 0}/${entries.length})` : `(${entries.length})`;

  return (
    <SpaceBetween size="s">
      <SectionError header={t("nodeDetail.failedToLoadSyslog")} error={syslog.error} onRetry={() => void syslog.reload()} />
      <Table
        {...collectionProps}
        variant="container"
        items={items}
        columnDefinitions={columns}
        trackBy={(item) => `${item.n}-${item.t}`}
        loading={syslog.loading && !syslog.loaded}
        loadingText={t("nodeDetail.systemLog.loading")}
        contentDensity="compact"
        wrapLines
        resizableColumns
        enableKeyboardNavigation
        header={
          <Header
            variant="h2"
            counter={counter}
            description={t("nodeDetail.systemLog.description")}
            actions={<Button iconName="refresh" ariaLabel={t("nodeDetail.systemLog.refresh")} loading={syslog.loading && syslog.loaded} onClick={() => { actions.setFiltering(""); void syslog.reload(); }} />}
          >
            {t("nodeDetail.systemLog.title")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("nodeDetail.systemLog.findPlaceholder")}
            filteringAriaLabel={t("nodeDetail.systemLog.findPlaceholder")}
            countText={formatMessage(t("nodes.list.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
    </SpaceBetween>
  );
}

/** Monitoring tab: performance charts, recent tasks, and the node's system log. */
export default function MonitoringTab({ node, tasks, refreshToken }: { node: string; tasks: PveTask[]; refreshToken: number }) {
  return (
    <SpaceBetween size="l">
      <PerformanceCharts node={node} refreshToken={refreshToken} />
      <TaskHistory tasks={tasks} />
      <SystemLog node={node} refreshToken={refreshToken} />
    </SpaceBetween>
  );
}
