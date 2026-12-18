"use client";

import { type ReactNode, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useTranslation } from "@/app/lib/use-translation";

export interface TypedConfirmation {
  /** Value the user must enter exactly, for example a disk path. */
  expected: string;
  label: string;
  description?: string;
}

/**
 * Confirmation modal for destructive or disruptive actions that aren't deletions (reboot, wipe disk,
 * remove subscription). It follows the delete pattern: the action is the title, the body names the
 * resource and the outcome, consequences go in a warning alert, high-severity actions require a typed
 * confirmation, and the footer has Cancel (link) and the action verb (primary).
 */
export default function ConfirmActionModal({ visible, header, children, consequences, confirmation, actionLabel, loading = false, error, onDismiss, onConfirm }: {
  visible: boolean;
  header: string;
  children: ReactNode;
  consequences?: ReactNode;
  confirmation?: TypedConfirmation;
  actionLabel: string;
  loading?: boolean;
  error?: string | null;
  onDismiss: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState("");
  const confirmed = !confirmation || typed === confirmation.expected;
  const close = () => { if (!loading) { setTyped(""); onDismiss(); } };
  const confirm = () => { if (confirmed && !loading) onConfirm(); };

  return (
    <Modal
      visible={visible}
      onDismiss={close}
      header={header}
      closeAriaLabel={t("common.close")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={loading} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={loading} disabled={!confirmed} onClick={confirm}>{actionLabel}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); confirm(); }}>
        <SpaceBetween size="m">
          <Box variant="span">{children}</Box>
          {consequences && <Alert type="warning">{consequences}</Alert>}
          {confirmation && (
            <FormField label={confirmation.label} description={confirmation.description}>
              <Input value={typed} disabled={loading} onChange={({ detail }) => setTyped(detail.value)} placeholder={confirmation.expected} autoComplete={false} ariaRequired />
            </FormField>
          )}
          {error && <Alert type="error">{error}</Alert>}
        </SpaceBetween>
      </form>
    </Modal>
  );
}

/** Render a translated sentence with one bold placeholder, for example "Reboot node {name}?". */
export function BoldName({ template, name }: { template: string; name: string }) {
  const [before, after = ""] = template.split("{name}");
  return <>{before}<Box variant="span" fontWeight="bold">{name}</Box>{after}</>;
}
