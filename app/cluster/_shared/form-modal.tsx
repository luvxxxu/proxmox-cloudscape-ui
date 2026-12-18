"use client";

import { type ReactNode, useId } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Form from "@cloudscape-design/components/form";
import Modal, { type ModalProps } from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useTranslation } from "@/app/lib/use-translation";

/**
 * Modal with a form: the header names the action, the footer has Cancel (link) and the primary
 * action, and pressing Enter in a field submits. Server errors show in the form error slot.
 */
export function FormModal({ header, submitLabel, onSubmit, onDismiss, submitting, errorText, size, children }: {
  header: string;
  submitLabel: string;
  onSubmit: () => void;
  onDismiss: () => void;
  submitting?: boolean;
  errorText?: ReactNode;
  size?: ModalProps.Size;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const formId = useId();
  return (
    <Modal
      visible
      size={size}
      header={header}
      closeAriaLabel={t("common.close")}
      onDismiss={() => { if (!submitting) onDismiss(); }}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" formAction="none" disabled={submitting} onClick={onDismiss}>{t("common.cancel")}</Button>
            <Button variant="primary" form={formId} loading={submitting}>{submitLabel}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form id={formId} onSubmit={(event) => { event.preventDefault(); if (!submitting) onSubmit(); }}>
        <Form errorText={errorText} errorIconAriaLabel={t("common.error")}>
          {children}
        </Form>
      </form>
    </Modal>
  );
}
