"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import DateRangePicker, { type DateRangePickerProps } from "@cloudscape-design/components/date-range-picker";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import TextFilter from "@cloudscape-design/components/text-filter";
import { formatMessage } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { requestResource } from "@/app/lib/resource-request";
import { syslogMessage } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import { errorMessage, formatDateTime } from "@/app/cluster/_shared/api";
import { LogViewer, type LogLine } from "@/app/cluster/_shared/log-viewer";

interface NodeSummary {
  node: string;
  status: "online" | "offline" | "unknown";
}

interface SyslogEntry {
  n?: number;
  t?: number | string;
  time?: number | string;
  msg?: string;
  message?: string;
}

const SYSLOG_PAGE_SIZE = 50;
const UNIT_SECONDS: Record<DateRangePickerProps.TimeUnit, number> = {
  second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2592000, year: 31536000,
};

/** Proxmox VE syslog accepts `since` and `until` as "YYYY-MM-DD HH:mm:ss" in server local time. */
function rangeParameters(range: DateRangePickerProps.Value | null): string {
  if (!range) return "";
  const params = new URLSearchParams();
  if (range.type === "relative") {
    params.set("since", formatDateTime(new Date(Date.now() - range.amount * UNIT_SECONDS[range.unit] * 1000)));
  } else {
    params.set("since", formatDateTime(new Date(range.startDate)));
    params.set("until", formatDateTime(new Date(range.endDate)));
  }
  return `&${params.toString()}`;
}

