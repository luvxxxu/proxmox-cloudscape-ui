"use client";

import { useMemo, useState } from "react";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { EmptyState, formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { isIntegerInRange, readPropertyValue, updatePropertyValue } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { Translate, VmConfig, VmDetailData } from "./types";
import { cpuTopology, encodeFormBody, errorText, fetchProxmox, formatBytes, getConfigStringValue, getDiskOptions, guestPath, isCdrom, isCloudInitDrive, isEnabled } from "./utils";

/** Configuration keys shown in the hardware table. Everything else is shown with the VM options. */
export const HARDWARE_KEY = /^(memory|balloon|shares|cores|sockets|cpu|cpulimit|cpuunits|vcpus|affinity|numa\d*|hugepages|keephugepages|bios|vga|machine|scsihw|(ide|sata|scsi|virtio)\d+|net\d+|efidisk\d+|tpmstate\d+|serial\d+|parallel\d+|usb\d+|hostpci\d+|audio\d+|rng\d+|unused\d+|watchdog|ivshmem|virtiofs\d+)$/;

/** Settings folded into the memory and processor rows. */
function biosLabel(bios: string, t: Translate): string {
  if (bios === "ovmf") return t("vmDetail.hardware.ovmf");
  if (bios === "seabios") return t("vmDetail.hardware.seabios");
  return bios || t("vmDetail.hardware.defaultBios");
}

const FOLDED_KEYS = new Set(["memory", "balloon", "cores", "sockets", "cpu", "numa", "bios", "vga", "machine", "scsihw"]);

const DEVICE_ORDER: [RegExp, string][] = [
  [/^(ide|sata|scsi|virtio)\d+$/, "disk"],
  [/^net\d+$/, "net"],
  [/^efidisk\d+$/, "efidisk"],
  [/^tpmstate\d+$/, "tpmstate"],
  [/^usb\d+$/, "usb"],
  [/^hostpci\d+$/, "hostpci"],
  [/^serial\d+$/, "serial"],
  [/^parallel\d+$/, "parallel"],
  [/^audio\d+$/, "audio"],
  [/^rng\d+$/, "rng"],
  [/^virtiofs\d+$/, "virtiofs"],
  [/^unused\d+$/, "unused"],
];

interface HardwareRow {
  id: string;
  device: string;
  value: string;
}

function deviceLabel(key: string, value: string, t: Translate) {
  const kind = DEVICE_ORDER.find(([pattern]) => pattern.test(key))?.[1];
  if (kind === "disk") {
    const type = isCloudInitDrive(value) ? "cloudInitDrive" : isCdrom(value) ? "cdrom" : "hardDisk";
    return formatMessage(t(`vmDetail.hardware.devices.${type}`), { key });
  }
  if (kind) return formatMessage(t(`vmDetail.hardware.devices.${kind}`), { key });
  const known = t(`vmDetail.hardware.settings.${key}`);
  return known.startsWith("vmDetail.") ? key : known;
}

function hardwareRows(config: VmConfig, t: Translate): HardwareRow[] {
  const memoryMiB = Number(readPropertyValue(config.memory, "current"));
  const balloon = config.balloon === undefined || config.balloon === null || config.balloon === "" ? null : Number(config.balloon);
  let memory = Number.isFinite(memoryMiB) && memoryMiB > 0 ? formatBytes(memoryMiB * 1024 * 1024) : getConfigStringValue(config.memory);
  if (balloon === 0) memory = formatMessage(t("vmDetail.hardware.memoryNoBalloon"), { memory });
  else if (balloon && balloon !== memoryMiB) memory = formatMessage(t("vmDetail.hardware.memoryBalloon"), { memory, minimum: formatBytes(balloon * 1024 * 1024) });

  const cores = Number(config.cores ?? 1) || 1;
  const sockets = Number(config.sockets ?? 1) || 1;
  let processors = formatMessage(t("vmDetail.hardware.processorsValue"), {
    summary: cpuTopology(Number(config.vcpus ?? 0) || cores * sockets, sockets, cores, t),
    type: getConfigStringValue(config.cpu) || t("vmDetail.hardware.defaultCpuType"),
  });
  if (isEnabled(config.numa)) processors = `${processors}, ${t("vmDetail.hardware.numa")}`;

  const fallback = (key: string, defaultKey: string) => getConfigStringValue(config[key]) || t(defaultKey);
  const rows: HardwareRow[] = [
    { id: "memory", device: t("vmDetail.hardware.memory"), value: memory || "-" },
    { id: "processors", device: t("vmDetail.hardware.processors"), value: processors },
    { id: "bios", device: t("vmDetail.hardware.bios"), value: biosLabel(getConfigStringValue(config.bios), t) },
    { id: "vga", device: t("vmDetail.hardware.display"), value: fallback("vga", "vmDetail.hardware.defaultValue") },
    { id: "machine", device: t("vmDetail.hardware.machine"), value: fallback("machine", "vmDetail.hardware.defaultMachine") },
    { id: "scsihw", device: t("vmDetail.hardware.scsiController"), value: fallback("scsihw", "vmDetail.hardware.defaultScsi") },
  ];

  const rank = (key: string) => {
    const index = DEVICE_ORDER.findIndex(([pattern]) => pattern.test(key));
    return index < 0 ? DEVICE_ORDER.length : index;
  };
  const devices = Object.entries(config)
    .filter(([key, value]) => HARDWARE_KEY.test(key) && !FOLDED_KEYS.has(key) && value !== null && value !== undefined && value !== "")
    .sort(([left], [right]) => rank(left) - rank(right) || left.localeCompare(right, undefined, { numeric: true }))
    .map(([key, value]) => ({ id: key, device: deviceLabel(key, String(value), t), value: String(value) }));
  return [...rows, ...devices];
}

export default function HardwareTab({ data, vmid, onChanged }: { data: VmDetailData; vmid: number; onChanged: () => Promise<void> }) {
  const { t } = useTranslation();
  const [modal, setModal] = useState<"cpu" | "resize" | null>(null);
  const rows = useMemo(() => hardwareRows(data.config, t), [data.config, t]);
  const diskOptions = useMemo(() => getDiskOptions(data.config), [data.config]);

  return (
    <>
      <Table
        variant="container"
        trackBy="id"
        items={rows}
        wrapLines
        columnDefinitions={[
          { id: "device", header: t("vmDetail.hardware.device"), cell: (row) => row.device, isRowHeader: true, width: 260 },
          { id: "value", header: t("vmDetail.hardware.configuration"), cell: (row) => row.value },
        ]}
        empty={<EmptyState title={t("vmDetail.hardware.empty")} />}
        header={
          <Header
            variant="h2"
            counter={`(${rows.length})`}
            info={<InfoLink helpId="vmDetail.hardware" />}
            description={t("vmDetail.hardware.description")}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={diskOptions.length === 0} disabledReason={t("vmDetail.hardware.noDisks")} onClick={() => setModal("resize")}>
                  {t("vmDetail.hardware.resizeDisk")}
                </Button>
                <Button onClick={() => setModal("cpu")}>{t("vmDetail.hardware.editCpuMemory")}</Button>
              </SpaceBetween>
            }
          >
            {t("vmDetail.hardware.title")}
          </Header>
        }
      />
      {modal === "cpu" && <EditCpuMemoryModal data={data} vmid={vmid} onDismiss={() => setModal(null)} onChanged={onChanged} />}
      {modal === "resize" && <ResizeDiskModal data={data} vmid={vmid} diskOptions={diskOptions} onDismiss={() => setModal(null)} onChanged={onChanged} />}
    </>
  );
}

