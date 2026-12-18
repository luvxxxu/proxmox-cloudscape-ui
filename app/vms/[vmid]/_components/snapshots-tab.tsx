"use client";

import { useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { VmDetailData, VmSnapshot } from "./types";
import { encodeFormBody, errorText, fetchProxmox, formatTimestamp, guestPath } from "./utils";

const SNAPSHOT_NAME = /^[A-Za-z][A-Za-z0-9_-]{1,39}$/;

export default function SnapshotsTab({ data, vmid, running, onChanged }: { data: VmDetailData; vmid: number; running: boolean; onChanged: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  // "current" is the live state Proxmox lists after the newest snapshot, not a snapshot.
  const snapshots = useMemo(
    () => data.snapshots.filter((snapshot) => snapshot.name !== "current").sort((left, right) => (right.snaptime ?? 0) - (left.snaptime ?? 0)),
    [data.snapshots],
  );
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const selected = snapshots.find((snapshot) => snapshot.name === selectedName) ?? null;
  const [modal, setModal] = useState<"create" | "delete" | "rollback" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => { setModal(null); setError(null); };

  const run = async (target: VmSnapshot, action: "delete" | "rollback") => {
    try {
      setBusy(true);
      setError(null);
      const name = encodeURIComponent(target.name);
      if (action === "delete") {
        await fetchProxmox(guestPath(data.node, vmid, `/snapshot/${name}`), { method: "DELETE", ...encodeFormBody(new URLSearchParams()) });
        addSuccess(formatMessage(t("vmDetail.snapshots.deleteQueued"), { name: target.name }));
        setSelectedName(null);
      } else {
        await fetchProxmox(guestPath(data.node, vmid, `/snapshot/${name}/rollback`), { method: "POST", ...encodeFormBody(new URLSearchParams()) });
        addSuccess(formatMessage(t("vmDetail.snapshots.rollbackQueued"), { name: target.name }));
      }
      setModal(null);
      await onChanged();
    } catch (actionError) {
      setError(errorText(actionError, t(action === "delete" ? "vmDetail.snapshots.deleteFailed" : "vmDetail.snapshots.rollbackFailed")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Table
        variant="container"
        trackBy="name"
        items={snapshots}
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedName(detail.selectedItems[0]?.name ?? null)}
        ariaLabels={{
          selectionGroupLabel: t("vmDetail.snapshots.selectionGroup"),
          itemSelectionLabel: (_, item) => item.name,
        }}
        columnDefinitions={[
          { id: "name", header: t("common.name"), cell: ({ name }) => name, isRowHeader: true },
          { id: "description", header: t("vmDetail.snapshots.description"), cell: ({ description }) => valueOrDash(description?.trim()) },
          { id: "date", header: t("vmDetail.snapshots.created"), cell: ({ snaptime }) => formatTimestamp(snaptime) },
          { id: "vmstate", header: t("vmDetail.snapshots.memory"), cell: ({ vmstate }) => (vmstate ? t("vmDetail.snapshots.memoryIncluded") : t("vmDetail.snapshots.memoryNotIncluded")) },
        ]}
        empty={
          <EmptyState
            title={t("vmDetail.snapshots.empty")}
            description={t("vmDetail.snapshots.emptyDescription")}
            action={<Button onClick={() => setModal("create")}>{t("vmDetail.snapshots.create")}</Button>}
          />
        }
        header={
          <Header
            variant="h2"
            counter={selected ? `(1/${snapshots.length})` : `(${snapshots.length})`}
            info={<InfoLink helpId="vmDetail.snapshots" />}
            description={t("vmDetail.snapshots.descriptionText")}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!selected} onClick={() => { setError(null); setModal("rollback"); }}>{t("vmDetail.snapshots.rollback")}</Button>
                <Button disabled={!selected} onClick={() => { setError(null); setModal("delete"); }}>{t("common.delete")}</Button>
                <Button variant="primary" onClick={() => setModal("create")}>{t("vmDetail.snapshots.create")}</Button>
              </SpaceBetween>
            }
          >
            {t("vmDetail.snapshots.title")}
          </Header>
        }
      />
      {modal === "create" && <CreateSnapshotModal data={data} vmid={vmid} running={running} onDismiss={close} onChanged={onChanged} />}
      <DeleteModal
        visible={modal === "delete" && !!selected}
        header={t("vmDetail.snapshots.deleteHeader")}
        resourceNames={selected ? [selected.name] : []}
        loading={busy}
        onDismiss={close}
        onConfirm={() => { if (selected) void run(selected, "delete"); }}
      >
        {error && <Alert type="error">{error}</Alert>}
      </DeleteModal>
      <Modal
        visible={modal === "rollback" && !!selected}
        header={t("vmDetail.snapshots.rollbackHeader")}
        closeAriaLabel={t("common.close")}
        onDismiss={() => { if (!busy) close(); }}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" disabled={busy} onClick={close}>{t("common.cancel")}</Button>
              <Button variant="primary" loading={busy} onClick={() => { if (selected) void run(selected, "rollback"); }}>{t("vmDetail.snapshots.rollback")}</Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="m">
          <Box>{formatMessage(t("vmDetail.snapshots.rollbackConfirm"), { name: selected?.name ?? "" })}</Box>
          <Alert type="warning">{t("vmDetail.snapshots.rollbackWarning")}</Alert>
          {error && <Alert type="error">{error}</Alert>}
        </SpaceBetween>
      </Modal>
    </>
  );
}

function CreateSnapshotModal({ data, vmid, running, onDismiss, onChanged }: { data: VmDetailData; vmid: number; running: boolean; onDismiss: () => void; onChanged: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [vmState, setVmState] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();
  const nameError = !submitted ? undefined : !trimmed ? t("vmDetail.snapshots.nameRequired") : !SNAPSHOT_NAME.test(trimmed) ? t("vmDetail.snapshots.nameInvalid") : undefined;

  const save = async () => {
    setSubmitted(true);
    if (!trimmed || !SNAPSHOT_NAME.test(trimmed)) return;
    try {
      setSaving(true);
      setError(null);
      const body = new URLSearchParams({ snapname: trimmed, description, vmstate: vmState ? "1" : "0" });
      await fetchProxmox(guestPath(data.node, vmid, "/snapshot"), { method: "POST", ...encodeFormBody(body) });
      addSuccess(formatMessage(t("vmDetail.snapshots.createQueued"), { name: trimmed }));
      onDismiss();
      await onChanged();
    } catch (createError) {
      setError(errorText(createError, t("vmDetail.snapshots.createFailed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal visible header={t("vmDetail.snapshots.create")} submitLabel={t("vmDetail.snapshots.create")} loading={saving} error={error} onDismiss={onDismiss} onSubmit={() => void save()}>
      <FormField label={t("vmDetail.snapshots.name")} constraintText={t("vmDetail.snapshots.nameConstraint")} errorText={nameError}>
        <Input value={name} placeholder={t("vmDetail.snapshots.namePlaceholder")} onChange={({ detail }) => setName(detail.value)} autoFocus />
      </FormField>
      <FormField label={<>{t("vmDetail.snapshots.description")} <i>- {t("vmDetail.optional")}</i></>}>
        <Textarea value={description} rows={3} placeholder={t("vmDetail.snapshots.descriptionPlaceholder")} onChange={({ detail }) => setDescription(detail.value)} />
      </FormField>
      <Checkbox
        checked={vmState}
        disabled={!running}
        description={running ? t("vmDetail.snapshots.includeMemoryDescription") : t("vmDetail.snapshots.includeMemoryStopped")}
        onChange={({ detail }) => setVmState(detail.checked)}
      >
        {t("vmDetail.snapshots.includeMemory")}
      </Checkbox>
    </FormModal>
  );
}
