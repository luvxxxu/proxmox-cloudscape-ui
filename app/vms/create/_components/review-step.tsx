"use client";

import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs, { type KeyValuePairsProps } from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { EMPTY_VALUE } from "@/app/components/collection-states";
import { labelFor, type Translate } from "./form-controls";
import {
  AGENT_TYPE_OPTIONS,
  BIOS_OPTIONS,
  CPU_TYPE_OPTIONS,
  DISK_CACHE_OPTIONS,
  DISK_FORMAT_OPTIONS,
  HOTPLUG_OPTIONS,
  HUGEPAGES_OPTIONS,
  MACHINE_TYPE_OPTIONS,
  NETWORK_MODEL_OPTIONS,
  OS_TYPE_OPTIONS,
  SCSI_CONTROLLER_OPTIONS,
  STEP,
  VGA_TYPE_OPTIONS,
  cpuFlagList,
  type VmCreateForm,
} from "./vm-form";

function text(value: string) {
  return value.trim() ? value.trim() : EMPTY_VALUE;
}

function ReviewSection({ title, step, items, columns, onEdit, t }: {
  title: string;
  step: number;
  items: KeyValuePairsProps.Item[];
  columns: number;
  onEdit: (step: number) => void;
  t: Translate;
}) {
  return (
    <Container header={<Header variant="h2" actions={<Button onClick={() => onEdit(step)}>{t("vms.create.review.edit")}</Button>}>{title}</Header>}>
      <KeyValuePairs columns={columns} items={items} />
    </Container>
  );
}