function EditCpuMemoryModal({ data, vmid, onDismiss, onChanged }: { data: VmDetailData; vmid: number; onDismiss: () => void; onChanged: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [cores, setCores] = useState(getConfigStringValue(data.config.cores) || "1");
  const [sockets, setSockets] = useState(getConfigStringValue(data.config.sockets) || "1");
  const [memory, setMemory] = useState(readPropertyValue(data.config.memory, "current"));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const coresError = submitted && !isIntegerInRange(cores, 1) ? t("vmDetail.hardware.coresError") : undefined;
  const socketsError = submitted && !isIntegerInRange(sockets, 1) ? t("vmDetail.hardware.socketsError") : undefined;
  const memoryError = submitted && !isIntegerInRange(memory, 16) ? t("vmDetail.hardware.memoryError") : undefined;

  const save = async () => {
    setSubmitted(true);
    if (!isIntegerInRange(cores, 1) || !isIntegerInRange(sockets, 1) || !isIntegerInRange(memory, 16)) return;
    try {
      setSaving(true);
      setError(null);
      const body = new URLSearchParams({
        cores: String(Number(cores)),
        sockets: String(Number(sockets)),
        memory: getConfigStringValue(data.config.memory).includes("=") ? updatePropertyValue(data.config.memory, "current", String(Number(memory))) : String(Number(memory)),
      });
      await fetchProxmox(guestPath(data.node, vmid, "/config"), { method: "PUT", ...encodeFormBody(body) });
      addSuccess(formatMessage(t("vmDetail.hardware.cpuMemoryUpdated"), { id: vmid }));
      onDismiss();
      await onChanged();
    } catch (saveError) {
      setError(errorText(saveError, t("vmDetail.hardware.cpuMemoryFailed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal visible header={t("vmDetail.hardware.editCpuMemory")} submitLabel={t("vmDetail.saveChanges")} loading={saving} error={error} onDismiss={onDismiss} onSubmit={() => void save()}>
      <FormField label={t("vmDetail.hardware.sockets")} description={t("vmDetail.hardware.socketsDescription")} errorText={socketsError}>
        <Input type="number" inputMode="numeric" value={sockets} onChange={({ detail }) => setSockets(detail.value)} />
      </FormField>
      <FormField label={t("vmDetail.hardware.cores")} description={t("vmDetail.hardware.coresDescription")} errorText={coresError}>
        <Input type="number" inputMode="numeric" value={cores} onChange={({ detail }) => setCores(detail.value)} />
      </FormField>
      <FormField label={t("vmDetail.hardware.memoryMib")} description={t("vmDetail.hardware.memoryDescription")} constraintText={t("vmDetail.hardware.memoryConstraint")} errorText={memoryError}>
        <Input type="number" inputMode="numeric" value={memory} onChange={({ detail }) => setMemory(detail.value)} />
      </FormField>
    </FormModal>
  );
}

function ResizeDiskModal({ data, vmid, diskOptions, onDismiss, onChanged }: { data: VmDetailData; vmid: number; diskOptions: SelectProps.Option[]; onDismiss: () => void; onChanged: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [disk, setDisk] = useState<SelectProps.Option | null>(diskOptions[0] ?? null);
  const [size, setSize] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sizeValue = Number(size);
  const sizeValid = size.trim() !== "" && Number.isFinite(sizeValue) && sizeValue > 0;
  const currentSize = disk ? readPropertyValue(getConfigStringValue(data.config[disk.value ?? ""]), "size") : "";

  const save = async () => {
    setSubmitted(true);
    const key = disk?.value ?? "";
    if (!key || !sizeValid) return;
    try {
      setSaving(true);
      setError(null);
      const body = new URLSearchParams({ disk: key, size: `${sizeValue}G` });
      await fetchProxmox(guestPath(data.node, vmid, "/resize"), { method: "PUT", ...encodeFormBody(body) });
      addSuccess(formatMessage(t("vmDetail.hardware.resizeRequested"), { disk: key, id: vmid }));
      onDismiss();
      await onChanged();
    } catch (resizeError) {
      setError(errorText(resizeError, t("vmDetail.hardware.resizeFailed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal visible header={t("vmDetail.hardware.resizeDisk")} submitLabel={t("vmDetail.hardware.resizeDisk")} loading={saving} error={error} onDismiss={onDismiss} onSubmit={() => void save()}>
      <FormField label={t("vmDetail.hardware.disk")} errorText={submitted && !disk ? t("vmDetail.hardware.diskRequired") : undefined}>
        <Select selectedOption={disk} onChange={({ detail }) => setDisk(detail.selectedOption)} options={diskOptions} placeholder={t("vmDetail.hardware.chooseDisk")} />
      </FormField>
      <FormField
        label={t("vmDetail.hardware.newSize")}
        description={currentSize ? formatMessage(t("vmDetail.hardware.currentSize"), { size: currentSize }) : undefined}
        constraintText={t("vmDetail.hardware.resizeConstraint")}
        errorText={submitted && !sizeValid ? t("vmDetail.hardware.sizeError") : undefined}
      >
        <Input type="number" inputMode="decimal" value={size} placeholder={t("vmDetail.hardware.sizePlaceholder")} onChange={({ detail }) => setSize(detail.value)} />
      </FormField>
    </FormModal>
  );
}
