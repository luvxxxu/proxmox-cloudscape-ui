"use client";

import Badge from "@cloudscape-design/components/badge";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { EMPTY_VALUE, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { ResourceStatus } from "@/app/components/resource-status";
import { useTranslation } from "@/app/lib/use-translation";
import type { ContainerDetailData, PveContainerInterface } from "./types";
import { configString, formatBytes, formatMiB, formatUptime, getIpAddresses, isEnabled, splitTags } from "./utils";

function capitalize(value: string) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** The "Details" summary container: the key facts that stay visible above every tab. */
export default function DetailsSummary({ data, reportedInterfaces }: { data: ContainerDetailData; reportedInterfaces: PveContainerInterface[] | null }) {
  const { t } = useTranslation();
  const { resource, config } = data;
  const running = resource.status === "running";
  const template = resource.template === 1 || isEnabled(config.template);
  const cores = resource.maxcpu ?? (configString(config.cores) || null);
  const usage = ((resource.cpu ?? 0) * 100).toFixed(1);
  const memory = running && resource.maxmem
    ? formatMessage(t("containerDetail.details.usedOf"), { used: formatBytes(resource.mem ?? 0), total: formatBytes(resource.maxmem) })
    : resource.maxmem ? formatBytes(resource.maxmem) : formatMiB(config.memory);
  const rootDisk = resource.maxdisk
    ? (resource.disk ? formatMessage(t("containerDetail.details.usedOf"), { used: formatBytes(resource.disk), total: formatBytes(resource.maxdisk) }) : formatBytes(resource.maxdisk))
    : EMPTY_VALUE;
  const ipAddresses = getIpAddresses(config, reportedInterfaces, t("containerDetail.details.dhcp"));
  const tags = splitTags(configString(config.tags) || resource.tags || "");
  const ostype = configString(config.ostype);
  const arch = configString(config.arch);
  const notes = configString(config.description).trim();
  const copyLabels = { copySuccessText: t("containerDetail.copied"), copyErrorText: t("containerDetail.copyFailed") };

  return (
    <Container header={<Header variant="h2">{t("containerDetail.details.title")}</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: t("containerDetail.details.status"),
            value: <ResourceStatus kind="guest" status={resource.status} label={template ? t("containerDetail.details.template") : undefined} />,
          },
          { label: t("containerDetail.details.node"), value: resource.node },
          {
            label: t("containerDetail.details.ctid"),
            value: <CopyToClipboard variant="inline" textToCopy={String(resource.vmid ?? "")} copyButtonAriaLabel={t("containerDetail.details.copyCtid")} {...copyLabels} />,
          },
          { label: t("containerDetail.details.uptime"), value: running && resource.uptime ? formatUptime(resource.uptime, t) : EMPTY_VALUE },
          {
            label: t("containerDetail.details.cpu"),
            value: cores === null
              ? EMPTY_VALUE
              : formatMessage(t(`containerDetail.details.${running ? "cpuRunning" : "cpuStopped"}${Number(cores) === 1 ? "One" : ""}`), { cores, usage }),
          },
          { label: t("containerDetail.details.memory"), value: memory },
          { label: t("containerDetail.details.swap"), value: formatMiB(config.swap) },
          { label: t("containerDetail.details.rootDisk"), value: rootDisk },
          {
            label: t("containerDetail.details.ipAddresses"),
            value: ipAddresses.length === 0
              ? EMPTY_VALUE
              : (
                <SpaceBetween size="xxs">
                  {ipAddresses.map((address) => address === t("containerDetail.details.dhcp")
                    ? <span key={address}>{address}</span>
                    : <CopyToClipboard key={address} variant="inline" textToCopy={address} copyButtonAriaLabel={t("containerDetail.details.copyIp")} {...copyLabels} />)}
                </SpaceBetween>
              ),
          },
          { label: t("containerDetail.details.osType"), value: ostype ? (arch ? `${ostype} (${arch})` : ostype) : EMPTY_VALUE },
          { label: t("containerDetail.details.unprivileged"), value: isEnabled(config.unprivileged) ? t("containerDetail.yes") : t("containerDetail.no") },
          { label: t("containerDetail.details.haState"), value: valueOrDash(capitalize(resource.hastate ?? "")) },
          {
            label: t("containerDetail.details.tags"),
            value: tags.length
              ? <SpaceBetween direction="horizontal" size="xxs">{tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}</SpaceBetween>
              : EMPTY_VALUE,
          },
          { label: t("containerDetail.details.notes"), value: notes ? <span style={{ whiteSpace: "pre-wrap" }}>{notes}</span> : EMPTY_VALUE },
        ]}
      />
    </Container>
  );
}
