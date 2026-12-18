"use client";

import { useCallback, useState } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import DeleteModal from "@/app/components/delete-modal";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { POOL_ID_PATTERN, poolPath, type PoolRecord } from "./pool-data";

function PoolFormModal({ mode, pool, onDismiss, onSaved }: {
  mode: "create" | "edit";
  pool?: PoolRecord;
  onDismiss: () => void;
  onSaved: (poolid: string) => void;
}) {
  const { t } = useTranslation();
  const [poolId, setPoolId] = useState(pool?.poolid ?? "");
  const [comment, setComment] = useState(pool?.comment ?? "");
  const [poolIdError, setPoolIdError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const close = () => {
    if (!submitting) onDismiss();
  };

  const submit = async () => {
    if (submitting) return;
    const id = mode === "create" ? poolId.trim() : pool?.poolid ?? "";
    if (mode === "create") {
      const error = !id ? t("pools.poolIdRequired") : POOL_ID_PATTERN.test(id) ? undefined : t("pools.form.poolIdInvalid");
      setPoolIdError(error);
      if (error) return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      const body = new URLSearchParams();
      if (mode === "create") {
        body.set("poolid", id);
        if (comment.trim()) body.set("comment", comment.trim());
      } else {
        body.set("comment", comment.trim());
      }
      await requestResource<string>(mode === "create" ? "/api/proxmox/pools" : poolPath(id), {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      onSaved(id);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : t(mode === "create" ? "pools.createFailed" : "pools.updateFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible
      onDismiss={close}
      closeAriaLabel={t("common.close")}
      header={mode === "create" ? t("pools.createModalTitle") : t("pools.editModalTitleFallback")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>
              {mode === "create" ? t("pools.createPool") : t("pools.form.saveChanges")}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Form errorText={submitError} errorIconAriaLabel={t("common.error")}>
          <SpaceBetween size="m">
            <FormField
              label={t("pools.columns.name")}
              description={mode === "create" ? t("pools.form.poolIdDescription") : undefined}
              constraintText={mode === "create" ? t("pools.form.poolIdConstraint") : undefined}
              errorText={poolIdError}
            >
              <Input
                value={poolId}
                disabled={mode === "edit"}
                placeholder={t("pools.form.poolIdPlaceholder")}
                onChange={({ detail }) => { setPoolId(detail.value); setPoolIdError(undefined); }}
              />
            </FormField>
            <FormField label={<>{t("pools.comment")} <i>{t("pools.form.optional")}</i></>}>
              <Textarea value={comment} rows={2} placeholder={t("pools.commentPlaceholder")} onChange={({ detail }) => setComment(detail.value)} />
            </FormField>
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}

/** Create, edit, and delete resource pools. Shared by the pool list and the pool details page. */
export function usePoolActions({ onChanged, onDeleted }: { onChanged: () => void | Promise<void>; onDeleted?: (poolid: string) => void }) {
  const { t } = useTranslation();
  const { addError, addSuccess } = useNotifications();
  const [formTarget, setFormTarget] = useState<{ mode: "create" | "edit"; pool?: PoolRecord; key: number } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PoolRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await requestResource<string>(poolPath(deleteTarget.poolid), {
        method: "DELETE",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(),
      });
      addSuccess(formatMessage(t("pools.deleteSuccess"), { poolid: deleteTarget.poolid }));
      setDeleteTarget(null);
      if (onDeleted) onDeleted(deleteTarget.poolid);
      else await onChanged();
    } catch (error) {
      addError(error instanceof Error ? error.message : t("pools.deleteFailed"));
    } finally {
      setDeleting(false);
    }
  }, [addError, addSuccess, deleteTarget, onChanged, onDeleted, t]);

  const modals = (
    <>
      {formTarget ? (
        <PoolFormModal
          key={formTarget.key}
          mode={formTarget.mode}
          pool={formTarget.pool}
          onDismiss={() => setFormTarget(null)}
          onSaved={(poolid) => {
            addSuccess(formatMessage(t(formTarget.mode === "create" ? "pools.createSuccess" : "pools.updateSuccess"), { poolid }));
            setFormTarget(null);
            void onChanged();
          }}
        />
      ) : null}
      <DeleteModal
        visible={deleteTarget !== null}
        header={t("pools.deleteModalTitle")}
        resourceNames={deleteTarget ? [deleteTarget.poolid] : []}
        consequences={deleteTarget && deleteTarget.members.length > 0
          ? formatMessage(t("pools.deleteMembersConsequences"), { count: deleteTarget.members.length })
          : t("pools.deleteConsequences")}
        requireConfirmation={(deleteTarget?.members.length ?? 0) > 0}
        loading={deleting}
        onDismiss={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );

  return {
    openCreate: () => setFormTarget({ mode: "create", key: Date.now() }),
    openEdit: (pool: PoolRecord) => setFormTarget({ mode: "edit", pool, key: Date.now() }),
    openDelete: setDeleteTarget,
    modals,
  };
}
