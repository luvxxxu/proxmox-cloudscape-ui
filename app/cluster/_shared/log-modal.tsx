"use client";

import { type ReactNode, useCallback, useEffect, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, errorMessage } from "./api";
import { LogViewer, type LogLine } from "./log-viewer";

/**
 * Read-only modal that loads a Proxmox log ([{ n, t }]) from `path` when it mounts.
 * Render it with a `key` per log source so a new source starts from a clean state.
 */
export function LogModal({ header, path, summary, onDismiss }: {
  header: string;
  path: string;
  /** Optional key facts shown before the log. */
  summary?: ReactNode;
  onDismiss: () => void;
}) {
  const { t } = useTranslation();
  const [lines, setLines] = useState<LogLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiGet<Array<{ n?: number; t?: string }>>(path);
      setLines((data ?? []).map((line, index) => ({ n: line.n ?? index + 1, text: line.t ?? "" })));
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("cluster.log.loadFailed")));
    } finally {
      setLoading(false);
    }
  }, [path, t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  return (
    <Modal
      visible
      size="large"
      header={header}
      closeAriaLabel={t("common.close")}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" loading={loading} onClick={() => void load()}>{t("cluster.log.refresh")}</Button>
            <Button variant="primary" onClick={onDismiss}>{t("common.close")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        {summary}
        {error ? <Alert type="error" header={t("cluster.log.loadFailed")}>{error}</Alert> : null}
        <Container header={<Header variant="h3" counter={loading ? undefined : `(${lines.length})`}>{t("cluster.log.output")}</Header>}>
          <LogViewer lines={lines} loading={loading && !lines.length} loadingText={t("cluster.log.loading")} empty={t("cluster.log.empty")} ariaLabel={header} maxHeight={420} />
        </Container>
      </SpaceBetween>
    </Modal>
  );
}
