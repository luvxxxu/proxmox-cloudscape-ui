"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator, { type StatusIndicatorProps } from "@cloudscape-design/components/status-indicator";
import ConsoleViewer from "@/app/components/console-viewer";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import {
  hasQemuSerialInterface,
  type ConsoleMode,
  type ConsoleSession,
} from "@/app/lib/console-session";
import { useTranslation } from "@/app/lib/use-translation";
import { apiFetch } from "@/app/lib/api-client";
import { requestResource } from "@/app/lib/resource-request";
import { buildWsRelayUrl } from "@/app/lib/ws-relay-url";

interface ClusterVmResource {
  vmid: number;
  node?: string;
  name?: string;
  status?: string;
  type?: string;
}

type ConnectionStatus = "idle" | "connecting" | "connected" | "disconnected" | "error";

const STATUS_TYPES: Record<ConnectionStatus, StatusIndicatorProps.Type> = {
  idle: "pending",
  connecting: "in-progress",
  connected: "success",
  disconnected: "stopped",
  error: "error",
};

async function fetchJson<T>(path: string, signal: AbortSignal): Promise<T> {
  const res = await apiFetch(path, { signal });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  const json = await res.json();
  return (json.data ?? json) as T;
}

export default function VmConsolePage() {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  // Read the latest translations inside the connection effect without reconnecting when the language changes.
  const translation = useRef(t);
  useEffect(() => { translation.current = t; }, [t]);
  const params = useParams<{ vmid: string }>();
  const [target, setTarget] = useState<{ node: string; name: string | null } | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<ConsoleMode>("novnc");
  const [session, setSession] = useState<ConsoleSession | null>(null);
  const [xtermAvailable, setXtermAvailable] = useState<boolean | null>(null);
  const [sendingKeys, setSendingKeys] = useState(false);

  const vmid = useMemo(() => Number(params.vmid), [params.vmid]);
  const validVmid = Number.isSafeInteger(vmid) && vmid >= 100 && vmid <= 999999999;
  const name = target?.name || String(params.vmid);

  usePageHelp("vmDetail.console");
  usePageBreadcrumbs(target ? [
    { text: "Proxmox VE", href: "/" },
    { text: t("nav.virtualMachines"), href: "/vms" },
    { text: name, href: `/vms/${vmid}` },
    { text: t("vmDetail.console.breadcrumb"), href: `/vms/${vmid}/console` },
  ] : null);

  const handleConnect = useCallback(() => setStatus("connected"), []);
  const handleDisconnect = useCallback((clean: boolean, reason?: string) => {
    if (clean) {
      setStatus("disconnected");
    } else {
      setError(reason ?? translation.current("vmDetail.console.connectionLost"));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!validVmid) return;

    let cancelled = false;
    const controller = new AbortController();
    // A new external console connection must replace the previous session and status.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(null);
    setStatus("connecting");
    setSession(null);

    const connect = async () => {
      try {
        const resources = await fetchJson<ClusterVmResource[]>(
          "/api/proxmox/cluster/resources?type=vm",
          controller.signal,
        );

        const resource = (resources ?? []).find(
          (r) => r.type === "qemu" && r.vmid === vmid && r.node,
        );
        if (!resource?.node) throw new Error(formatMessage(translation.current("vmDetail.console.notFound"), { vmid }));
        if (cancelled) return;
        setTarget({ node: resource.node, name: resource.name ?? null });
        if (resource.status !== "running") throw new Error(formatMessage(translation.current("vmDetail.console.notRunning"), { vmid }));

        let serialAvailable: boolean | null = null;
        try {
          const vmConfig = await fetchJson<Record<string, unknown>>(
            `/api/proxmox/nodes/${encodeURIComponent(resource.node)}/qemu/${vmid}/config`,
            controller.signal,
          );
          serialAvailable = hasQemuSerialInterface(vmConfig);
        } catch {
          // A console-only role may not be allowed to read the VM configuration.
        }

        if (cancelled) return;
        setXtermAvailable(serialAvailable);

        if (mode === "xterm" && serialAvailable === false) {
          setMode("novnc");
          return;
        }

        const consoleRes = await apiFetch("/api/console", {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ node: resource.node, vmid, vmtype: "qemu", mode }),
        });
        const consoleData = await consoleRes.json();
        if (cancelled) return;
        if (consoleData.code === "SERIAL_INTERFACE_REQUIRED") {
          setXtermAvailable(false);
          setMode("novnc");
          return;
        }
        if (!consoleRes.ok || consoleData.error) {
          throw new Error(consoleData.error ?? translation.current("vmDetail.console.failedToConnect"));
        }

        if (cancelled) return;

        const wsParams = new URLSearchParams({
          node: resource.node,
          vmid: String(vmid),
          type: "qemu",
          ticket: consoleData.ticket,
          port: String(consoleData.port),
        });
        const wsUrl = buildWsRelayUrl(window.location, wsParams);

        setSession({
          mode,
          wsUrl,
          ticket: consoleData.ticket,
          user: consoleData.user,
          password: consoleData.password,
        });
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : translation.current("vmDetail.console.failedToConnect"));
        setStatus("error");
      }
    };

    void connect();
    return () => { cancelled = true; controller.abort(); };
  }, [validVmid, vmid, mode, attempt]);

  const sendCtrlAltDelete = async () => {
    if (!target) return;
    try {
      setSendingKeys(true);
      await requestResource(`/api/proxmox/nodes/${encodeURIComponent(target.node)}/qemu/${vmid}/sendkey`, {
        method: "PUT",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: new URLSearchParams({ key: "ctrl-alt-delete" }).toString(),
      });
      addSuccess(formatMessage(t("vmDetail.console.keysSent"), { name }));
    } catch (sendError) {
      addError(formatMessage(t("vmDetail.console.keysFailed"), { error: sendError instanceof Error ? sendError.message : t("common.error") }));
    } finally {
      setSendingKeys(false);
    }
  };

  const statusLabel = {
    idle: t("vmDetail.console.idle"),
    connecting: t("vmDetail.console.connecting"),
    connected: t("vmDetail.console.connected"),
    disconnected: t("vmDetail.console.disconnected"),
    error: t("vmDetail.console.notConnected"),
  }[status];

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        info={<InfoLink helpId="vmDetail.console" />}
        description={
          <>
            {target ? formatMessage(t("vmDetail.headerDescription"), { vmid, node: target.node }) : formatMessage(t("vmDetail.console.vmLabel"), { vmid: params.vmid })}
            {validVmid && (
              <Box variant="span" margin={{ left: "m" }}>
                <StatusIndicator type={STATUS_TYPES[status]}>{statusLabel}</StatusIndicator>
              </Box>
            )}
          </>
        }
        actions={
          <SpaceBetween size="xs" direction="horizontal" alignItems="center">
            <SegmentedControl
              selectedId={mode}
              onChange={({ detail }) => setMode(detail.selectedId as ConsoleMode)}
              options={[
                { id: "novnc", text: "noVNC" },
                {
                  id: "xterm",
                  text: "xterm.js",
                  disabled: xtermAvailable === false,
                  disabledReason: t("vmDetail.console.serialRequired"),
                },
              ]}
              label={t("vmDetail.console.viewer")}
            />
            <Button
              disabled={status !== "connected" || !target}
              disabledReason={t("vmDetail.console.keysDisabledReason")}
              loading={sendingKeys}
              onClick={() => void sendCtrlAltDelete()}
            >
              {t("vmDetail.console.sendCtrlAltDel")}
            </Button>
            <Button iconName="refresh" disabled={!validVmid || status === "connecting"} onClick={() => setAttempt((n) => n + 1)}>
              {t("vmDetail.console.reconnect")}
            </Button>
          </SpaceBetween>
        }
      >
        {formatMessage(t("vmDetail.console.title"), { name })}
      </Header>
      {!validVmid && (
        <Alert type="error" header={t("vms.invalidVmid")}>{t("vmDetail.invalidVmidDescription")}</Alert>
      )}
      {validVmid && error && (
        <Alert
          type="error"
          header={t("vmDetail.console.errorTitle")}
          action={<Button onClick={() => setAttempt((n) => n + 1)}>{t("vmDetail.console.reconnect")}</Button>}
        >
          {error}
        </Alert>
      )}
      {validVmid && (session || status === "connecting") && (
        <Container disableContentPaddings>
          {status === "connecting" && !session && (
            <Box textAlign="center" padding="xxl">
              <StatusIndicator type="loading">{t("vmDetail.console.connecting")}</StatusIndicator>
            </Box>
          )}
          {session?.mode === mode && (
            <ConsoleViewer
              session={session}
              onConnect={handleConnect}
              onDisconnect={handleDisconnect}
            />
          )}
        </Container>
      )}
    </SpaceBetween>
  );
}
