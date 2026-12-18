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
import { formatMessage } from "./collection-states";

export interface DeleteModalProps {
  visible: boolean;
  /** Modal title, "Delete [resource type]", for example "Delete virtual machine" or "Delete 3 virtual machines". */
  header: string;
  /** Names or IDs of the resources being deleted. One name is shown inline; several are listed. */
  resourceNames: string[];
  /** Consequences of the deletion, shown in a warning alert (for example, disks that are destroyed too). */
  consequences?: ReactNode;
  /** Extra form controls such as "Also delete unreferenced disks". */
  children?: ReactNode;
  /**
   * High-severity deletions (resources that can't be recreated, or that can break running workloads)
   * require typing the confirmation word. Low-severity deletions use simple confirmation.
   */
  requireConfirmation?: boolean;
  /** Verb used in the title and primary button when it isn't "Delete" (for example "Remove"). */
  actionLabel?: string;
  loading?: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
}

/**
 * Cloudscape delete pattern: "Delete [type]" title, "Permanently delete X? You can't undo this action.",
 * an optional warning alert with consequences, an optional "confirm" input for high-severity deletions,
 * and Cancel (link) plus Delete (primary) buttons.
 */
export default function DeleteModal({ visible, header, resourceNames, consequences, children, requireConfirmation = false, actionLabel, loading = false, onDismiss, onConfirm }: DeleteModalProps) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState("");
  const phrase = t("common.confirmPhrase");
  const confirmed = !requireConfirmation || typed.trim().toLowerCase() === phrase.toLowerCase();
  const close = () => { if (!loading) { setTyped(""); onDismiss(); } };
  const confirm = () => { if (confirmed && !loading) onConfirm(); };
  const single = resourceNames.length === 1;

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
            <Button variant="primary" loading={loading} disabled={!confirmed} onClick={confirm}>{actionLabel ?? t("common.delete")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      {visible && <form onSubmit={(event) => { event.preventDefault(); confirm(); }}>
        <SpaceBetween size="m">
          {single ? (
            <Box variant="span">
              {formatMessage(t("common.permanentlyDeleteOne"), { name: "\u0000" }).split("\u0000").map((part, index) => (
                index === 0 ? <span key={index}>{part}</span> : <span key={index}><Box variant="span" fontWeight="bold">{resourceNames[0]}</Box>{part}</span>
              ))}
            </Box>
          ) : (
            <SpaceBetween size="xs">
              <Box variant="span">{formatMessage(t("common.permanentlyDeleteMany"), { count: resourceNames.length })}</Box>
              <ul style={{ margin: 0, paddingInlineStart: 20 }}>
                {resourceNames.map((name) => <li key={name}><Box variant="span" fontWeight="bold">{name}</Box></li>)}
              </ul>
            </SpaceBetween>
          )}
          {consequences && <Alert type="warning">{consequences}</Alert>}
          {children}
          {requireConfirmation && (
            <FormField label={formatMessage(t("common.typeToConfirm"), { phrase })}>
              <Input value={typed} onChange={({ detail }) => setTyped(detail.value)} placeholder={phrase} ariaRequired autoFocus />
            </FormField>
          )}
        </SpaceBetween>
      </form>}
    </Modal>
  );
}
