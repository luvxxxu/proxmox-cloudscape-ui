"use client";

import { useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import { EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { ContainerScope, PveSnapshot } from "./types";
import { containerPath, encodeFormBody, errorText, fetchProxmox, formatTimestamp } from "./utils";

type Dialog = "create" | "rollback" | "delete" | null;
const CURRENT = "current";

/** Snapshots tab: select a snapshot to roll back to or delete it, or create a new one. */
export default function SnapshotsTab({ scope, snapshots, reload }: { scope: ContainerScope; snapshots: PveSnapshot[]; reload: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [selected, setSelected] = useState<PveSnapshot[]>([]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [validated, setValidated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep the selection in step with the latest list (a deleted snapshot drops out).
  const selection = selected.filter((item) => snapshots.some((snapshot) => snapshot.name === item.name));
  const target = selection[0] ?? null;
  const count = snapshots.filter((snapshot) => snapshot.name !== CURRENT).length;
  const path = containerPath(scope.node, scope.vmid);

  const open = (next: Dialog) => {
    setError(null);
    setValidated(false);
    if (next === "create") {
      setName("");
      setDescription("");
    }
    setDialog(next);
  };
  const close = () => {
    setDialog(null);
    setError(null);
  };

  const run = async (request: () => Promise<void>, failure: string) => {
    try {
      setSubmitting(true);
      setError(null);
      await request();
    } catch (requestError) {
      setError(errorText(requestError, failure));
    } finally {
      setSubmitting(false);
    }
  };

  const create = () => {
    setValidated(true);
    const snapname = name.trim();
    if (!snapname) return;
    void run(async () => {
      const body = new URLSearchParams({ snapname, description });
      await fetchProxmox(`${path}/snapshot`, { method: "POST", ...encodeFormBody(body) });
      addSuccess(formatMessage(t("containerDetail.snapshots.createStarted"), { name: snapname }));
      close();
      await reload();
    }, t("containerDetail.snapshots.createFailed"));
  };

  const rollback = () => {
    if (!target) return;
    void run(async () => {
      await fetchProxmox(`${path}/snapshot/${encodeURIComponent(target.name)}/rollback`, { method: "POST", ...encodeFormBody(new URLSearchParams()) });
      addSuccess(formatMessage(t("containerDetail.snapshots.rollbackStarted"), { name: target.name }));
      close();
      setSelected([]);
      await reload();
    }, t("containerDetail.snapshots.rollbackFailed"));
  };

  const remove = () => {
    if (!target) return;
    void run(async () => {
      await fetchProxmox(`${path}/snapshot/${encodeURIComponent(target.name)}`, { method: "DELETE", ...encodeFormBody(new URLSearchParams()) });
      addSuccess(formatMessage(t("containerDetail.snapshots.deleteStarted"), { name: target.name }));
      close();
      setSelected([]);
      await reload();
    }, t("containerDetail.snapshots.deleteFailed"));
  };

  return (
    <>
      <Table
        variant="container"
        trackBy="name"
        items={snapshots}
        selectionType="single"
        selectedItems={selection}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        isItemDisabled={(snapshot) => snapshot.name === CURRENT}
        ariaLabels={{
          selectionGroupLabel: t("containerDetail.snapshots.selectionGroup"),
          itemSelectionLabel: (_, snapshot) => formatMessage(t("containerDetail.snapshots.selectItem"), { name: snapshot.name }),
        }}
        header={
          <Header
            variant="h2"
            counter={selection.length ? `(1/${count})` : `(${count})`}
            description={t("containerDetail.snapshots.description")}
            info={<InfoLink helpId="containerDetail.snapshots" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!target} onClick={() => open("rollback")}>{t("containerDetail.snapshots.rollback")}</Button>
                <Button disabled={!target} onClick={() => open("delete")}>{t("containerDetail.snapshots.delete")}</Button>
                <Button variant="primary" onClick={() => open("create")}>{t("containerDetail.snapshots.create")}</Button>
              </SpaceBetween>
            }
          >
            {t("containerDetail.snapshots.title")}
          </Header>
        }
        columnDefinitions={[
          {
            id: "name",
            header: t("containerDetail.snapshots.name"),
            cell: (snapshot) => (snapshot.name === CURRENT ? t("containerDetail.snapshots.current") : snapshot.name),
            isRowHeader: true,
          },
          { id: "snaptime", header: t("containerDetail.snapshots.created"), cell: ({ snaptime }) => formatTimestamp(snaptime) },
          { id: "parent", header: t("containerDetail.snapshots.parent"), cell: ({ parent }) => valueOrDash(parent) },
          {
            id: "description",
            header: t("containerDetail.snapshots.snapshotDescription"),
            cell: (snapshot) => (snapshot.name === CURRENT ? t("containerDetail.snapshots.currentDescription") : valueOrDash(snapshot.description?.trim())),
          },
        ]}
        empty={
          <EmptyState
            title={t("containerDetail.snapshots.noSnapshots")}
            description={t("containerDetail.snapshots.noSnapshotsDescription")}
            action={<Button onClick={() => open("create")}>{t("containerDetail.snapshots.create")}</Button>}
          />
        }
      />
      <FormModal
        visible={dialog === "create"}
        header={t("containerDetail.snapshots.createTitle")}
        submitLabel={t("containerDetail.snapshots.create")}
        loading={submitting}
        error={error}
        errorHeader={t("containerDetail.snapshots.createFailed")}
        onDismiss={close}
        onSubmit={create}
      >
        <FormField
          label={t("containerDetail.snapshots.nameLabel")}
          constraintText={t("containerDetail.snapshots.nameConstraint")}
          errorText={validated && !name.trim() ? t("containerDetail.snapshots.nameRequired") : undefined}
        >
          <Input value={name} placeholder={t("containerDetail.snapshots.namePlaceholder")} onChange={({ detail }) => setName(detail.value)} />
        </FormField>
        <FormField label={t("containerDetail.snapshots.descriptionLabel")}>
          <Textarea value={description} placeholder={t("containerDetail.snapshots.descriptionPlaceholder")} rows={3} onChange={({ detail }) => setDescription(detail.value)} />
        </FormField>
      </FormModal>
      <FormModal
        visible={dialog === "rollback"}
        header={t("containerDetail.snapshots.rollbackTitle")}
        submitLabel={t("containerDetail.snapshots.rollback")}
        loading={submitting}
        error={error}
        errorHeader={t("containerDetail.snapshots.rollbackFailed")}
        onDismiss={close}
        onSubmit={rollback}
      >
        <Box variant="span">{formatMessage(t("containerDetail.snapshots.rollbackBody"), { name: scope.name, snapshot: target?.name ?? "" })}</Box>
        <Alert type="warning">{t("containerDetail.snapshots.rollbackWarning")}</Alert>
      </FormModal>
      <DeleteModal
        visible={dialog === "delete"}
        header={t("containerDetail.snapshots.deleteTitle")}
        resourceNames={[target?.name ?? ""]}
        loading={submitting}
        onDismiss={close}
        onConfirm={remove}
      >
        {error ? <Alert type="error" header={t("containerDetail.snapshots.deleteFailed")}>{error}</Alert> : null}
      </DeleteModal>
    </>
  );
}