export default function SystemLogPage() {
  const { t } = useTranslation();
  const [nodes, setNodes] = useState<NodeSummary[]>([]);
  const [nodesError, setNodesError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);
  const [range, setRange] = useState<DateRangePickerProps.Value | null>(null);
  const [entries, setEntries] = useState<SyslogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const request = useRef<AbortController | null>(null);
  usePageHelp("logs.syslog");

  const loadNodes = useCallback(async () => {
    try {
      const next = (await requestResource<NodeSummary[]>("/api/proxmox/nodes")) ?? [];
      setNodes(next);
      setSelectedNode((current) => (current && next.some((node) => node.node === current) ? current : next[0]?.node ?? null));
      setNodesError(null);
    } catch (loadError) {
      setNodesError(errorMessage(loadError, t("logs.syslogView.failedToLoadNodes")));
    }
  }, [t]);

  const loadSyslog = useCallback(async (node: string, page: number, nextRange: DateRangePickerProps.Value | null) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const start = (page - 1) * SYSLOG_PAGE_SIZE;
      const data = await requestResource<SyslogEntry[]>(
        `/api/proxmox/nodes/${encodeURIComponent(node)}/syslog?limit=${SYSLOG_PAGE_SIZE}&start=${start}${rangeParameters(nextRange)}`,
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      const next = data ?? [];
      setEntries(next);
      setHasMore(next.length >= SYSLOG_PAGE_SIZE);
      setError(null);
    } catch (loadError) {
      if (controller.signal.aborted) return;
      setEntries([]);
      setHasMore(false);
      setError(errorMessage(loadError, t("logs.failedToLoadSyslog")));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [t]);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void loadNodes();
  }, [loadNodes]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    if (selectedNode) void loadSyslog(selectedNode, pageIndex, range);
  }, [loadSyslog, pageIndex, range, selectedNode]);

  const lines = useMemo<LogLine[]>(() => entries.map((entry, index) => ({
    n: typeof entry.n === "number" ? entry.n : (pageIndex - 1) * SYSLOG_PAGE_SIZE + index + 1,
    text: syslogMessage(entry),
  })), [entries, pageIndex]);

  const { items: visibleLines, filterProps, filteredItemsCount } = useCollection(lines, {
    filtering: {
      filteringFunction: (line, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        return !query || line.text.toLowerCase().includes(query) || String(line.n).includes(query);
      },
    },
  });

  const nodeOptions = useMemo<SelectProps.Option[]>(() => nodes.map((node) => ({
    label: node.node,
    value: node.node,
    description: node.status === "online" ? t("status.online") : node.status === "offline" ? t("status.offline") : t("status.unknown"),
  })), [nodes, t]);

  const relativeOptions = useMemo<DateRangePickerProps.RelativeOption[]>(() => [
    { key: "last-15-minutes", amount: 15, unit: "minute", type: "relative" },
    { key: "last-1-hour", amount: 1, unit: "hour", type: "relative" },
    { key: "last-6-hours", amount: 6, unit: "hour", type: "relative" },
    { key: "last-1-day", amount: 1, unit: "day", type: "relative" },
    { key: "last-7-days", amount: 7, unit: "day", type: "relative" },
  ], []);

  const isValidRange = useCallback((value: DateRangePickerProps.Value | null): DateRangePickerProps.ValidationResult => {
    if (value?.type === "absolute") {
      if (!value.startDate || !value.endDate) return { valid: false, errorMessage: t("logs.syslogView.rangeIncomplete") };
      if (new Date(value.startDate).getTime() > new Date(value.endDate).getTime()) return { valid: false, errorMessage: t("logs.syslogView.rangeOrder") };
    }
    if (value?.type === "relative" && !(value.amount > 0)) return { valid: false, errorMessage: t("logs.syslogView.rangeAmount") };
    return { valid: true };
  }, [t]);

  const filtered = filteredItemsCount ?? lines.length;
  const firstLine = lines[0]?.n;
  const lastLine = lines[lines.length - 1]?.n;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={t("logs.syslogView.pageDescription")}
        info={<InfoLink helpId="logs.syslog" />}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Select
              selectedOption={nodeOptions.find((option) => option.value === selectedNode) ?? null}
              options={nodeOptions}
              inlineLabelText={t("logs.syslogView.node")}
              placeholder={t("logs.chooseNode")}
              empty={t("logs.syslogView.noNodes")}
              onChange={({ detail }) => {
                setSelectedNode(detail.selectedOption.value ?? null);
                setPageIndex(1);
              }}
            />
            <DateRangePicker
              value={range}
              relativeOptions={relativeOptions}
              isValidRange={isValidRange}
              placeholder={t("logs.syslogView.rangePlaceholder")}
              ariaLabel={t("logs.syslogView.rangeLabel")}
              expandToViewport
              onChange={({ detail }) => {
                setRange(detail.value);
                setPageIndex(1);
              }}
            />
            <Button
              iconName="refresh"
              ariaLabel={t("logs.syslogView.refreshLabel")}
              loading={loading}
              disabled={!selectedNode}
              onClick={() => { if (selectedNode) void loadSyslog(selectedNode, pageIndex, range); }}
            />
          </SpaceBetween>
        }
      >
        {t("logs.syslogView.pageTitle")}
      </Header>

      {nodesError ? (
        <Alert type="error" header={t("logs.syslogView.failedToLoadNodes")} action={<Button onClick={() => void loadNodes()}>{t("common.retry")}</Button>}>
          {nodesError}
        </Alert>
      ) : null}
      {error ? (
        <Alert
          type="error"
          header={t("logs.failedToLoadSyslog")}
          action={selectedNode ? <Button onClick={() => void loadSyslog(selectedNode, pageIndex, range)}>{t("common.retry")}</Button> : undefined}
        >
          {error}
        </Alert>
      ) : null}

      <Container
        header={
          <Header
            variant="h2"
            description={selectedNode && lines.length && firstLine !== undefined && lastLine !== undefined
              ? formatMessage(t("logs.syslogView.linesShown"), { first: firstLine, last: lastLine, node: selectedNode })
              : undefined}
            actions={selectedNode ? (
              <Pagination
                currentPageIndex={pageIndex}
                pagesCount={Math.max(pageIndex + (hasMore ? 1 : 0), 1)}
                openEnd={hasMore}
                disabled={loading}
                onChange={({ detail }) => setPageIndex(detail.currentPageIndex)}
              />
            ) : undefined}
          >
            {t("logs.syslogView.entries")}
          </Header>
        }
      >
        <SpaceBetween size="m">
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("logs.syslogView.findLines")}
            filteringAriaLabel={t("logs.syslogView.findLines")}
            filteringClearAriaLabel={t("common.clearFilter")}
            countText={formatMessage(t(filtered === 1 ? "cluster.table.match" : "cluster.table.matches"), { count: filtered })}
            disabled={!lines.length}
          />
          <LogViewer
            lines={visibleLines}
            loading={loading && !lines.length}
            loadingText={t("logs.loadingSystemLog")}
            ariaLabel={t("logs.syslogView.pageTitle")}
            empty={!selectedNode ? t("logs.selectNodeForSyslog") : filterProps.filteringText ? t("logs.noSyslogMatch") : t("logs.noSyslogEntries")}
          />
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