/** Review page: one container per step, in step order, with an Edit button that returns to the step. */
export function ReviewStep({ form, onEdit, t }: { form: VmCreateForm; onEdit: (step: number) => void; t: Translate }) {
  const onOff = (value: boolean) => (value ? t("vms.create.review.enabled") : t("vms.create.review.disabled"));
  const flags = cpuFlagList(form);
  const pair = (labelKey: string, value: string): KeyValuePairsProps.Pair => ({ label: t(labelKey), value });

  return (
    <SpaceBetween size="l">
      <ReviewSection
        title={t("vms.create.review.name")}
        step={STEP.name}
        columns={3}
        onEdit={onEdit}
        t={t}
        items={[
          pair("vms.create.fields.name", text(form.name)),
          pair("vms.create.fields.node", text(form.node)),
          pair("vms.create.fields.vmid", text(form.vmid)),
        ]}
      />
      <ReviewSection
        title={t("vms.create.review.os")}
        step={STEP.os}
        columns={2}
        onEdit={onEdit}
        t={t}
        items={[
          pair("vms.create.fields.osType", labelFor(OS_TYPE_OPTIONS, form.osType, t)),
          pair("vms.create.fields.iso", text(form.iso)),
        ]}
      />
      <ReviewSection
        title={t("vms.create.review.hardware")}
        step={STEP.hardware}
        columns={3}
        onEdit={onEdit}
        t={t}
        items={[
          {
            type: "group",
            title: t("vms.create.sections.system"),
            items: [
              pair("vms.create.fields.bios", labelFor(BIOS_OPTIONS, form.bios, t)),
              pair("vms.create.fields.machine", labelFor(MACHINE_TYPE_OPTIONS, form.machine, t)),
              pair("vms.create.fields.scsihw", labelFor(SCSI_CONTROLLER_OPTIONS, form.scsihw, t)),
              pair("vms.create.fields.vga", labelFor(VGA_TYPE_OPTIONS, form.vga, t)),
              pair("vms.create.fields.efiDisk", onOff(form.efiDisk)),
              pair("vms.create.fields.tpm", onOff(form.tpm)),
            ],
          },
          {
            type: "group",
            title: t("vms.create.sections.processor"),
            items: [
              pair("vms.create.fields.sockets", text(form.sockets)),
              pair("vms.create.fields.cores", text(form.cores)),
              pair("vms.create.fields.cpuType", labelFor(CPU_TYPE_OPTIONS, form.cpuType, t)),
              pair("vms.create.fields.numa", onOff(form.numa)),
              pair("vms.create.fields.cpuFlags", flags.length ? flags.join(", ") : EMPTY_VALUE),
            ],
          },
          {
            type: "group",
            title: t("vms.create.sections.memory"),
            items: [
              pair("vms.create.fields.memory", text(form.memory)),
              pair("vms.create.fields.balloon", onOff(form.balloon)),
              pair("vms.create.fields.minMemory", form.balloon ? text(form.minMemory) : EMPTY_VALUE),
              pair("vms.create.fields.hugepages", labelFor(HUGEPAGES_OPTIONS, form.hugepages, t)),
            ],
          },
        ]}
      />
      <ReviewSection
        title={t("vms.create.review.storage")}
        step={STEP.storage}
        columns={2}
        onEdit={onEdit}
        t={t}
        items={[
          {
            type: "group",
            title: t("vms.create.sections.disk"),
            items: [
              pair("vms.create.fields.storage", text(form.storage)),
              pair("vms.create.fields.diskSize", text(form.diskSize)),
              pair("vms.create.fields.diskFormat", labelFor(DISK_FORMAT_OPTIONS, form.diskFormat, t)),
              pair("vms.create.fields.diskCache", labelFor(DISK_CACHE_OPTIONS, form.diskCache, t)),
              pair("vms.create.fields.ioThread", onOff(form.ioThread)),
              pair("vms.create.fields.discard", onOff(form.discard)),
              pair("vms.create.fields.ssd", onOff(form.ssd)),
            ],
          },
          {
            type: "group",
            title: t("vms.create.sections.network"),
            items: [
              pair("vms.create.fields.bridge", text(form.bridge)),
              pair("vms.create.fields.netModel", labelFor(NETWORK_MODEL_OPTIONS, form.netModel, t)),
              pair("vms.create.fields.vlanTag", text(form.vlanTag)),
              pair("vms.create.fields.macAddress", text(form.macAddress)),
              pair("vms.create.fields.mtu", text(form.mtu)),
              pair("vms.create.fields.multiqueue", text(form.multiqueue)),
              pair("vms.create.fields.firewall", onOff(form.firewall)),
            ],
          },
        ]}
      />
      <ReviewSection
        title={t("vms.create.review.additional")}
        step={STEP.additional}
        columns={2}
        onEdit={onEdit}
        t={t}
        items={[
          {
            type: "group",
            title: t("vms.create.sections.startup"),
            items: [
              pair("vms.create.fields.startOnBoot", onOff(form.startOnBoot)),
              pair("vms.create.fields.protection", onOff(form.protection)),
              pair("vms.create.fields.bootOrder", text(form.bootOrder)),
            ],
          },
          {
            type: "group",
            title: t("vms.create.sections.agent"),
            items: [
              pair("vms.create.fields.agent", onOff(form.agent)),
              pair("vms.create.fields.agentType", labelFor(AGENT_TYPE_OPTIONS, form.agentType, t)),
              pair("vms.create.fields.agentFstrim", onOff(form.agentFstrim)),
            ],
          },
          {
            type: "group",
            title: t("vms.create.sections.devices"),
            items: [
              pair("vms.create.fields.hotplug", labelFor(HOTPLUG_OPTIONS, form.hotplug, t)),
              pair("vms.create.fields.tablet", onOff(form.tablet)),
              pair("vms.create.fields.localTimeReview", onOff(form.localTime)),
            ],
          },
          {
            type: "group",
            title: t("vms.create.sections.metadata"),
            items: [
              pair("vms.create.fields.tags", text(form.tags)),
              pair("vms.create.fields.description", text(form.description)),
            ],
          },
        ]}
      />
    </SpaceBetween>
  );
}
