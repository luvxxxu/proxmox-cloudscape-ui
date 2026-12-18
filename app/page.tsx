"use client";

import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button, { type ButtonProps } from "@cloudscape-design/components/button";
import ContentLayout from "@cloudscape-design/components/content-layout";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { useTranslation } from "@/app/lib/use-translation";
import { useDashboardData } from "@/app/lib/dashboard-data";
import { summarizeStorage, topGuests } from "@/app/_dashboard/derive";
import { useRecentTasks } from "@/app/_dashboard/use-recent-tasks";
import {
  AdditionalResourcesItem,
  ITEM_ROWS,
  NodeUtilizationItem,
  OverviewItem,
  RecentTasksItem,
  StorageUsageItem,
  TopGuestsItem,
  UtilizationHistoryItem,
} from "@/app/_dashboard/items";

/** Two items side by side on wide screens, stacked on narrow screens. */
const HALF_AND_HALF = [{ colspan: { default: 12, s: 6 } }, { colspan: { default: 12, s: 6 } }];

/**
 * Service dashboard (static layout): page actions and the service overview first, then service data
 * (utilization, storage, guests, tasks), then additional resources. The dashboard has no help panel topic.
 */
export default function DashboardPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data, error, loading, refresh, rrdTimeframe, setRrdTimeframe } = useDashboardData();
  const recentTasks = useRecentTasks(data);

  const navigate: ButtonProps["onFollow"] = (event) => {
    event.preventDefault();
    if (event.detail.href) router.push(event.detail.href);
  };

  const header = (
    <Header
      variant="h1"
      description={t("dashboard.description")}
      actions={
        <SpaceBetween direction="horizontal" size="xs">
          <Button iconName="refresh" ariaLabel={t("dashboard.refreshAriaLabel")} loading={loading && !!data} onClick={refresh} />
          <Button href="/containers/create" onFollow={navigate}>{t("dashboard.createContainer")}</Button>
          <Button variant="primary" href="/vms/create" onFollow={navigate}>{t("dashboard.createVm")}</Button>
        </SpaceBetween>
      }
    >
      {t("dashboard.title")}
    </Header>
  );

  if (!data) {
    return (
      <ContentLayout header={header}>
        {error && !loading ? (
          <Alert type="error" header={t("dashboard.loadError")} action={<Button onClick={refresh}>{t("common.retry")}</Button>}>
            {error}
          </Alert>
        ) : (
          <Box textAlign="center" padding={{ vertical: "xxxl" }}>
            <StatusIndicator type="loading">{t("dashboard.loading")}</StatusIndicator>
          </Box>
        )}
      </ContentLayout>
    );
  }

  const { nodes, resources, rrd, rrdUnavailable } = data;
  const vms = resources.filter((resource) => resource.type === "qemu" && !resource.template);
  const containers = resources.filter((resource) => resource.type === "lxc" && !resource.template);
  const storages = summarizeStorage(resources);

  return (
    <ContentLayout header={header}>
      <SpaceBetween size="l">
        {error && <Alert type="warning" header={t("dashboard.refreshErrorHeader")}>{t("dashboard.staleData")} {error}</Alert>}
        <OverviewItem nodes={nodes} vms={vms} containers={containers} storages={storages} />
        <Grid gridDefinition={HALF_AND_HALF}>
          <NodeUtilizationItem nodes={nodes} />
          <StorageUsageItem storages={storages} />
        </Grid>
        <UtilizationHistoryItem
          rrd={rrd}
          timeframe={rrdTimeframe}
          onTimeframeChange={setRrdTimeframe}
          loading={loading}
          unavailableNodes={rrdUnavailable}
        />
        <Grid gridDefinition={HALF_AND_HALF}>
          <TopGuestsItem guests={topGuests(resources, ITEM_ROWS)} />
          <RecentTasksItem {...recentTasks} />
        </Grid>
        <AdditionalResourcesItem />
      </SpaceBetween>
    </ContentLayout>
  );
}
