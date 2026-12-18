"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Tabs from "@cloudscape-design/components/tabs";
import { formatMessage } from "@/app/components/collection-states";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import { isValidVmid } from "@/app/lib/resource-api";
import { useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import BackupsTab from "./_components/backups-tab";
import ContainerActions from "./_components/container-actions";
import DetailsSummary from "./_components/details-summary";
import FirewallTab from "./_components/firewall-tab";
import MonitoringTab from "./_components/monitoring-tab";
import NetworkTab from "./_components/network-tab";
import OptionsTab from "./_components/options-tab";
import ResourcesTab from "./_components/resources-tab";
import SnapshotsTab from "./_components/snapshots-tab";
import type { ContainerDetailData, PveContainerConfig, PveContainerInterface, PveResource, PveRrdPoint, PveSnapshot, PveTask, RrdTimeframe } from "./_components/types";
import { configString, containerPath, errorText, fetchProxmox } from "./_components/utils";

export default function ContainerDetailPage(props: { params: Promise<{ ctid: string }> }) {
  const { ctid } = use(props.params);
  return <ContainerDetails key={ctid} ctid={ctid} />;
}

function ContainerDetails({ ctid }: { ctid: string }) {
  const { t } = useTranslation();
  const vmid = Number(ctid);
  const [activeTabId, setActiveTabId] = useState("monitoring");
  const [data, setData] = useState<ContainerDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reportedInterfaces, setReportedInterfaces] = useState<PveContainerInterface[] | null>(null);
  const [timeframe, setTimeframe] = useState<RrdTimeframe>("hour");
  const [rrdLoading, setRrdLoading] = useState(false);
  const [rrdError, setRrdError] = useState(false);
  const timeframeRef = useRef<RrdTimeframe>("hour");
  const detailRequest = useRef<AbortController | null>(null);
  const rrdRequest = useRef<AbortController | null>(null);

  const loadContainer = useCallback(async () => {
    if (!isValidVmid(ctid)) {
      setLoadError(t("containerDetail.invalidId"));
      setLoading(false);
      return;
    }

    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    const { signal } = controller;
    try {
      setLoading(true);
      const resources = await fetchProxmox<PveResource[]>("/api/proxmox/cluster/resources?type=vm", { signal });
      const resource = (resources ?? []).find((item) => item.vmid === vmid && item.type === "lxc");
      if (!resource?.node) throw new Error(formatMessage(t("containerDetail.notFound"), { id: vmid }));

      const base = containerPath(resource.node, vmid);
      const [config, snapshots, tasks, rrd] = await Promise.all([
        fetchProxmox<PveContainerConfig>(`${base}/config`, { signal }),
        fetchProxmox<PveSnapshot[]>(`${base}/snapshot`, { signal }),
        fetchProxmox<PveTask[]>(`/api/proxmox/nodes/${encodeURIComponent(resource.node)}/tasks?vmid=${vmid}&limit=20`, { signal }),
        fetchProxmox<PveRrdPoint[]>(`${base}/rrddata?timeframe=${timeframeRef.current}&cf=AVERAGE`, { signal }),
      ]);
      if (signal.aborted) return;
      setData({ resource, config: config ?? {}, snapshots: snapshots ?? [], tasks: tasks ?? [], rrd: rrd ?? [] });
      setRrdError(false);
      setLoadError(null);

      // Addresses reported by the running container; the configured addresses are the fallback.
      if (resource.status === "running") {
        fetchProxmox<PveContainerInterface[]>(`${base}/interfaces`, { signal })
          .then((reported) => { if (!signal.aborted) setReportedInterfaces(Array.isArray(reported) ? reported : null); })
          .catch(() => { if (!signal.aborted) setReportedInterfaces(null); });
      } else {
        setReportedInterfaces(null);
      }
    } catch (fetchError) {
      if (signal.aborted) return;
      setLoadError(errorText(fetchError, t("containerDetail.loadFailed")));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [ctid, t, vmid]);

  useResourceTaskRefresh(loadContainer);

  useEffect(() => {
    // Start an external request; loading state belongs to its asynchronous lifecycle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadContainer();
    return () => {
      detailRequest.current?.abort();
      rrdRequest.current?.abort();
    };
  }, [loadContainer]);

  const node = data?.resource.node ?? null;
  const loadMetrics = useCallback(async (next: RrdTimeframe) => {
    timeframeRef.current = next;
    setTimeframe(next);
    if (!node) return;
    rrdRequest.current?.abort();
    const controller = new AbortController();
    rrdRequest.current = controller;
    try {
      setRrdLoading(true);
      setRrdError(false);
      const rrd = await fetchProxmox<PveRrdPoint[]>(`${containerPath(node, vmid)}/rrddata?timeframe=${next}&cf=AVERAGE`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setData((current) => (current && current.resource.node === node ? { ...current, rrd: rrd ?? [] } : current));
    } catch {
      if (!controller.signal.aborted) setRrdError(true);
    } finally {
      if (!controller.signal.aborted) setRrdLoading(false);
    }
  }, [node, vmid]);

  const title = data ? (data.resource.name || configString(data.config.hostname) || String(vmid)) : null;
  usePageBreadcrumbs(title ? [
    { text: "Proxmox VE", href: "/" },
    { text: t("nav.containers"), href: "/containers" },
    { text: title, href: `/containers/${vmid}` },
  ] : null);
  usePageHelp("containerDetail.overview");

  const info = <InfoLink helpId="containerDetail.overview" />;
  const retry = <Button onClick={() => void loadContainer()}>{t("common.retry")}</Button>;

  if (!isValidVmid(ctid)) {
    return (
      <SpaceBetween size="l">
        <Header variant="h1" info={info}>{ctid}</Header>
        <Alert type="error" header={t("containerDetail.invalidId")}>{t("containerDetail.invalidIdDescription")}</Alert>
      </SpaceBetween>
    );
  }

  if (!data || !title) {
    return (
      <SpaceBetween size="l">
        <Header variant="h1" info={info}>{ctid}</Header>
        {loading || !loadError ? (
          <Box textAlign="center" padding="xxl">
            <StatusIndicator type="loading">{t("containerDetail.loading")}</StatusIndicator>
          </Box>
        ) : (
          <Alert type="error" header={t("containerDetail.loadFailed")} action={retry}>{loadError}</Alert>
        )}
      </SpaceBetween>
    );
  }

  const { resource, config, snapshots, tasks, rrd } = data;
  const scope = { node: resource.node, vmid, name: title };
  const reload = loadContainer;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={formatMessage(t("containerDetail.description"), { id: vmid, node: resource.node })}
        info={info}
        actions={<ContainerActions data={data} scope={scope} reloading={loading} reload={reload} />}
      >
        {title}
      </Header>
      {loadError ? <Alert type="error" header={t("containerDetail.loadFailed")} action={retry}>{loadError}</Alert> : null}
      <DetailsSummary data={data} reportedInterfaces={reportedInterfaces} />
      <Tabs
        activeTabId={activeTabId}
        onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
        tabs={[
          {
            id: "monitoring",
            label: t("containerDetail.tabs.monitoring"),
            content: (
              <MonitoringTab
                rrd={rrd}
                tasks={tasks}
                timeframe={timeframe}
                loading={rrdLoading}
                error={rrdError}
                onTimeframeChange={(next) => void loadMetrics(next)}
                onRetry={() => void loadMetrics(timeframeRef.current)}
              />
            ),
          },
          { id: "resources", label: t("containerDetail.tabs.resources"), content: <ResourcesTab key={resource.node} scope={scope} config={config} reload={reload} /> },
          {
            id: "network",
            label: t("containerDetail.tabs.network"),
            contentRenderStrategy: "lazy",
            content: <NetworkTab key={resource.node} scope={scope} config={config} active={activeTabId === "network"} reload={reload} />,
          },
          { id: "options", label: t("containerDetail.tabs.options"), content: <OptionsTab key={resource.node} scope={scope} config={config} reload={reload} /> },
          { id: "snapshots", label: t("containerDetail.tabs.snapshots"), content: <SnapshotsTab key={resource.node} scope={scope} snapshots={snapshots} reload={reload} /> },
          {
            id: "backups",
            label: t("containerDetail.tabs.backups"),
            contentRenderStrategy: "lazy",
            content: <BackupsTab key={resource.node} scope={scope} active={activeTabId === "backups"} />,
          },
          {
            id: "firewall",
            label: t("containerDetail.tabs.firewall"),
            contentRenderStrategy: "lazy",
            content: <FirewallTab key={resource.node} scope={scope} active={activeTabId === "firewall"} />,
          },
        ]}
      />
    </SpaceBetween>
  );
}
