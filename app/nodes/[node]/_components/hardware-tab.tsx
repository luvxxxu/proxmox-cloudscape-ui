"use client";

import { useMemo, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, { type StatusIndicatorProps } from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EMPTY_VALUE, EmptyState, formatMessage, NoMatchState, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import ConfirmActionModal, { BoldName } from "../../_components/confirm-action-modal";
import { formatBytes } from "../../_components/format";
import { errorMessage, mutate, nodePath, Preformatted, SectionError, useNodeResource } from "./shared";
import type { PveNodeDisk, PveNodeDiskSmartAttribute, PveNodeDiskSmartData, PveNodePciDevice, PveNodeUsbDevice } from "./types";

type DiskAction = "initgpt" | "wipedisk";

function isTruthyDiskFlag(value?: number | string | boolean) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized !== "" && normalized !== "0" && normalized !== "false" && normalized !== "no";
  }
  return false;
}

function healthType(health?: string): StatusIndicatorProps.Type {
  const normalized = health?.toLowerCase();
  if (!normalized || normalized === "unknown") return "info";
  if (["passed", "ok", "healthy", "good"].includes(normalized)) return "success";
  if (["failed", "critical", "bad"].includes(normalized)) return "error";
  return "warning";
}

function Health({ health }: { health?: string }) {
  const { t } = useTranslation();
  if (!health) return <>{EMPTY_VALUE}</>;
  const normalized = health.toLowerCase();
  const label = normalized === "passed" || normalized === "ok" ? t("nodeDetail.disksSection.healthPassed") : normalized === "failed" ? t("nodeDetail.disksSection.healthFailed") : health;
  return <StatusIndicator type={healthType(health)}>{label}</StatusIndicator>;
}

/** Proxmox reports the S.M.A.R.T. wear level as remaining life; show it as wear used, like the Proxmox VE web interface. */
function wearout(value?: number | string) {
  const number = typeof value === "string" ? Number(value) : value;
  if (number === undefined || !Number.isFinite(number)) return EMPTY_VALUE;
  return `${Math.max(0, 100 - number)}%`;
}

function SmartModal({ node, disk, onDismiss }: { node: string; disk: PveNodeDisk; onDismiss: () => void }) {
  const { t } = useTranslation();
  const smart = useNodeResource<PveNodeDiskSmartData>(nodePath(node, `disks/smart?disk=${encodeURIComponent(disk.devpath)}`), t("nodeDetail.failedToLoadSmart"));
  const data = smart.data && !Array.isArray(smart.data) ? smart.data : undefined;
  const attributes = data?.attributes ?? [];
  const columns: TableProps.ColumnDefinition<PveNodeDiskSmartAttribute>[] = [
    { id: "id", header: t("nodeDetail.smartId"), cell: ({ id }) => valueOrDash(id === undefined ? undefined : String(id)), isRowHeader: true },
    { id: "name", header: t("nodeDetail.smartAttribute"), cell: ({ name }) => valueOrDash(name) },
    { id: "value", header: t("nodeDetail.smartValue"), cell: ({ value }) => valueOrDash(value === undefined ? undefined : String(value)) },
    { id: "worst", header: t("nodeDetail.smartWorst"), cell: ({ worst }) => valueOrDash(worst === undefined ? undefined : String(worst)) },
    { id: "thresh", header: t("nodeDetail.smartThreshold"), cell: ({ thresh, threshold }) => valueOrDash((threshold ?? thresh) === undefined ? undefined : String(threshold ?? thresh)) },
    { id: "raw", header: t("nodeDetail.smartRaw"), cell: ({ raw }) => valueOrDash(raw === undefined ? undefined : String(raw)) },
  ];
  return (
    <Modal
      visible
      size="large"
      onDismiss={onDismiss}
      header={formatMessage(t("nodeDetail.disksSection.smartTitle"), { device: disk.devpath })}
      closeAriaLabel={t("common.close")}
      footer={<Box float="right"><Button variant="primary" onClick={onDismiss}>{t("common.close")}</Button></Box>}
    >
      <SpaceBetween size="m">
        <SectionError header={t("nodeDetail.failedToLoadSmart")} error={smart.error} onRetry={() => void smart.reload()} />
        {smart.loading && !smart.loaded ? (
          <StatusIndicator type="loading">{t("nodeDetail.disksSection.smartLoading")}</StatusIndicator>
        ) : data ? (
          <SpaceBetween size="m">
            <KeyValuePairs
              columns={2}
              items={[
                { label: t("nodeDetail.smartStatus"), value: <Health health={data.health} /> },
                { label: t("nodeDetail.diskType"), value: valueOrDash(data.type) },
              ]}
            />
            {data.text ? (
              <Preformatted>{data.text}</Preformatted>
            ) : (
              <Table
                variant="embedded"
                items={attributes}
                columnDefinitions={columns}
                trackBy={(item) => `${item.id ?? item.name ?? "attribute"}`}
                contentDensity="compact"
                empty={<EmptyState title={t("nodeDetail.noSmartData")} />}
                header={<Header variant="h3" counter={`(${attributes.length})`}>{t("nodeDetail.disksSection.smartAttributes")}</Header>}
              />
            )}
          </SpaceBetween>
        ) : null}
      </SpaceBetween>
    </Modal>
  );
}

function DisksSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const disks = useNodeResource<PveNodeDisk[]>(nodePath(node, "disks/list"), t("nodeDetail.failedToLoadDisks"), refreshToken);
  const items = useMemo(() => (Array.isArray(disks.data) ? disks.data : []), [disks.data]);
  const [smartDisk, setSmartDisk] = useState<PveNodeDisk | null>(null);
  const [pending, setPending] = useState<{ action: DiskAction; disk: PveNodeDisk } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const columns: TableProps.ColumnDefinition<PveNodeDisk>[] = [
    { id: "devpath", header: t("nodeDetail.diskDevice"), minWidth: 150, cell: ({ devpath }) => devpath, isRowHeader: true, sortingField: "devpath" },
    { id: "type", header: t("nodeDetail.diskType"), cell: ({ type }) => valueOrDash(type), sortingField: "type" },
    { id: "used", header: t("nodeDetail.diskUsedBy"), cell: ({ used }) => valueOrDash(used) },
    { id: "size", header: t("nodeDetail.diskSize"), cell: ({ size }) => formatBytes(size), sortingComparator: (a, b) => (a.size ?? 0) - (b.size ?? 0) },
    { id: "gpt", header: t("nodeDetail.diskGpt"), cell: ({ gpt }) => t(isTruthyDiskFlag(gpt) ? "common.yes" : "common.no") },
    { id: "model", header: t("nodeDetail.diskModel"), minWidth: 200, cell: ({ model, vendor }) => valueOrDash(model ?? vendor) },
    { id: "serial", header: t("nodeDetail.diskSerial"), minWidth: 170, cell: ({ serial }) => valueOrDash(serial) },
    { id: "health", header: t("nodeDetail.disksSection.smart"), cell: ({ health }) => <Health health={health} /> },
    { id: "wearout", header: t("nodeDetail.diskWearout"), cell: ({ wearout: value }) => wearout(value) },
  ];
  const { items: visibleItems, collectionProps } = useCollection(items, {
    sorting: { defaultState: { sortingColumn: columns[0] } },
    selection: { trackBy: "devpath", keepSelection: true },
  });
  const selected = collectionProps.selectedItems?.[0];
  const disk = selected ? items.find((item) => item.devpath === selected.devpath) : undefined;

  const openAction = (action: DiskAction) => {
    if (!disk) return;
    setActionError(null);
    setPending({ action, disk });
  };

  const runAction = async () => {
    if (!pending || actionLoading) return;
    const { action, disk: target } = pending;
    try {
      setActionLoading(true);
      setActionError(null);
      await mutate(nodePath(node, `disks/${action}`), action === "initgpt" ? "POST" : "PUT", { disk: target.devpath });
      addSuccess(formatMessage(t(action === "initgpt" ? "nodeDetail.initGptSuccess" : "nodeDetail.wipeDiskSuccess"), { device: target.devpath }));
      setPending(null);
      await disks.reload();
    } catch (failure) {
      setActionError(errorMessage(failure, t(action === "initgpt" ? "nodeDetail.failedToInitGpt" : "nodeDetail.failedToWipeDisk")));
    } finally {
      setActionLoading(false);
    }
  };

  const wipe = pending?.action === "wipedisk";
  return (
    <SpaceBetween size="s">
      <SectionError header={t("nodeDetail.failedToLoadDisks")} error={disks.error} onRetry={() => void disks.reload()} />
      <Table
        {...collectionProps}
        variant="container"
        items={visibleItems}
        columnDefinitions={columns}
        selectionType="single"
        trackBy="devpath"
        loading={disks.loading && !disks.loaded}
        loadingText={t("nodeDetail.disksSection.loading")}
        resizableColumns
        enableKeyboardNavigation
        ariaLabels={{ selectionGroupLabel: t("nodeDetail.disksSection.title"), itemSelectionLabel: (_selection, item) => item.devpath, allItemsSelectionLabel: () => t("nodeDetail.disksSection.title") }}
        empty={<EmptyState title={t("nodeDetail.noDisks")} />}
        header={
          <Header
            variant="h2"
            counter={disk ? `(1/${items.length})` : `(${items.length})`}
            description={t("nodeDetail.disksSection.description")}
            info={<InfoLink helpId="nodeDetail.disks" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("nodeDetail.disksSection.refresh")} loading={disks.loading && disks.loaded} onClick={() => void disks.reload()} />
                <Button disabled={!disk} onClick={() => disk && setSmartDisk(disk)}>{t("nodeDetail.disksSection.showSmart")}</Button>
                <Button disabled={!disk} onClick={() => openAction("initgpt")}>{t("nodeDetail.initGpt")}</Button>
                <Button disabled={!disk} onClick={() => openAction("wipedisk")}>{t("nodeDetail.wipeDisk")}</Button>
              </SpaceBetween>
            }
          >
            {t("nodeDetail.disksSection.title")}
          </Header>
        }
      />
      {smartDisk && <SmartModal node={node} disk={smartDisk} onDismiss={() => setSmartDisk(null)} />}
      {pending && (
        <ConfirmActionModal
          visible
          header={t(wipe ? "nodeDetail.wipeDisk" : "nodeDetail.disksSection.initGptTitle")}
          actionLabel={t(wipe ? "nodeDetail.disksSection.wipe" : "nodeDetail.disksSection.initialize")}
          consequences={t(wipe ? "nodeDetail.disksSection.wipeConsequences" : "nodeDetail.disksSection.initGptConsequences")}
          confirmation={{
            expected: pending.disk.devpath,
            label: t("nodeDetail.disksSection.confirmPath"),
            description: formatMessage(t("nodeDetail.disksSection.confirmPathDescription"), { device: pending.disk.devpath }),
          }}
          loading={actionLoading}
          error={actionError}
          onDismiss={() => setPending(null)}
          onConfirm={() => void runAction()}
        >
          <BoldName template={t(wipe ? "nodeDetail.disksSection.wipeConfirm" : "nodeDetail.disksSection.initGptConfirm")} name={pending.disk.devpath} />
        </ConfirmActionModal>
      )}
    </SpaceBetween>
  );
}

function PciSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const pci = useNodeResource<PveNodePciDevice[]>(nodePath(node, "hardware/pci"), t("nodeDetail.failedToLoadPci"), refreshToken);
  const devices = useMemo(() => (Array.isArray(pci.data) ? pci.data : []), [pci.data]);
  const columns: TableProps.ColumnDefinition<PveNodePciDevice>[] = [
    { id: "id", header: t("nodeDetail.pciId"), cell: ({ id }) => valueOrDash(id), isRowHeader: true, sortingField: "id" },
    { id: "vendor_name", header: t("nodeDetail.pciVendorName"), cell: ({ vendor_name, vendor }) => valueOrDash(vendor_name ?? vendor) },
    { id: "device_name", header: t("nodeDetail.pciDeviceName"), cell: ({ device_name, device }) => valueOrDash(device_name ?? device) },
    { id: "class", header: t("nodeDetail.pciClass"), cell: ({ class: pciClass }) => valueOrDash(pciClass) },
    { id: "iommugroup", header: t("nodeDetail.pciIommuGroup"), cell: ({ iommugroup }) => valueOrDash(iommugroup === undefined || iommugroup < 0 ? undefined : String(iommugroup)), sortingComparator: (a, b) => (a.iommugroup ?? -1) - (b.iommugroup ?? -1) },
    { id: "subsystem", header: t("nodeDetail.pciSubsystemId"), cell: ({ subsystem_vendor, subsystem_device }) => [subsystem_vendor, subsystem_device].filter(Boolean).join(":") || EMPTY_VALUE },
    { id: "mdev", header: t("nodeDetail.pciMdev"), cell: ({ mdev }) => t(mdev ? "common.yes" : "common.no") },
  ];
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(devices, {
    filtering: {
      empty: <EmptyState title={t("nodeDetail.noPciDevices")} />,
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
    pagination: { pageSize: 10 },
  });
  return (
    <SpaceBetween size="s">
      <SectionError header={t("nodeDetail.failedToLoadPci")} error={pci.error} onRetry={() => void pci.reload()} />
      <Table
        {...collectionProps}
        variant="container"
        items={items}
        columnDefinitions={columns}
        trackBy={(item) => item.id ?? `${item.vendor}-${item.device}`}
        loading={pci.loading && !pci.loaded}
        loadingText={t("nodeDetail.pciList.loading")}
        resizableColumns
        enableKeyboardNavigation
        header={
          <Header
            variant="h2"
            counter={filterProps.filteringText ? `(${filteredItemsCount ?? 0}/${devices.length})` : `(${devices.length})`}
            description={t("nodeDetail.pciList.description")}
            actions={<Button iconName="refresh" ariaLabel={t("nodeDetail.pciList.refresh")} loading={pci.loading && pci.loaded} onClick={() => void pci.reload()} />}
          >
            {t("nodeDetail.pciDevices")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("nodeDetail.pciList.findPlaceholder")}
            filteringAriaLabel={t("nodeDetail.pciList.findPlaceholder")}
            countText={formatMessage(t("nodes.list.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
    </SpaceBetween>
  );
}

function UsbSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const usb = useNodeResource<PveNodeUsbDevice[]>(nodePath(node, "hardware/usb"), t("nodeDetail.failedToLoadUsb"), refreshToken);
  const devices = useMemo(() => (Array.isArray(usb.data) ? usb.data : []), [usb.data]);
  const columns: TableProps.ColumnDefinition<PveNodeUsbDevice>[] = [
    { id: "product", header: t("nodeDetail.usbProduct"), cell: ({ product, prodid }) => valueOrDash(product ?? prodid), isRowHeader: true },
    { id: "manufacturer", header: t("nodeDetail.usbManufacturer"), cell: ({ manufacturer }) => valueOrDash(manufacturer) },
    { id: "ids", header: t("nodeDetail.usbList.ids"), cell: ({ vendid, prodid }) => [vendid, prodid].filter(Boolean).join(":") || EMPTY_VALUE },
    { id: "bus", header: t("nodeDetail.usbList.busDevice"), cell: ({ busnum, devnum }) => (busnum === undefined ? EMPTY_VALUE : `${busnum}-${devnum ?? 0}`) },
    { id: "speed", header: t("nodeDetail.usbSpeed"), cell: ({ speed }) => (speed ? formatMessage(t("nodeDetail.usbList.speedValue"), { speed }) : EMPTY_VALUE) },
    { id: "serial", header: t("nodeDetail.usbSerial"), cell: ({ serial }) => valueOrDash(serial) },
  ];
  return (
    <SpaceBetween size="s">
      <SectionError header={t("nodeDetail.failedToLoadUsb")} error={usb.error} onRetry={() => void usb.reload()} />
      <Table
        variant="container"
        items={devices}
        columnDefinitions={columns}
        trackBy={({ busnum, devnum, vendid, prodid }) => `${busnum ?? 0}-${devnum ?? 0}-${vendid ?? ""}-${prodid ?? ""}`}
        loading={usb.loading && !usb.loaded}
        loadingText={t("nodeDetail.usbList.loading")}
        resizableColumns
        enableKeyboardNavigation
        empty={<EmptyState title={t("nodeDetail.noUsbDevices")} />}
        header={
          <Header
            variant="h2"
            counter={`(${devices.length})`}
            description={t("nodeDetail.usbList.description")}
            actions={<Button iconName="refresh" ariaLabel={t("nodeDetail.usbList.refresh")} loading={usb.loading && usb.loaded} onClick={() => void usb.reload()} />}
          >
            {t("nodeDetail.usbDevices")}
          </Header>
        }
      />
    </SpaceBetween>
  );
}

/** Disks and hardware tab: physical disks with S.M.A.R.T. and disk actions, then PCI and USB devices. */
export default function HardwareTab({ node, refreshToken }: { node: string; refreshToken: number }) {
  return (
    <SpaceBetween size="l">
      <DisksSection node={node} refreshToken={refreshToken} />
      <PciSection node={node} refreshToken={refreshToken} />
      <UsbSection node={node} refreshToken={refreshToken} />
    </SpaceBetween>
  );
}

