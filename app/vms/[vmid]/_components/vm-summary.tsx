"use client";

import { useEffect, useState, type ReactNode } from "react";
import Badge from "@cloudscape-design/components/badge";
import Box from "@cloudscape-design/components/box";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Link from "@cloudscape-design/components/link";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import AppLink from "@/app/components/app-link";
import { EMPTY_VALUE, formatMessage } from "@/app/components/collection-states";
import { ResourceStatus } from "@/app/components/resource-status";
import { readPropertyValue } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import type { VmDetailData } from "./types";
import { cpuTopology, extractIpAddresses, fetchProxmox, formatBytes, formatDiskSize, formatDuration, getBootDisk, getConfigStringValue, guestPath, haStateLabel, isEnabled, osTypeLabel, parseTags } from "./utils";
import { guestState } from "./vm-state";

const NOTES_PREVIEW_LENGTH = 120;

/** Guest agent addresses, refreshed whenever the VM summary reloads. Errors (agent not running) show as empty. */
function useGuestIpAddresses(node: string, vmid: number, enabled: boolean, data: VmDetailData) {
  const [result, setResult] = useState<{ node: string; addresses: string[] } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetchProxmox<unknown>(guestPath(node, vmid, "/agent/network-get-interfaces"), { signal: controller.signal })
      .then((payload) => { if (!controller.signal.aborted) setResult({ node, addresses: extractIpAddresses(payload) }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ node, addresses: [] }); });
    return () => controller.abort();
  }, [enabled, node, vmid, data]);
  return result?.node === node ? result.addresses : null;
}

function NotesValue({ text }: { text: string }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const notes = text.trim();
  if (!notes) return <>{EMPTY_VALUE}</>;
  const firstLine = notes.split("\n")[0];
  const long = notes.length > NOTES_PREVIEW_LENGTH || firstLine !== notes;
  const shown = !long || expanded ? notes : firstLine.slice(0, NOTES_PREVIEW_LENGTH);
  return (
    <SpaceBetween size="xxs">
      <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{shown}</span>
      {long && (
        <Link variant="secondary" onFollow={(event) => { event.preventDefault(); setExpanded((value) => !value); }}>
          {expanded ? t("vmDetail.details.showLess") : t("vmDetail.details.showMore")}
        </Link>
      )}
    </SpaceBetween>
  );
}

export default function VmSummary({ data, vmid }: { data: VmDetailData; vmid: number }) {
  const { t } = useTranslation();
  const { config, status } = data;
  const state = guestState(data);
  const agentEnabled = isEnabled(readPropertyValue(config.agent, "enabled"));
  const addresses = useGuestIpAddresses(data.node, vmid, state.active && agentEnabled, data);

  const cores = Number(config.cores ?? 1) || 1;
  const sockets = Number(config.sockets ?? 1) || 1;
  const vcpus = Number(config.vcpus ?? 0) || status.cpus || cores * sockets;
  const cpuSummary = cpuTopology(vcpus, sockets, cores, t);
  const configuredMemory = Number(readPropertyValue(config.memory, "current")) * 1024 * 1024;
  const maxMemory = status.maxmem || (Number.isFinite(configuredMemory) && configuredMemory > 0 ? configuredMemory : undefined);
  const bootDisk = getBootDisk(config);
  const tags = parseTags(config.tags);
  const lock = status.lock || getConfigStringValue(config.lock);

  const cpuValue = state.active ? (
    <ProgressBar
      value={Math.round((status.cpu ?? 0) * 1000) / 10}
      additionalInfo={cpuSummary}
      ariaLabel={t("vmDetail.details.cpuUsage")}
    />
  ) : cpuSummary;

  const memoryValue = state.active && maxMemory ? (
    <ProgressBar
      value={Math.round(((status.mem ?? 0) / maxMemory) * 1000) / 10}
      additionalInfo={formatMessage(t("vmDetail.details.usedOfTotal"), { used: formatBytes(status.mem ?? 0), total: formatBytes(maxMemory) })}
      ariaLabel={t("vmDetail.details.memoryUsage")}
    />
  ) : maxMemory ? formatBytes(maxMemory) : EMPTY_VALUE;

  const bootDiskValue = bootDisk
    ? formatMessage(t("vmDetail.details.bootDiskValue"), {
      size: bootDisk.size ? formatDiskSize(bootDisk.size) : formatBytes(status.maxdisk),
      disk: bootDisk.key,
      storage: bootDisk.storage || EMPTY_VALUE,
    })
    : EMPTY_VALUE;

  let ipValue: ReactNode = EMPTY_VALUE;
  if (state.active && !agentEnabled) {
    ipValue = <Box color="text-status-inactive">{t("vmDetail.details.agentRequired")}</Box>;
  } else if (state.active && addresses === null) {
    ipValue = <StatusIndicator type="loading">{t("common.loading")}</StatusIndicator>;
  } else if (state.active && addresses?.length) {
    ipValue = (
      <SpaceBetween size="xxs">
        {addresses.map((address) => (
          <CopyToClipboard
            key={address}
            variant="inline"
            textToCopy={address}
            copyButtonAriaLabel={formatMessage(t("vmDetail.details.copyAddress"), { address })}
            copySuccessText={t("vmDetail.details.addressCopied")}
            copyErrorText={t("vmDetail.details.addressCopyFailed")}
          />
        ))}
      </SpaceBetween>
    );
  }

  return (
    <Container header={<Header variant="h2">{t("vmDetail.details.title")}</Header>}>
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: t("common.status"),
            value: (
              <SpaceBetween size="xxs">
                {state.template
                  ? <ResourceStatus kind="guest" status="template" label={t("vmDetail.templateLabel")} />
                  : <ResourceStatus kind="guest" status={state.displayStatus} />}
                {lock ? <ResourceStatus kind="guest" status="locked" label={formatMessage(t("vmDetail.details.lockedBy"), { lock })} /> : null}
              </SpaceBetween>
            ),
          },
          { label: t("vmDetail.details.node"), value: <AppLink href={`/nodes/${encodeURIComponent(data.node)}`}>{data.node}</AppLink> },
          {
            label: t("vmDetail.details.vmid"),
            value: (
              <CopyToClipboard
                variant="inline"
                textToCopy={String(vmid)}
                copyButtonAriaLabel={t("vmDetail.details.copyVmid")}
                copySuccessText={t("vmDetail.details.vmidCopied")}
                copyErrorText={t("vmDetail.details.vmidCopyFailed")}
              />
            ),
          },
          { label: t("vmDetail.details.uptime"), value: state.active ? formatDuration(status.uptime, t) : EMPTY_VALUE },
          { label: t("vmDetail.details.cpu"), value: cpuValue },
          { label: t("vmDetail.details.memory"), value: memoryValue },
          { label: t("vmDetail.details.bootDisk"), value: bootDiskValue },
          { label: t("vmDetail.details.ipAddresses"), value: ipValue },
          { label: t("vmDetail.details.osType"), value: osTypeLabel(config.ostype, t) },
          { label: t("vmDetail.details.haState"), value: status.ha?.managed ? haStateLabel(status.ha.state, t) : EMPTY_VALUE },
          {
            label: t("vmDetail.details.tags"),
            value: tags.length ? (
              <SpaceBetween direction="horizontal" size="xxs">
                {tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}
              </SpaceBetween>
            ) : EMPTY_VALUE,
          },
          { label: t("vmDetail.details.notes"), value: <NotesValue text={getConfigStringValue(config.description)} /> },
        ]}
      />
    </Container>
  );
}
