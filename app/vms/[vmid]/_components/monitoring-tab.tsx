"use client";

import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import LineChart, { type LineChartProps } from "@cloudscape-design/components/line-chart";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { EmptyState, formatMessage } from "@/app/components/collection-states";
import { ResourceStatus } from "@/app/components/resource-status";
import { useTranslation } from "@/app/lib/use-translation";
import type { RrdTimeframe, Translate, VmDetailData, VmRrdPoint, VmTask } from "./types";
import { chartI18n, formatBytes, formatTimestamp, taskTypeLabel } from "./utils";

const TIMEFRAMES: RrdTimeframe[] = ["hour", "day", "week", "month", "year"];

type Series = LineChartProps<Date>["series"][number];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function tickFormatter(timeframe: RrdTimeframe) {
  return (value: Date) => {
    const time = `${pad(value.getHours())}:${pad(value.getMinutes())}`;
    const date = `${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
    if (timeframe === "hour" || timeframe === "day") return time;
    if (timeframe === "year") return `${value.getFullYear()}-${date}`;
    return `${date} ${time}`;
  };
}

/** One line series from an RRD field. Samples without a value (VM not running) are left out. */
function lineSeries(points: VmRrdPoint[], title: string, pick: (point: VmRrdPoint) => number | undefined, valueFormatter: (value: number) => string): Series {
  return {
    title,
    type: "line",
    valueFormatter,
    data: points.flatMap((point) => {
      const value = pick(point);
      return typeof value === "number" && Number.isFinite(value) ? [{ x: new Date(point.time * 1000), y: value }] : [];
    }),
  };
}

function MetricChart({ title, description, series, yDomain, yTickFormatter, timeframe, loading, ariaLabel, t }: {
  title: string;
  description: string;
  series: Series[];
  yDomain?: number[];
  yTickFormatter: (value: number) => string;
  timeframe: RrdTimeframe;
  loading: boolean;
  ariaLabel: string;
  t: Translate;
}) {
  const xValues = series.flatMap((entry) => ("data" in entry ? entry.data.map((point) => point.x.getTime()) : []));
  const hasData = xValues.length > 0;
  const xDomain = hasData ? [new Date(Math.min(...xValues)), new Date(Math.max(...xValues))] : undefined;
  const plotted = series.filter((entry) => !("data" in entry) || entry.data.length > 0);
  return (
    <Container header={<Header variant="h2" description={description}>{title}</Header>}>
      <LineChart
        series={hasData ? plotted : []}
        height={200}
        xScaleType="time"
        xDomain={xDomain}
        yDomain={yDomain}
        hideFilter
        hideLegend={plotted.length < 2}
        statusType={loading ? "loading" : "finished"}
        loadingText={t("vmDetail.monitoring.loading")}
        ariaLabel={ariaLabel}
        i18nStrings={{ ...chartI18n(t), xTickFormatter: tickFormatter(timeframe), yTickFormatter }}
        empty={<EmptyState title={t("vmDetail.monitoring.noData")} description={t("vmDetail.monitoring.noDataDescription")} />}
        noMatch={<EmptyState title={t("vmDetail.monitoring.noData")} />}
      />
    </Container>
  );
}

export default function MonitoringTab({ data, vmName, timeframe, onTimeframeChange, rrdLoading, rrdError }: {
  data: VmDetailData;
  vmName: string;
  timeframe: RrdTimeframe;
  onTimeframeChange: (timeframe: RrdTimeframe) => void;
  rrdLoading: boolean;
  rrdError: string | null;
}) {
  const { t } = useTranslation();
  const points = data.rrd;
  const percent = (value: number) => `${value.toFixed(1)}%`;
  const rate = (value: number) => `${formatBytes(value)}/s`;
  const memoryTotal = [...points].reverse().find((point) => point.maxmem || point.memtotal);
  const memoryLimit = memoryTotal?.maxmem ?? memoryTotal?.memtotal ?? data.status.maxmem;
  const chartLabel = (metric: string) => formatMessage(t("vmDetail.monitoring.chartAriaLabel"), { metric, name: vmName });

  const memorySeries: Series[] = [lineSeries(points, t("vmDetail.monitoring.memoryUsed"), (point) => point.mem ?? point.memused, formatBytes)];
  if (memoryLimit) memorySeries.push({ title: t("vmDetail.monitoring.memoryTotal"), type: "threshold", y: memoryLimit, valueFormatter: formatBytes });

  return (
    <SpaceBetween size="l">
      <Header
        variant="h2"
        description={t("vmDetail.monitoring.description")}
        actions={
          <SegmentedControl
            label={t("vmDetail.monitoring.timeRange")}
            selectedId={timeframe}
            onChange={({ detail }) => onTimeframeChange(detail.selectedId as RrdTimeframe)}
            options={TIMEFRAMES.map((id) => ({ id, text: t(`vmDetail.monitoring.timeframes.${id}`) }))}
          />
        }
      >
        {t("vmDetail.monitoring.title")}
      </Header>
      {rrdError && (
        <Alert type="error" header={t("vmDetail.monitoring.loadError")} action={<Button onClick={() => onTimeframeChange(timeframe)}>{t("common.retry")}</Button>}>
          {rrdError}
        </Alert>
      )}
      <ColumnLayout columns={2}>
        <MetricChart
          t={t}
          timeframe={timeframe}
          loading={rrdLoading}
          title={t("vmDetail.monitoring.cpuTitle")}
          description={t("vmDetail.monitoring.cpuDescription")}
          ariaLabel={chartLabel(t("vmDetail.monitoring.cpuTitle"))}
          series={[lineSeries(points, t("vmDetail.monitoring.cpuSeries"), (point) => (typeof point.cpu === "number" ? point.cpu * 100 : undefined), percent)]}
          yDomain={[0, 100]}
          yTickFormatter={(value) => `${value}%`}
        />
        <MetricChart
          t={t}
          timeframe={timeframe}
          loading={rrdLoading}
          title={t("vmDetail.monitoring.memoryTitle")}
          description={t("vmDetail.monitoring.memoryDescription")}
          ariaLabel={chartLabel(t("vmDetail.monitoring.memoryTitle"))}
          series={memorySeries}
          yTickFormatter={formatBytes}
        />
        <MetricChart
          t={t}
          timeframe={timeframe}
          loading={rrdLoading}
          title={t("vmDetail.monitoring.networkTitle")}
          description={t("vmDetail.monitoring.networkDescription")}
          ariaLabel={chartLabel(t("vmDetail.monitoring.networkTitle"))}
          series={[
            lineSeries(points, t("vmDetail.monitoring.networkIn"), (point) => point.netin, rate),
            lineSeries(points, t("vmDetail.monitoring.networkOut"), (point) => point.netout, rate),
          ]}
          yTickFormatter={rate}
        />
        <MetricChart
          t={t}
          timeframe={timeframe}
          loading={rrdLoading}
          title={t("vmDetail.monitoring.diskTitle")}
          description={t("vmDetail.monitoring.diskDescription")}
          ariaLabel={chartLabel(t("vmDetail.monitoring.diskTitle"))}
          series={[
            lineSeries(points, t("vmDetail.monitoring.diskRead"), (point) => point.diskread, rate),
            lineSeries(points, t("vmDetail.monitoring.diskWrite"), (point) => point.diskwrite, rate),
          ]}
          yTickFormatter={rate}
        />
      </ColumnLayout>
      <TaskHistory tasks={data.tasks} node={data.node} />
    </SpaceBetween>
  );
}

function TaskHistory({ tasks, node }: { tasks: VmTask[]; node: string }) {
  const { t } = useTranslation();
  return (
    <Table
      variant="container"
      trackBy="upid"
      items={tasks}
      columnDefinitions={[
        { id: "starttime", header: t("vmDetail.tasks.startTime"), cell: ({ starttime }) => formatTimestamp(starttime), isRowHeader: true },
        { id: "endtime", header: t("vmDetail.tasks.endTime"), cell: ({ endtime }) => formatTimestamp(endtime) },
        { id: "type", header: t("vmDetail.tasks.task"), cell: ({ type }) => taskTypeLabel(type, t) },
        { id: "user", header: t("vmDetail.tasks.user"), cell: ({ user }) => user },
        { id: "status", header: t("common.status"), cell: ({ status }) => <ResourceStatus kind="task" status={status} /> },
      ]}
      empty={<EmptyState title={t("vmDetail.tasks.empty")} description={formatMessage(t("vmDetail.tasks.emptyDescription"), { node })} />}
      header={
        <Header variant="h2" counter={`(${tasks.length})`} description={formatMessage(t("vmDetail.tasks.description"), { node })}>
          {t("vmDetail.tasks.title")}
        </Header>
      }
    />
  );
}
