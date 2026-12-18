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
import ConsoleViewer from "@/app/components/console-viewer";
import { formatMessage } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import type { ConsoleMode, ConsoleSession } from "@/app/lib/console-session";
import { useTranslation } from "@/app/lib/use-translation";
import { apiFetch } from "@/app/lib/api-client";
import { buildWsRelayUrl } from "@/app/lib/ws-relay-url";

type ConnectionStatus = "idle" | "connecting" | "connected" | "disconnected" | "error";

export default function NodeShellPage() {
  const { t } = useTranslation();
  const translation = useRef(t);
  useEffect(() => { translation.current = t; }, [t]);
  usePageHelp("nodes.shell");
  const params = useParams<{ node: string }>();
  const router = useRouter();
  const [status, setStatus] = useState<ConnectionStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<ConsoleMode>("xterm");
  const [session, setSession] = useState<ConsoleSession | null>(null);

  const node = useMemo(() => params.node, [params.node]);

  const handleConnect = useCallback(() => setStatus("connected"), []);
  const handleDisconnect = useCallback((clean: boolean, reason?: string) => {
    if (clean) {
      setStatus("disconnected");
    } else {
      setError(reason ?? translation.current("console.connectionLost"));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!node) return;

    let cancelled = false;
    const controller = new AbortController();
    // A new external console connection must replace the previous session and status.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(null);
    setStatus("connecting");
    setSession(null);

    const connect = async () => {
      try {
        const consoleRes = await apiFetch("/api/console/node", {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ node, mode }),
        });
        const consoleData = await consoleRes.json();
        if (cancelled) return;
        if (!consoleRes.ok || consoleData.error) {
          throw new Error(consoleData.error ?? translation.current("console.failedToConnect"));
        }

        if (cancelled) return;

        const wsParams = new URLSearchParams({
          node,
          type: "shell",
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
        setError(err instanceof Error ? err.message : translation.current("console.failedToConnect"));
        setStatus("error");
      }
    };

    void connect();
    return () => { cancelled = true; controller.abort(); };
  }, [node, mode, attempt]);

  const statusType = status === "connected"
    ? ("success" as const)
    : status === "connecting"
      ? ("loading" as const)
      : status === "error"
        ? ("error" as const)
        : ("stopped" as const);

  const statusLabel = status === "connected"
    ? t("console.connected")
    : status === "connecting"
      ? t("console.connecting")
      : status === "error"
        ? t("nodes.shellPage.connectionFailed")
        : t("console.disconnected");

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={<StatusIndicator type={statusType}>{statusLabel}</StatusIndicator>}
        info={<InfoLink helpId="nodes.shell" />}
        actions={
          <SpaceBetween size="xs" direction="horizontal" alignItems="center">
            <SegmentedControl
              selectedId={mode}
              onChange={({ detail }) => setMode(detail.selectedId as ConsoleMode)}
              options={[
                { id: "xterm", text: t("nodes.shellPage.xterm") },
                { id: "novnc", text: t("nodes.shellPage.novnc") },
              ]}
              label={t("console.viewer")}
            />
            <Button iconName="refresh" disabled={status === "connecting"} onClick={() => setAttempt((n) => n + 1)}>{t("console.reconnect")}</Button>
            <Button onClick={() => router.push(`/nodes/${encodeURIComponent(node)}`)}>{t("nodes.shellPage.viewNode")}</Button>
          </SpaceBetween>
        }
      >
        {formatMessage(t("nodes.shellPage.title"), { node })}
      </Header>
      {error ? (
        <Alert type="error" header={t("console.consoleError")}>
          {error}
        </Alert>
      ) : null}
      {session?.mode === mode ? (
        <Container disableContentPaddings>
          <ConsoleViewer
            session={session}
            onConnect={handleConnect}
            onDisconnect={handleDisconnect}
          />
        </Container>
      ) : status === "connecting" ? (
        <Container>
          <Box textAlign="center" padding="xxl">
            <StatusIndicator type="loading">{t("nodes.shellPage.opening")}</StatusIndicator>
          </Box>
        </Container>
      ) : null}
    </SpaceBetween>
  );
}
