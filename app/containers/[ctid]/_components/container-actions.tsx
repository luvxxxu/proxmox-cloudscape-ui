"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown, { type ButtonDropdownProps } from "@cloudscape-design/components/button-dropdown";
import FormField from "@cloudscape-design/components/form-field";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { formatMessage } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { useSettings } from "@/app/components/settings-context";
import { GuestPowerConfirmation, type GuestPowerAction } from "@/app/lib/guest-power-confirmation";
import { useTranslation } from "@/app/lib/use-translation";
import CloneModal from "./clone-modal";
import FormModal from "./form-modal";
import MigrateModal from "./migrate-modal";
import type { ContainerDetailData, ContainerScope } from "./types";
import { configString, containerPath, encodeFormBody, errorText, fetchProxmox, isEnabled } from "./utils";

type Dialog = "clone" | "migrate" | "template" | "notes" | "delete" | null;

/**
 * Global actions for the container details header: refresh, Connect, the "Container state"
 * power menu, and the "Actions" menu, with every dialog those actions open.
 */
export default function ContainerActions({ data, scope, reloading, reload }: { data: ContainerDetailData; scope: ContainerScope; reloading: boolean; reload: () => Promise<void> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { confirmPowerActions } = useSettings();
  const { addError, addSuccess } = useNotifications();
  const [pendingPowerAction, setPendingPowerAction] = useState<GuestPowerAction | null>(null);
  const [actionLoading, setActionLoading] = useState<GuestPowerAction | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  const { resource, config } = data;
  const { node, vmid, name } = scope;
  const running = resource.status === "running";
  const stopped = resource.status === "stopped";
  const template = resource.template === 1 || isEnabled(config.template);
  const isProtected = isEnabled(config.protection);
  const busy = actionLoading !== null;

  const handlePowerAction = async (action: GuestPowerAction) => {
    try {
      setActionLoading(action);
      await fetchProxmox(`${containerPath(node, vmid)}/status/${action}`, { method: "POST" });
      await reload();
    } catch (error) {
      addError(formatMessage(t("containerDetail.state.failed"), { id: vmid, error: errorText(error, t("common.error")) }));
    } finally {
      setActionLoading(null);
      setPendingPowerAction(null);
    }
  };

  const requestPowerAction = (action: GuestPowerAction) => {
    if (!confirmPowerActions && action !== "stop") void handlePowerAction(action);
    else setPendingPowerAction(action);
  };

  const openDialog = (next: Dialog) => {
    setDialogError(null);
    if (next === "notes") setNotes(configString(config.description));
    setDialog(next);
  };
  const closeDialog = () => {
    setDialog(null);
    setDialogError(null);
  };

  /** Run a dialog request; keep the dialog open with the error when it fails. */
  const runDialog = async (request: () => Promise<void>, failure: string) => {
    try {
      setSubmitting(true);
      setDialogError(null);
      await request();
    } catch (error) {
      setDialogError(errorText(error, failure));
    } finally {
      setSubmitting(false);
    }
  };

  const saveNotes = () => runDialog(async () => {
    const body = new URLSearchParams({ description: notes });
    await fetchProxmox(`${containerPath(node, vmid)}/config`, { method: "PUT", ...encodeFormBody(body) });
    addSuccess(formatMessage(t("containerDetail.notes.updated"), { id: vmid }));
    closeDialog();
    await reload();
  }, t("containerDetail.notes.failed"));

  const convertToTemplate = () => runDialog(async () => {
    await fetchProxmox(`${containerPath(node, vmid)}/template`, { method: "POST" });
    addSuccess(formatMessage(t("containerDetail.template.started"), { id: vmid }));
    closeDialog();
    await reload();
  }, t("containerDetail.template.failed"));

  const deleteContainer = () => runDialog(async () => {
    await fetchProxmox(containerPath(node, vmid), { method: "DELETE" });
    addSuccess(formatMessage(t("containerDetail.delete.started"), { id: vmid }));
    closeDialog();
    router.push("/containers");
  }, t("containerDetail.delete.failed"));

  const requiresRunning = t("containerDetail.requiresRunning");
  const stateItems: ButtonDropdownProps.Item[] = [
    { id: "start", text: t("containerDetail.state.start"), disabled: !stopped || template, disabledReason: template ? t("containerDetail.templateCantStart") : t("containerDetail.requiresStopped") },
    { id: "shutdown", text: t("containerDetail.state.shutdown"), disabled: !running, disabledReason: requiresRunning },
    { id: "reboot", text: t("containerDetail.state.reboot"), disabled: !running, disabledReason: requiresRunning },
    { id: "stop", text: t("containerDetail.state.stop"), disabled: !running, disabledReason: requiresRunning },
  ];
  const actionItems: ButtonDropdownProps.Item[] = [
    { id: "clone", text: t("containerDetail.actions.clone") },
    { id: "migrate", text: t("containerDetail.actions.migrate") },
    {
      id: "template",
      text: t("containerDetail.actions.convertToTemplate"),
      disabled: template || !stopped,
      disabledReason: template ? t("containerDetail.alreadyTemplate") : t("containerDetail.requiresStopped"),
    },
    { id: "notes", text: t("containerDetail.actions.editNotes") },
    {
      id: "delete",
      text: t("containerDetail.actions.delete"),
      disabled: !stopped || isProtected,
      disabledReason: isProtected ? t("containerDetail.protectedContainer") : t("containerDetail.requiresStopped"),
    },
  ];

  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <Button iconName="refresh" ariaLabel={t("containerDetail.refresh")} loading={reloading} disabled={busy} onClick={() => void reload()} />
        <Button disabled={!running || busy} disabledReason={requiresRunning} onClick={() => router.push(`/containers/${vmid}/console`)}>
          {t("containerDetail.connect")}
        </Button>
        <ButtonDropdown items={stateItems} loading={busy} onItemClick={({ detail }) => requestPowerAction(detail.id as GuestPowerAction)}>
          {t("containerDetail.state.button")}
        </ButtonDropdown>
        <ButtonDropdown items={actionItems} disabled={busy} onItemClick={({ detail }) => openDialog(detail.id as Dialog)}>
          {t("containerDetail.actions.button")}
        </ButtonDropdown>
      </SpaceBetween>

      <GuestPowerConfirmation
        action={pendingPowerAction}
        guests={[{ vmid, name: resource.name }]}
        busy={busy}
        onDismiss={() => setPendingPowerAction(null)}
        onConfirm={() => { if (pendingPowerAction) void handlePowerAction(pendingPowerAction); }}
      />
      {dialog === "clone" && <CloneModal scope={scope} onDismiss={closeDialog} onCloned={reload} />}
      {dialog === "migrate" && <MigrateModal scope={scope} running={running} onDismiss={closeDialog} onMigrated={reload} />}
      <FormModal
        visible={dialog === "notes"}
        header={t("containerDetail.notes.title")}
        submitLabel={t("common.save")}
        loading={submitting}
        error={dialogError}
        errorHeader={t("containerDetail.notes.failed")}
        onDismiss={closeDialog}
        onSubmit={() => void saveNotes()}
      >
        <FormField label={t("containerDetail.notes.label")} description={t("containerDetail.notes.description")} stretch>
          <Textarea value={notes} placeholder={t("containerDetail.notes.placeholder")} rows={8} onChange={({ detail }) => setNotes(detail.value)} />
        </FormField>
      </FormModal>
      <FormModal
        visible={dialog === "template"}
        header={t("containerDetail.template.title")}
        submitLabel={t("containerDetail.template.submit")}
        loading={submitting}
        error={dialogError}
        errorHeader={t("containerDetail.template.failed")}
        onDismiss={closeDialog}
        onSubmit={() => void convertToTemplate()}
      >
        <Box variant="span">{formatMessage(t("containerDetail.template.body"), { name })}</Box>
        <Alert type="warning">{t("containerDetail.template.warning")}</Alert>
      </FormModal>
      <DeleteModal
        visible={dialog === "delete"}
        header={t("containerDetail.delete.title")}
        resourceNames={[name]}
        consequences={t("containerDetail.delete.consequences")}
        requireConfirmation
        loading={submitting}
        onDismiss={closeDialog}
        onConfirm={() => void deleteContainer()}
      >
        {dialogError ? <Alert type="error" header={t("containerDetail.delete.failed")}>{dialogError}</Alert> : null}
      </DeleteModal>
    </>
  );
}
