"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown, { type ButtonDropdownProps } from "@cloudscape-design/components/button-dropdown";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Tabs, { type TabsProps } from "@cloudscape-design/components/tabs";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import { useSettings } from "@/app/components/settings-context";
import { GuestPowerConfirmation, type GuestPowerAction } from "@/app/lib/guest-power-confirmation";
import { useTranslation } from "@/app/lib/use-translation";
import BackupsTab, { useVmBackups } from "./backups-tab";
import FirewallTab, { useVmFirewall } from "./firewall-tab";
import HardwareTab from "./hardware-tab";
import MonitoringTab from "./monitoring-tab";
import OptionsTab from "./options-tab";
import SnapshotsTab from "./snapshots-tab";
import { errorText, fetchProxmox, guestPath } from "./utils";
import { CloneModal, ConvertToTemplateModal, DeleteVmModal, MigrateModal, NotesModal } from "./vm-action-modals";
import { guestState } from "./vm-state";
import VmSummary from "./vm-summary";
import { useVmDetail } from "./use-vm-detail";

/** Power actions that skip the shared confirmation: they pause and continue the guest without data loss. */
type PowerAction = GuestPowerAction | "suspend" | "resume";
type ActionModal = "clone" | "migrate" | "template" | "notes" | "delete";

export default function VmDetails({ vmid }: { vmid: string }) {
  const router = useRouter();
  const { t } = useTranslation();
  const { confirmPowerActions } = useSettings();
  const { addError } = useNotifications();
  const { valid, numericVmid, data, loading, loadError, loadVm, timeframe, changeTimeframe, rrdLoading, rrdError } = useVmDetail(vmid);
  const [activeTabId, setActiveTabId] = useState("monitoring");
  const [pendingPowerAction, setPendingPowerAction] = useState<GuestPowerAction | null>(null);
  const [actionLoading, setActionLoading] = useState<PowerAction | null>(null);
  const [modal, setModal] = useState<ActionModal | null>(null);
  const firewall = useVmFirewall(data?.node, numericVmid, activeTabId === "firewall");
  const backups = useVmBackups(data?.node, numericVmid, activeTabId === "backups");

  const name = data?.status.name || String(numericVmid);
  usePageHelp("vmDetail.overview");
  usePageBreadcrumbs(data ? [
    { text: "Proxmox VE", href: "/" },
    { text: t("nav.virtualMachines"), href: "/vms" },
    { text: name, href: `/vms/${numericVmid}` },
  ] : null);

  const runPowerAction = useCallback(async (action: PowerAction) => {
    if (!data) return;
    try {
      setActionLoading(action);
      await fetchProxmox(guestPath(data.node, numericVmid, `/status/${action}`), { method: "POST" });
      await loadVm();
    } catch (error) {
      addError(formatMessage(t("vmDetail.power.failed"), { action: t(`vmDetail.power.${action}`), error: errorText(error, t("common.error")) }));
    } finally {
      setActionLoading(null);
      setPendingPowerAction(null);
    }
  }, [addError, data, loadVm, numericVmid, t]);

  const requestPowerAction = (action: PowerAction) => {
    if (action === "suspend" || action === "resume") void runPowerAction(action);
    else if (!confirmPowerActions && action !== "stop") void runPowerAction(action);
    else setPendingPowerAction(action);
  };

  if (!valid) {
    return (
      <SpaceBetween size="l">
        <Header variant="h1">{vmid}</Header>
        <Alert type="error" header={t("vms.invalidVmid")}>{t("vmDetail.invalidVmidDescription")}</Alert>
      </SpaceBetween>
    );
  }

  if (!data) {
    return (
      <SpaceBetween size="l">
        <Header variant="h1" info={<InfoLink helpId="vmDetail.overview" />}>{vmid}</Header>
        {loadError && !loading ? (
          <Alert type="error" header={t("vmDetail.loadErrorTitle")} action={<Button onClick={() => void loadVm()}>{t("common.retry")}</Button>}>
            {loadError}
          </Alert>
        ) : (
          <Container>
            <Box textAlign="center" padding="l">
              <StatusIndicator type="loading">{t("vmDetail.loading")}</StatusIndicator>
            </Box>
          </Container>
        )}
      </SpaceBetween>
    );
  }

  const state = guestState(data);
  const busy = actionLoading !== null;
  const startReason = state.template ? t("vmDetail.power.templateReason") : t("vmDetail.power.alreadyRunning");
  const notRunning = state.paused ? t("vmDetail.power.pausedReason") : t("vmDetail.power.notRunningReason");
  const powerItems: ButtonDropdownProps.Items = [
    { id: "start", text: t("vmDetail.power.start"), disabled: busy || !state.stopped || state.template, disabledReason: busy ? undefined : startReason },
    { id: "shutdown", text: t("vmDetail.power.shutdown"), disabled: busy || !state.running, disabledReason: busy ? undefined : notRunning },
    { id: "reboot", text: t("vmDetail.power.reboot"), disabled: busy || !state.running, disabledReason: busy ? undefined : notRunning },
    { id: "suspend", text: t("vmDetail.power.suspend"), disabled: busy || !state.running, disabledReason: busy ? undefined : notRunning },
    { id: "resume", text: t("vmDetail.power.resume"), disabled: busy || !state.paused, disabledReason: busy ? undefined : t("vmDetail.power.notPausedReason") },
    { id: "stop", text: t("vmDetail.power.stop"), disabled: busy || !state.active, disabledReason: busy ? undefined : t("vmDetail.power.notRunningReason") },
  ];
  const actionItems: ButtonDropdownProps.Items = [
    {
      items: [
        { id: "clone", text: t("vmDetail.actions.clone") },
        { id: "migrate", text: t("vmDetail.actions.migrate") },
        {
          id: "template",
          text: t("vmDetail.actions.convertToTemplate"),
          disabled: state.template || !state.stopped,
          disabledReason: state.template ? t("vmDetail.actions.alreadyTemplate") : t("vmDetail.actions.stopToConvert"),
        },
        { id: "notes", text: t("vmDetail.actions.editNotes") },
      ],
    },
    {
      items: [
        {
          id: "delete",
          text: t("common.delete"),
          disabled: !state.stopped || state.protected,
          disabledReason: state.protected ? t("vmDetail.actions.protectedReason") : t("vmDetail.actions.stopToDelete"),
        },
      ],
    },
  ];

  const tabs: TabsProps.Tab[] = [
    {
      id: "monitoring",
      label: t("vmDetail.tabs.monitoring"),
      content: <MonitoringTab data={data} vmName={name} timeframe={timeframe} onTimeframeChange={(next) => void changeTimeframe(next)} rrdLoading={rrdLoading} rrdError={rrdError} />,
    },
    { id: "hardware", label: t("vmDetail.tabs.hardware"), content: <HardwareTab data={data} vmid={numericVmid} onChanged={loadVm} /> },
    { id: "options", label: t("vmDetail.tabs.options"), content: <OptionsTab data={data} vmid={numericVmid} onChanged={loadVm} /> },
    { id: "snapshots", label: t("vmDetail.tabs.snapshots"), content: <SnapshotsTab data={data} vmid={numericVmid} running={state.active} onChanged={loadVm} /> },
    { id: "backups", label: t("vmDetail.tabs.backups"), content: <BackupsTab node={data.node} state={backups} /> },
    { id: "firewall", label: t("vmDetail.tabs.firewall"), content: <FirewallTab node={data.node} vmid={numericVmid} state={firewall} /> },
  ];

  const modalProps = { data, vmid: numericVmid, name, onDismiss: () => setModal(null), onChanged: loadVm };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        info={<InfoLink helpId="vmDetail.overview" />}
        description={formatMessage(t(state.template ? "vmDetail.headerDescriptionTemplate" : "vmDetail.headerDescription"), { vmid: numericVmid, node: data.node })}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("vmDetail.refresh")} loading={loading} onClick={() => void loadVm()} />
            <Button
              disabled={!state.running}
              disabledReason={state.template ? t("vmDetail.connectTemplateReason") : t("vmDetail.connectReason")}
              onClick={() => router.push(`/vms/${numericVmid}/console`)}
            >
              {t("vmDetail.connect")}
            </Button>
            <ButtonDropdown items={powerItems} loading={busy} onItemClick={({ detail }) => requestPowerAction(detail.id as PowerAction)}>
              {t("vmDetail.vmState")}
            </ButtonDropdown>
            <ButtonDropdown items={actionItems} onItemClick={({ detail }) => setModal(detail.id as ActionModal)}>
              {t("common.actions")}
            </ButtonDropdown>
          </SpaceBetween>
        }
      >
        {name}
      </Header>
      {loadError && (
        <Alert type="error" header={t("vmDetail.refreshErrorTitle")} action={<Button onClick={() => void loadVm()}>{t("common.retry")}</Button>}>
          {loadError}
        </Alert>
      )}
      <VmSummary data={data} vmid={numericVmid} />
      <Tabs tabs={tabs} activeTabId={activeTabId} onChange={({ detail }) => setActiveTabId(detail.activeTabId)} ariaLabel={t("vmDetail.tabs.label")} />
      <GuestPowerConfirmation
        action={pendingPowerAction}
        guests={[{ vmid: numericVmid, name: data.status.name }]}
        busy={busy}
        onDismiss={() => setPendingPowerAction(null)}
        onConfirm={() => { if (pendingPowerAction) void runPowerAction(pendingPowerAction); }}
      />
      {modal === "clone" && <CloneModal {...modalProps} template={state.template} />}
      {modal === "migrate" && <MigrateModal {...modalProps} running={state.active} />}
      {modal === "template" && <ConvertToTemplateModal {...modalProps} />}
      {modal === "notes" && <NotesModal {...modalProps} />}
      {modal === "delete" && <DeleteVmModal {...modalProps} onDeleted={() => router.push("/vms")} />}
    </SpaceBetween>
  );
}
