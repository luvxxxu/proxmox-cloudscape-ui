"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import SegmentedControl from "@cloudscape-design/components/segmented-control";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { formatMessage } from "@/app/components/collection-states";
import ConsoleViewer from "@/app/components/console-viewer";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import type { ConsoleMode, ConsoleSession } from "@/app/lib/console-session";
import { useTranslation } from "@/app/lib/use-translation";
import { apiFetch } from "@/app/lib/api-client";
import { buildWsRelayUrl } from "@/app/lib/ws-relay-url";

interface ClusterContainerResource {
  vmid: number;
  node?: string;
  name?: string;
  status?: string;
  type?: string;
}

type ConnectionStatus = "idle" | "connecting" | "connected" | "disconnected" | "error";

async function fetchJson<T>(path: string, errorMessage: string, signal: AbortSignal): Promise<T> {
  const res = await apiFetch(path, { signal });
  if (!res.ok) throw new Error(errorMessage);
  const json = await res.json();
  return (json.data ?? json) as T;
}

export default function ContainerConsolePage() {
  const { t } = useTranslation();
  // The connection must survive a language change, so the effect reads translations through a ref.
  const translation = useRef(t);
  useEffect(() => { translation.current = t; }, [t]);
  const params = useParams<{ ctid: string }>();
  const router = useRouter();
  const [target, setTarget] = useState<{ name: string | null; node: string } | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<ConsoleMode>("xterm");
  const [session, setSession] = useState<ConsoleSession | null>(null);

  const vmid = useMemo(() => Number(params.ctid), [params.ctid]);
  const validId = Number.isSafeInteger(vmid) && vmid >= 100 && vmid <= 999999999;

  const handleConnect = useCallback(() => setStatus("connected"), []);
  const handleDisconnect = useCallback((clean: boolean, reason?: string) => {
    if (clean) {
      setStatus("disconnected");
    } else {
      setError(reason ?? t("containerDetail.console.connectionLost"));
      setStatus("error");
    }
  }, [t]);

  useEffect(() => {
    if (!validId) return;

    let cancelled = false;
    const controller = new AbortController();
    // A new external console connection must replace the previous session and status.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(null);
    setStatus("connecting");
    setSession(null);

    const connect = async () => {
      try {
        const resources = await fetchJson<ClusterContainerResource[]>(
          "/api/proxmox/cluster/resources?type=vm",
          translation.current("containerDetail.console.failed"),
          controller.signal,
        );

        const resource = (resources ?? []).find(
          (r) => r.type === "lxc" && r.vmid === vmid && r.node,
        );
        if (!resource?.node) throw new Error(formatMessage(translation.current("containerDetail.notFound"), { id: vmid }));
        if (cancelled) return;
        setTarget({ name: resource.name ?? null, node: resource.node });
        if (resource.status !== "running") throw new Error(translation.current("containerDetail.console.notRunning"));

        const consoleRes = await apiFetch("/api/console", {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ node: resource.node, vmid, vmtype: "lxc", mode }),
        });
        if (!consoleRes.ok) throw new Error(translation.current("containerDetail.console.failed"));
        const consoleData = await consoleRes.json();
        if (cancelled) return;
        if (consoleData.error) throw new Error(consoleData.error);

        const wsParams = new URLSearchParams({
          node: resource.node,
          vmid: String(vmid),
          type: "lxc",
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
        setError(err instanceof Error ? err.message : translation.current("containerDetail.console.failed"));
        setStatus("error");
      }
    };

    void connect();
    return () => {
      cancelled = true; controller.abort();
    };
  }, [validId, vmid, mode, attempt]);

  const name = target?.name || params.ctid;
  usePageBreadcrumbs(target ? [
    { text: "Proxmox VE", href: "/" },
    { text: t("nav.containers"), href: "/containers" },
    { text: name, href: `/containers/${vmid}` },
    { text: t("shell.console"), href: `/containers/${vmid}/console` },
  ] : null);
  usePageHelp("containerDetail.console");

  const statusType = status === "connected" ? "success" as const
    : status === "connecting" ? "in-progress" as const
    : status === "error" ? "error" as const
    : "stopped" as const;

  const statusLabel = status === "connected" ? t("containerDetail.console.connected")
    : status === "connecting" ? t("containerDetail.console.connecting")
    : status === "error" ? t("containerDetail.console.error")
    : t("containerDetail.console.disconnected");

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={target ? formatMessage(t("containerDetail.console.description"), { id: vmid, node: target.node }) : undefined}
        info={<InfoLink helpId="containerDetail.console" />}
        actions={
          <SpaceBetween size="xs" direction="horizontal" alignItems="center">
            <StatusIndicator type={statusType}>{statusLabel}</StatusIndicator>
            <SegmentedControl
              selectedId={mode}
              onChange={({ detail }) => setMode(detail.selectedId as ConsoleMode)}
              options={[
                { id: "novnc", text: "noVNC" },
                { id: "xterm", text: "xterm.js" },
              ]}
              label={t("containerDetail.console.viewer")}
            />
            <Button disabled={!validId || status === "connecting"} onClick={() => setAttempt((n) => n + 1)}>{t("containerDetail.console.reconnect")}</Button>
            <Button onClick={() => router.push(`/containers/${params.ctid}`)}>{t("containerDetail.console.viewDetails")}</Button>
          </SpaceBetween>
        }
      >
        {formatMessage(t("containerDetail.console.title"), { name })}
      </Header>
      {(error || !validId) && (
        <Alert type="error" header={t("containerDetail.console.consoleError")}>
          {error || t("containerDetail.invalidIdDescription")}
        </Alert>
      )}
      {(session || status === "connecting") && (
        <Container>
          {status === "connecting" && !session && (
            <Box textAlign="center" padding="l">
              <StatusIndicator type="loading">{t("containerDetail.console.connecting")}</StatusIndicator>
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
