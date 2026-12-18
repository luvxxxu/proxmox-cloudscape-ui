"use client";

import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import LineChart, { type LineChartProps } from "@cloudscape-design/components/line-chart";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { EmptyState, formatMessage } from "@/app/components/collection-states";
import { InfoLink } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { useTranslation } from "@/app/lib/use-translation";
import type { PveRrdPoint, PveTask, RrdTimeframe } from "./types";
import { formatBytes, formatTimestamp } from "./utils";
import { taskDescription } from "@/app/lib/task-label";

const TIMEFRAMES: RrdTimeframe[] = ["hour", "day", "week", "month", "year"];
const pad = (value: number) => String(value).padStart(2, "0");

function tickFormatter(timeframe: RrdTimeframe) {
  return (value: Date) => {
    if (timeframe === "hour" || timeframe === "day") return `${pad(value.getHours())}:${pad(value.getMinutes())}`;
    if (timeframe === "year") return `${value.getFullYear()}-${pad(value.getMonth() + 1)}`;
    return `${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  };
}

type Series = Extract<LineChartProps<Date>["series"][number], { type: "line" }>;

/** Points with a value for `pick`; samples from periods without data are skipped. */
function points(rrd: PveRrdPoint[], pick: (point: PveRrdPoint) => number | undefined) {
  return rrd.flatMap((point) => {
    const y = pick(point);
    return y === undefined || y === null || !Number.isFinite(y) ? [] : [{ x: new Date(point.time * 1000), y }];
  });
}

function MetricChart({ title, description, series, timeframe, loading, error, onRetry, yTickFormatter, yDomain, yTitle }: {
  title: string;
  description?: string;
  series: Series[];
  timeframe: RrdTimeframe;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  yTickFormatter: (value: number) => string;
  yDomain?: [number, number];
  yTitle: string;
}) {
  const { t } = useTranslation();
  const hasData = series.some((entry) => entry.data.length > 0);
  const first = series.find((entry) => entry.data.length > 1);
  const xDomain = first ? [first.data[0].x, first.data[first.data.length - 1].x] : undefined;
  return (
    <Container header={<Header variant="h2" description={description}>{title}</Header>}>
      <LineChart
        height={200}
        series={hasData ? series : []}
        xScaleType="time"
        xDomain={xDomain}
        yDomain={yDomain}
        xTitle={t("containerDetail.monitoring.time")}
        yTitle={yTitle}
        xTickFormatter={tickFormatter(timeframe)}
        yTickFormatter={yTickFormatter}
        hideFilter
        hideLegend={series.length <= 1}
        statusType={loading ? "loading" : error ? "error" : "finished"}
        loadingText={t("containerDetail.monitoring.loading")}
        errorText={t("containerDetail.monitoring.loadFailed")}
        recoveryText={t("common.retry")}
        onRecoveryClick={onRetry}
        ariaLabel={title}
        i18nStrings={{
          legendAriaLabel: t("containerDetail.monitoring.legend"),
          detailPopoverDismissAriaLabel: t("containerDetail.monitoring.dismiss"),
          chartAriaRoleDescription: t("containerDetail.monitoring.chartRole"),
          xAxisAriaRoleDescription: t("containerDetail.monitoring.xAxis"),
          yAxisAriaRoleDescription: t("containerDetail.monitoring.yAxis"),
        }}
        empty={<EmptyState title={t("containerDetail.monitoring.noData")} description={t("containerDetail.monitoring.noDataDescription")} />}
        noMatch={<EmptyState title={t("containerDetail.monitoring.noMatch")} description={t("containerDetail.monitoring.noMatchDescription")} />}
      />
    </Container>
  );
}

/** Monitoring tab: performance charts for the chosen time range, then the recent task history. */
export default function MonitoringTab({ rrd, tasks, timeframe, loading, error, onTimeframeChange, onRetry }: {
  rrd: PveRrdPoint[];
  tasks: PveTask[];
  timeframe: RrdTimeframe;
  loading: boolean;
  error: boolean;
  onTimeframeChange: (timeframe: RrdTimeframe) => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const rate = (value: number) => formatMessage(t("containerDetail.monitoring.perSecond"), { value: formatBytes(value) });
  const percent = (value: number) => `${value}%`;
  const memoryLimit = [...rrd].reverse().find((point) => point.maxmem ?? point.memtotal);
  const memoryLimitValue = memoryLimit?.maxmem ?? memoryLimit?.memtotal;
  const common = { timeframe, loading, error, onRetry };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h2"
        description={t("containerDetail.monitoring.performanceDescription")}
        info={<InfoLink helpId="containerDetail.monitoring" />}
        actions={
          <SegmentedControl
            label={t("containerDetail.monitoring.timeRange")}
            selectedId={timeframe}
            onChange={({ detail }) => onTimeframeChange(detail.selectedId as RrdTimeframe)}
            options={TIMEFRAMES.map((id) => ({ id, text: t(`containerDetail.monitoring.${id}`) }))}
          />
        }
      >
        {t("containerDetail.monitoring.performance")}
      </Header>
      <ColumnLayout columns={2}>
        <MetricChart
          {...common}
          title={t("containerDetail.monitoring.cpu")}
          yTitle={t("containerDetail.monitoring.percent")}
          yDomain={[0, 100]}
          yTickFormatter={percent}
          series={[{
            title: t("containerDetail.monitoring.cpuSeries"),
            type: "line",
            data: points(rrd, (point) => point.cpu === undefined ? undefined : Math.round(point.cpu * 1000) / 10),
            valueFormatter: percent,
          }]}
        />
        <MetricChart
          {...common}
          title={t("containerDetail.monitoring.memory")}
          yTitle={t("containerDetail.monitoring.bytes")}
          description={memoryLimitValue ? formatMessage(t("containerDetail.monitoring.memoryLimit"), { value: formatBytes(memoryLimitValue) }) : undefined}
          yDomain={memoryLimitValue ? [0, memoryLimitValue] : undefined}
          yTickFormatter={formatBytes}
          series={[
            { title: t("containerDetail.monitoring.memorySeries"), type: "line", data: points(rrd, (point) => point.mem ?? point.memused), valueFormatter: formatBytes },
          ]}
        />
        <MetricChart
          {...common}
          title={t("containerDetail.monitoring.network")}
          yTitle={t("containerDetail.monitoring.bytesPerSecond")}
          yTickFormatter={rate}
          series={[
            { title: t("containerDetail.monitoring.netIn"), type: "line", data: points(rrd, (point) => point.netin), valueFormatter: rate },
            { title: t("containerDetail.monitoring.netOut"), type: "line", data: points(rrd, (point) => point.netout), valueFormatter: rate },
          ]}
        />
        <MetricChart
          {...common}
          title={t("containerDetail.monitoring.disk")}
          yTitle={t("containerDetail.monitoring.bytesPerSecond")}
          yTickFormatter={rate}
          series={[
            { title: t("containerDetail.monitoring.diskRead"), type: "line", data: points(rrd, (point) => point.diskread), valueFormatter: rate },
            { title: t("containerDetail.monitoring.diskWrite"), type: "line", data: points(rrd, (point) => point.diskwrite), valueFormatter: rate },
          ]}
        />
      </ColumnLayout>
      <Table
        variant="container"
        trackBy="upid"
        items={tasks}
        header={<Header variant="h2" counter={`(${tasks.length})`} description={t("containerDetail.monitoring.tasksDescription")}>{t("containerDetail.monitoring.tasks")}</Header>}
        columnDefinitions={[
          { id: "type", header: t("containerDetail.monitoring.task"), cell: ({ type, id }) => taskDescription(t, type, id), isRowHeader: true },
          { id: "status", header: t("containerDetail.monitoring.status"), cell: ({ status }) => <ResourceStatus kind="task" status={status} /> },
          { id: "starttime", header: t("containerDetail.monitoring.started"), cell: ({ starttime }) => formatTimestamp(starttime) },
          { id: "endtime", header: t("containerDetail.monitoring.ended"), cell: ({ endtime }) => formatTimestamp(endtime) },
          { id: "user", header: t("containerDetail.monitoring.user"), cell: ({ user }) => user || "-" },
        ]}
        empty={<EmptyState title={t("containerDetail.monitoring.noTasks")} description={t("containerDetail.monitoring.noTasksDescription")} />}
      />
    </SpaceBetween>
  );
}
