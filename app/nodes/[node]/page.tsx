"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Tabs, { type TabsProps } from "@cloudscape-design/components/tabs";
import { formatMessage } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { requestResource, useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { formatUptime, proxmoxVersion } from "../_components/format";
import NodePowerModal, { type NodePowerAction } from "../_components/node-power-modal";
import FirewallTab from "./_components/firewall-tab";
import HardwareTab from "./_components/hardware-tab";
import MonitoringTab from "./_components/monitoring-tab";
import { NetworkTab, StorageTab } from "./_components/network-storage-tabs";
import NodeSummary from "./_components/node-summary";
import { nodePath, useNodeResource } from "./_components/shared";
import SystemTab from "./_components/system-tab";
import type { NodeDetailData, PveNetwork, PveNodeStatus, PveNodeSubscription, PveStorage, PveTask } from "./_components/types";
import UpdatesTab from "./_components/updates-tab";

export default function NodeDetailPage() {
  const params = useParams<{ node: string }>();
  const node = Array.isArray(params.node) ? params.node[0] : params.node;
  // A new node remounts the page so tab data, selections, and open editors never leak between nodes.
  return <NodeDetails key={node} node={node} />;
}

function NodeDetails({ node }: { node: string }) {
  const { t } = useTranslation();
  usePageHelp("nodeDetail.overview");
  const [activeTabId, setActiveTabId] = useState("monitoring");
  const [data, setData] = useState<NodeDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [powerAction, setPowerAction] = useState<NodePowerAction | null>(null);
  const detailRequest = useRef<AbortController | null>(null);

  const loadNode = useCallback(async () => {
    if (!node) return;
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    try {
      setLoading(true);
      const [status, network, storage, tasks] = await Promise.all([
        requestResource<PveNodeStatus>(nodePath(node, "status"), { signal: controller.signal }),
        requestResource<PveNetwork[]>(nodePath(node, "network"), { signal: controller.signal }),
        requestResource<PveStorage[]>(nodePath(node, "storage"), { signal: controller.signal }),
        requestResource<PveTask[]>(nodePath(node, "tasks?limit=50"), { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;
      setData({
        status: status ?? {},
        network: Array.isArray(network) ? network : [],
        storage: Array.isArray(storage) ? storage : [],
        tasks: Array.isArray(tasks) ? tasks : [],
      });
      setError(null);
    } catch (fetchError) {
      if (controller.signal.aborted) return;
      setError(fetchError instanceof Error ? fetchError.message : t("nodeDetail.failedToLoad"));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [node, t]);

  useResourceTaskRefresh(loadNode);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadNode();
    return () => detailRequest.current?.abort();
  }, [loadNode]);

  // Loaded with the summary because the Details container shows the subscription status.
  const subscription = useNodeResource<PveNodeSubscription>(nodePath(node, "subscription"), t("nodeDetail.failedToLoadSubscription"), refreshToken);

  const refreshAll = () => {
    void loadNode();
    setRefreshToken((value) => value + 1);
  };

  if (!node) {
    return (
      <SpaceBetween size="l">
        <Header variant="h1">{t("nodeDetail.invalidNode")}</Header>
        <Alert type="error" header={t("nodeDetail.invalidNode")}>{t("nodeDetail.nodeMissing")}</Alert>
      </SpaceBetween>
    );
  }

  const status = data?.status;
  const version = proxmoxVersion(status?.pveversion);
  const description = status
    ? version
      ? formatMessage(t("nodeDetail.page.description"), { version, uptime: formatUptime(status.uptime, t) })
      : formatMessage(t("nodeDetail.page.descriptionUptime"), { uptime: formatUptime(status.uptime, t) })
    : undefined;

  const header = (
    <Header
      variant="h1"
      description={description}
      info={<InfoLink helpId="nodeDetail.overview" />}
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button iconName="refresh" ariaLabel={t("nodeDetail.page.refresh")} loading={loading && !!data} disabled={!data && loading} onClick={refreshAll} />
          <Button
            href={`/nodes/${encodeURIComponent(node)}/shell`}
            target="_blank"
            external
            i18nStrings={{ externalIconAriaLabel: t("common.opensInNewTab") }}
            disabled={!data}
          >
            {t("nodeDetail.shell")}
          </Button>
          <ButtonDropdown
            disabled={!data}
            items={[
              { id: "reboot", text: t("nodes.power.reboot") },
              { id: "shutdown", text: t("nodes.power.shutdown") },
            ]}
            onItemClick={({ detail }) => setPowerAction(detail.id === "shutdown" ? "shutdown" : "reboot")}
          >
            {t("nodeDetail.page.nodeState")}
          </ButtonDropdown>
        </SpaceBetween>
      }
    >
      {node}
    </Header>
  );

  const loadError = error ? (
    <Alert
      type="error"
      header={t("nodeDetail.failedToLoad")}
      action={<Button onClick={() => void loadNode()}>{t("common.retry")}</Button>}
    >
      {error}
    </Alert>
  ) : null;

  if (!data) {
    return (
      <SpaceBetween size="l">
        {header}
        {loadError}
        {loading && (
          <Container header={<Header variant="h2">{t("nodeDetail.overview.details")}</Header>}>
            <StatusIndicator type="loading">{t("nodeDetail.page.loading")}</StatusIndicator>
          </Container>
        )}
      </SpaceBetween>
    );
  }

  const tabs: TabsProps.Tab[] = [
    { id: "monitoring", label: t("nodeDetail.tabs.monitoring"), content: <MonitoringTab node={node} tasks={data.tasks} refreshToken={refreshToken} /> },
    { id: "system", label: t("nodeDetail.tabs.system"), content: <SystemTab node={node} refreshToken={refreshToken} /> },
    { id: "network", label: t("nodeDetail.tabs.network"), content: <NetworkTab interfaces={data.network} /> },
    { id: "storage", label: t("nodeDetail.tabs.storage"), content: <StorageTab storages={data.storage} /> },
    { id: "hardware", label: t("nodeDetail.tabs.hardware"), content: <HardwareTab node={node} refreshToken={refreshToken} /> },
    { id: "updates", label: t("nodeDetail.tabs.updates"), content: <UpdatesTab node={node} refreshToken={refreshToken} subscription={subscription} /> },
    { id: "firewall", label: t("nodeDetail.tabs.firewall"), content: <FirewallTab node={node} refreshToken={refreshToken} /> },
  ].map((tab) => ({ ...tab, contentRenderStrategy: "lazy" as const }));

  return (
    <SpaceBetween size="l">
      {header}
      {loadError}
      <NodeSummary status={data.status} subscription={subscription} />
      <Tabs
        tabs={tabs}
        activeTabId={activeTabId}
        onChange={({ detail }) => setActiveTabId(detail.activeTabId)}
        ariaLabel={formatMessage(t("nodeDetail.page.tabsLabel"), { node })}
      />
      <NodePowerModal
        key={powerAction ?? "none"}
        target={powerAction ? { action: powerAction, node } : null}
        onDismiss={() => setPowerAction(null)}
        onDone={loadNode}
      />
    </SpaceBetween>
  );
}
