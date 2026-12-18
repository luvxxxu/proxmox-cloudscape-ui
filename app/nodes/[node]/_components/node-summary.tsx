"use client";

import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs, { type KeyValuePairsProps } from "@cloudscape-design/components/key-value-pairs";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { EMPTY_VALUE, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { ResourceStatus } from "@/app/components/resource-status";
import { useTranslation } from "@/app/lib/use-translation";
import { formatFraction, formatUptime, formatUsage, proxmoxVersion, usagePercent } from "../../_components/format";
import type { NodeResource } from "./shared";
import { SubscriptionStatus } from "./subscription-status";
import type { PveNodeStatus, PveNodeSubscription } from "./types";

function Usage({ used, total, label }: { used?: number; total?: number; label: string }) {
  const { t } = useTranslation();
  const percent = usagePercent(used, total);
  if (percent === undefined) return <>{EMPTY_VALUE}</>;
  return <ProgressBar value={percent} additionalInfo={formatUsage(used, total, t)} ariaLabel={label} />;
}

export function loadAverage(value: PveNodeStatus["loadavg"]): string {
  if (value === undefined || value === null || value === "") return EMPTY_VALUE;
  if (Array.isArray(value)) return value.map((entry) => Number(entry).toFixed(2)).join(", ");
  return String(value);
}

export function kernelLabel(status: PveNodeStatus): string | undefined {
  const current = status["current-kernel"];
  if (current?.release) return [current.sysname, current.release].filter(Boolean).join(" ");
  return status.kversion;
}

/** The always-visible "Details" container at the top of the node details page. */
export default function NodeSummary({ status, subscription }: { status: PveNodeStatus; subscription: NodeResource<PveNodeSubscription> }) {
  const { t } = useTranslation();
  const cpu = status.cpuinfo;
  const bootInfo = status["boot-info"];
  const bootMode = bootInfo?.mode
    ? bootInfo.mode.toLowerCase() === "efi"
      ? t(bootInfo.secureboot ? "nodeDetail.overview.bootEfiSecure" : "nodeDetail.overview.bootEfi")
      : bootInfo.mode.toLowerCase() === "legacy-bios" ? t("nodeDetail.overview.bootLegacy") : bootInfo.mode
    : undefined;
  const sockets = cpu?.sockets;
  const cpuCount = cpu?.cpus !== undefined
    ? sockets
      ? formatMessage(t(sockets === 1 ? "nodeDetail.overview.cpusOneSocket" : "nodeDetail.overview.cpusSockets"), { cpus: cpu.cpus, sockets })
      : String(cpu.cpus)
    : undefined;
  const subscriptionData = subscription.data && !Array.isArray(subscription.data) ? subscription.data : undefined;

  const items: KeyValuePairsProps.Item[] = [
    {
      type: "group",
      title: t("nodeDetail.overview.general"),
      items: [
        { label: t("common.status"), value: <ResourceStatus kind="node" status={status.status ?? "online"} /> },
        { label: t("common.uptime"), value: formatUptime(status.uptime, t) },
        { label: t("nodeDetail.overview.version"), value: valueOrDash(proxmoxVersion(status.pveversion)) },
        {
          label: t("nodeDetail.overview.subscription"),
          value: subscription.loading && !subscription.loaded
            ? <StatusIndicator type="loading">{t("common.loading")}</StatusIndicator>
            : subscription.error ? EMPTY_VALUE : <SubscriptionStatus status={subscriptionData?.status} />,
        },
      ],
    },
    {
      type: "group",
      title: t("nodeDetail.overview.processor"),
      items: [
        { label: t("nodeDetail.cpuUsage"), value: status.cpu !== undefined ? <ProgressBar value={status.cpu * 100} ariaLabel={t("nodeDetail.cpuUsage")} /> : EMPTY_VALUE },
        { label: t("nodeDetail.cpuModel"), value: valueOrDash(cpu?.model) },
        { label: t("nodeDetail.overview.cpus"), value: valueOrDash(cpuCount) },
        { label: t("nodeDetail.overview.ioDelay"), value: formatFraction(status.wait) },
      ],
    },
    {
      type: "group",
      title: t("nodeDetail.overview.memoryAndStorage"),
      items: [
        { label: t("nodeDetail.overview.memoryUsage"), value: <Usage used={status.memory?.used} total={status.memory?.total} label={t("nodeDetail.overview.memoryUsage")} /> },
        { label: t("nodeDetail.overview.swapUsage"), value: <Usage used={status.swap?.used} total={status.swap?.total} label={t("nodeDetail.overview.swapUsage")} /> },
        { label: t("nodeDetail.overview.rootFs"), value: <Usage used={status.rootfs?.used} total={status.rootfs?.total} label={t("nodeDetail.overview.rootFs")} /> },
      ],
    },
    {
      type: "group",
      title: t("nodeDetail.overview.system"),
      items: [
        { label: t("nodeDetail.overview.loadAverage"), value: loadAverage(status.loadavg) },
        { label: t("nodeDetail.kernelVersion"), value: valueOrDash(kernelLabel(status)) },
        { label: t("nodeDetail.bootMode"), value: valueOrDash(bootMode) },
      ],
    },
  ];

  return (
    <Container header={<Header variant="h2">{t("nodeDetail.overview.details")}</Header>}>
      <KeyValuePairs columns={4} items={items} />
    </Container>
  );
}
