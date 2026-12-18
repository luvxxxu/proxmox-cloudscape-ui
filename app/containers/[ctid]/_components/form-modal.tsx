"use client";

import type { ReactNode } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Modal, { type ModalProps } from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useTranslation } from "@/app/lib/use-translation";

/**
 * Modal with a form: the header names the action, the footer holds Cancel (link) and the primary
 * action, and Enter in a field submits. A request error is shown in an alert in the modal content.
 */
export default function FormModal({ visible, header, submitLabel, loading = false, error, errorHeader, size, onDismiss, onSubmit, children }: {
  visible: boolean;
  header: string;
  submitLabel: string;
  loading?: boolean;
  error?: string | null;
  errorHeader?: string;
  size?: ModalProps.Size;
  onDismiss: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const dismiss = () => { if (!loading) onDismiss(); };
  const submit = () => { if (!loading) onSubmit(); };
  return (
    <Modal
      visible={visible}
      header={header}
      size={size}
      closeAriaLabel={t("common.close")}
      onDismiss={dismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={loading} onClick={dismiss}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={loading} onClick={submit}>{submitLabel}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <SpaceBetween size="m">
          {error ? <Alert type="error" header={errorHeader}>{error}</Alert> : null}
          {children}
        </SpaceBetween>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}
