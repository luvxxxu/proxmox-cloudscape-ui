"use client";

import { useState } from "react";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import { EMPTY_VALUE, EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { ContainerScope, PveContainerConfig } from "./types";
import { configString, containerPath, encodeFormBody, errorText, fetchProxmox, formatMiB, getMountPoints, type MountPointRow } from "./utils";

interface ResourceForm { cores: string; memory: string; swap: string }

/** Resources tab: CPU and memory limits (editable) and the root disk and mount points. */
export default function ResourcesTab({ scope, config, reload }: { scope: ContainerScope; config: PveContainerConfig; reload: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ResourceForm>({ cores: "", memory: "", swap: "" });
  const [validated, setValidated] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cpuLimit = configString(config.cpulimit);
  const mountPoints = getMountPoints(config);
  const yes = t("containerDetail.yes");
  const no = t("containerDetail.no");

  const cores = Number(form.cores);
  const memory = Number(form.memory);
  const swap = Number(form.swap);
  const coresError = validated && (!form.cores.trim() || !Number.isFinite(cores) || cores <= 0) ? t("containerDetail.resources.coresError") : undefined;
  const memoryError = validated && (!form.memory.trim() || !Number.isFinite(memory) || memory <= 0) ? t("containerDetail.resources.memoryError") : undefined;
  const swapError = validated && (!form.swap.trim() || !Number.isFinite(swap) || swap < 0) ? t("containerDetail.resources.swapError") : undefined;

  const openEditor = () => {
    setForm({ cores: configString(config.cores), memory: configString(config.memory), swap: configString(config.swap) });
    setValidated(false);
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    setValidated(true);
    const invalid = !form.cores.trim() || !Number.isFinite(cores) || cores <= 0
      || !form.memory.trim() || !Number.isFinite(memory) || memory <= 0
      || !form.swap.trim() || !Number.isFinite(swap) || swap < 0;
    if (invalid) return;
    try {
      setSaving(true);
      setError(null);
      const body = new URLSearchParams({ cores: String(cores), memory: String(memory), swap: String(swap) });
      await fetchProxmox(`${containerPath(scope.node, scope.vmid)}/config`, { method: "PUT", ...encodeFormBody(body) });
      addSuccess(formatMessage(t("containerDetail.resources.updated"), { id: scope.vmid }));
      setEditing(false);
      await reload();
    } catch (saveError) {
      setError(errorText(saveError, t("containerDetail.resources.failed")));
    } finally {
      setSaving(false);
    }
  };

  const diskName = (row: MountPointRow) => row.kind === "rootfs"
    ? t("containerDetail.resources.rootDisk")
    : formatMessage(t(row.kind === "mp" ? "containerDetail.resources.mountPoint" : "containerDetail.resources.unused"), { index: row.index });

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description={t("containerDetail.resources.description")}
            info={<InfoLink helpId="containerDetail.resources" />}
            actions={<Button onClick={openEditor}>{t("containerDetail.resources.edit")}</Button>}
          >
            {t("containerDetail.resources.title")}
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: t("containerDetail.resources.cores"), value: configString(config.cores) || t("containerDetail.resources.allCores") },
            { label: t("containerDetail.resources.cpuLimit"), value: !cpuLimit || cpuLimit === "0" ? t("containerDetail.resources.unlimited") : cpuLimit },
            { label: t("containerDetail.resources.cpuUnits"), value: valueOrDash(configString(config.cpuunits)) },
            { label: t("containerDetail.resources.memory"), value: formatMiB(config.memory) },
            { label: t("containerDetail.resources.swap"), value: formatMiB(config.swap) },
          ]}
        />
      </Container>
      <Table
        variant="container"
        trackBy="id"
        items={mountPoints}
        header={<Header variant="h2" counter={`(${mountPoints.length})`} description={t("containerDetail.resources.disksDescription")}>{t("containerDetail.resources.disks")}</Header>}
        columnDefinitions={[
          { id: "disk", header: t("containerDetail.resources.disk"), cell: diskName, isRowHeader: true },
          { id: "volume", header: t("containerDetail.resources.volume"), cell: ({ volume }) => valueOrDash(volume) },
          { id: "path", header: t("containerDetail.resources.path"), cell: ({ path }) => valueOrDash(path) },
          { id: "size", header: t("containerDetail.resources.size"), cell: ({ size }) => valueOrDash(size) },
          { id: "backup", header: t("containerDetail.resources.backup"), cell: ({ backup }) => (backup === null ? EMPTY_VALUE : backup ? yes : no) },
          { id: "options", header: t("containerDetail.resources.mountOptions"), cell: ({ options }) => valueOrDash(options) },
        ]}
        empty={<EmptyState title={t("containerDetail.resources.noDisks")} description={t("containerDetail.resources.noDisksDescription")} />}
      />
      <FormModal
        visible={editing}
        header={t("containerDetail.resources.editTitle")}
        submitLabel={t("common.save")}
        loading={saving}
        error={error}
        errorHeader={t("containerDetail.resources.failed")}
        onDismiss={() => setEditing(false)}
        onSubmit={() => void save()}
      >
        <FormField label={t("containerDetail.resources.coresLabel")} description={t("containerDetail.resources.coresDescription")} errorText={coresError}>
          <Input type="number" inputMode="numeric" value={form.cores} onChange={({ detail }) => setForm((current) => ({ ...current, cores: detail.value }))} />
        </FormField>
        <FormField label={t("containerDetail.resources.memoryLabel")} description={t("containerDetail.resources.memoryDescription")} errorText={memoryError}>
          <Input type="number" inputMode="numeric" value={form.memory} onChange={({ detail }) => setForm((current) => ({ ...current, memory: detail.value }))} />
        </FormField>
        <FormField label={t("containerDetail.resources.swapLabel")} description={t("containerDetail.resources.swapDescription")} errorText={swapError}>
          <Input type="number" inputMode="numeric" value={form.swap} onChange={({ detail }) => setForm((current) => ({ ...current, swap: detail.value }))} />
        </FormField>
      </FormModal>
    </SpaceBetween>
  );
}
