"use client";

import type { ReactNode } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Form from "@cloudscape-design/components/form";
import Modal, { type ModalProps } from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useTranslation } from "@/app/lib/use-translation";

/**
 * Modal with a form: the header names the action, the footer has Cancel (link) and the primary action,
 * and Enter in a field submits. Validation runs on submit, so the primary button is never disabled.
 */
export default function FormModal({ header, submitLabel, onSubmit, onDismiss, submitting = false, cancelable = false, errorText, size = "medium", children }: {
  header: string;
  submitLabel: string;
  onSubmit: () => void;
  onDismiss: () => void;
  submitting?: boolean;
  /** Keep Cancel available while submitting, for operations the user can abort (for example a browser passkey prompt). */
  cancelable?: boolean;
  errorText?: ReactNode;
  size?: ModalProps.Size;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const canCancel = !submitting || cancelable;
  const submit = () => { if (!submitting) onSubmit(); };
  return (
    <Modal
      visible
      size={size}
      header={header}
      closeAriaLabel={t("common.close")}
      onDismiss={() => { if (canCancel) onDismiss(); }}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={!canCancel} onClick={onDismiss}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={submit}>{submitLabel}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <Form errorText={errorText}>{children}</Form>
        {/* Default button for implicit submission when the form has several fields. */}
        <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
      </form>
    </Modal>
  );
}

/** Field label with the Cloudscape optional marker: "Label - optional". */
export function OptionalLabel({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return <>{children} <i>- {t("permissions.common.optional")}</i></>;
}
