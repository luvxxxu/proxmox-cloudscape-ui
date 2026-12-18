"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal, { type ModalProps } from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { EmptyState } from "@/app/components/collection-states";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";

export const FORM_HEADERS = { "Content-Type": "application/x-www-form-urlencoded" };

/** API path for a node resource, for example nodePath("pve1", "dns") -> /api/proxmox/nodes/pve1/dns. */
export function nodePath(node: string, suffix: string) {
  return `/api/proxmox/nodes/${encodeURIComponent(node)}/${suffix}`;
}

/** Send a form-encoded mutation to the Proxmox API. */
export function mutate<T = unknown>(path: string, method: "POST" | "PUT" | "DELETE", params: Record<string, string> | URLSearchParams = {}) {
  const body = params instanceof URLSearchParams ? params : new URLSearchParams(params);
  return requestResource<T>(path, { method, headers: FORM_HEADERS, body: body.toString() });
}

export function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export interface NodeResource<T> {
  data?: T;
  loading: boolean;
  loaded: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Load one node resource when its section first renders (tabs render lazily), and again when the
 * path or the page refresh token changes. A failed load keeps its error until the user retries, and
 * a response that arrives after a newer request started is ignored.
 */
export function useNodeResource<T>(path: string, fallbackError: string, refreshToken = 0): NodeResource<T> {
  const [state, setState] = useState<{ data?: T; loading: boolean; loaded: boolean; error: string | null }>({ loading: true, loaded: false, error: null });
  const sequence = useRef(0);
  const fallback = useRef(fallbackError);
  useEffect(() => { fallback.current = fallbackError; }, [fallbackError]);

  const reload = useCallback(async () => {
    const request = ++sequence.current;
    setState((current) => (current.loading ? current : { ...current, loading: true }));
    try {
      const data = await requestResource<T>(path);
      if (request !== sequence.current) return;
      setState({ data, loading: false, loaded: true, error: null });
    } catch (loadError) {
      if (request !== sequence.current) return;
      setState((current) => ({ ...current, loading: false, error: errorMessage(loadError, fallback.current) }));
    }
  }, [path]);

  useEffect(() => {
    // Start the external request on mount, on a new path, and on an explicit page refresh.
    void reload();
  }, [reload, refreshToken]);
  // Invalidate in-flight responses when the section unmounts.
  useEffect(() => () => { sequence.current += 1; }, []);

  return { ...state, reload };
}

/** Section-level load error with a retry action. */
export function SectionError({ header, error, onRetry }: { header: string; error: string | null | undefined; onRetry: () => void }) {
  const { t } = useTranslation();
  if (!error) return null;
  return (
    <Alert type="error" header={header} action={<Button onClick={onRetry}>{t("common.retry")}</Button>}>
      {error}
    </Alert>
  );
}

/** Empty state for read-only embedded tables. */
export function TableEmpty({ title, description }: { title: string; description?: ReactNode }) {
  return <EmptyState title={title} description={description} />;
}

/** Preformatted text block (hosts file, S.M.A.R.T. text output). */
export function Preformatted({ children }: { children: ReactNode }) {
  return (
    <Box variant="pre" fontSize="body-s" margin="n">
      {children}
    </Box>
  );
}

/** Edit modal: the action is the title, Cancel (link) and Save (primary), Enter submits the form. */
export function EditModal({ header, saving, error, onDismiss, onSave, children, primaryLabel, size }: {
  header: string;
  saving: boolean;
  primaryLabel?: string;
  size?: ModalProps.Size;
  error: string | null;
  onDismiss: () => void;
  onSave: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const close = () => { if (!saving) onDismiss(); };
  return (
    <Modal
      visible
      onDismiss={close}
      header={header}
      size={size}
      closeAriaLabel={t("common.close")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={saving} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={saving} onClick={onSave}>{primaryLabel ?? t("nodeDetail.edit.save")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); onSave(); }}>
        <SpaceBetween size="m">
          {error ? <Alert type="error">{error}</Alert> : null}
          {children}
        </SpaceBetween>
      </form>
    </Modal>
  );
}
