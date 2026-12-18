"use client";

import { useId, type ReactNode } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Form from "@cloudscape-design/components/form";
import Modal, { type ModalProps } from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useTranslation } from "@/app/lib/use-translation";

/**
 * Modal edit flow: the header names the action, the body is a form (Enter submits it), and the footer has
 * Cancel (link) and the primary action. Server errors show as the form-level error.
 */
export default function FormModal({ visible, header, submitLabel, loading, error, size, onDismiss, onSubmit, children }: {
  visible: boolean;
  header: string;
  submitLabel: string;
  loading: boolean;
  error?: string | null;
  size?: ModalProps.Size;
  onDismiss: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const close = () => { if (!loading) onDismiss(); };
  return (
    <Modal
      visible={visible}
      header={header}
      size={size}
      onDismiss={close}
      closeAriaLabel={t("common.close")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" formAction="none" disabled={loading} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" form={formId} loading={loading}>{submitLabel}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form id={formId} noValidate onSubmit={(event) => { event.preventDefault(); if (!loading) onSubmit(); }}>
        <Form errorText={error || undefined} errorIconAriaLabel={t("common.error")}>
          <SpaceBetween size="m">{children}</SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
