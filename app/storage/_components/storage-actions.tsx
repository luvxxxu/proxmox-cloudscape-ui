"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Multiselect from "@cloudscape-design/components/multiselect";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import DeleteModal from "@/app/components/delete-modal";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { storageTypeLabel } from "./storage-data";

type StorageType = "dir" | "nfs" | "cifs" | "lvm" | "lvmthin" | "zfspool";
type ContentType = "images" | "rootdir" | "vztmpl" | "iso" | "backup" | "snippets";
type Translate = (key: string) => string;

interface PveStorageConfig {
  storage: string;
  type: string;
  content?: string;
  nodes?: string;
  disable?: boolean | number | string;
  path?: string;
  server?: string;
  export?: string;
  options?: string;
  share?: string;
  username?: string;
  domain?: string;
  vgname?: string;
  base?: string;
  thinpool?: string;
  pool?: string;
  blocksize?: string;
}

export interface StorageFormState {
  storageId: string;
  type: string;
  content: ContentType[];
  nodes: string[];
  enabled: boolean;
  path: string;
  server: string;
  exportPath: string;
  nfsVersion: string;
  share: string;
  username: string;
  password: string;
  domain: string;
  volumeGroup: string;
  baseStorage: string;
  baseVolume: string;
  thinPool: string;
  pool: string;
  blocksize: string;
  nfsOptions: string;
}

type FormErrors = Partial<Record<keyof StorageFormState, string>>;

const STORAGE_TYPES: StorageType[] = ["dir", "nfs", "cifs", "lvm", "lvmthin", "zfspool"];
const ALL_CONTENT_TYPES: ContentType[] = ["images", "rootdir", "vztmpl", "iso", "backup", "snippets"];
const FILE_CONTENT_TYPES: ContentType[] = ["images", "rootdir", "vztmpl", "iso", "backup", "snippets"];
const BLOCK_CONTENT_TYPES: ContentType[] = ["images", "rootdir"];
const NFS_VERSIONS = ["3", "4", "4.1", "4.2"];
// Proxmox VE storage ID format (pve-storage-id).
const STORAGE_ID_PATTERN = /^[a-z][a-z0-9\-_.]*[a-z0-9]$/i;

function getSupportedContentTypes(type: string): ContentType[] {
  if (type === "dir" || type === "nfs" || type === "cifs") return FILE_CONTENT_TYPES;
  if (type === "lvm" || type === "lvmthin" || type === "zfspool") return BLOCK_CONTENT_TYPES;
  return [];
}

export function createDefaultForm(): StorageFormState {
  return {
    storageId: "",
    type: "",
    content: [],
    nodes: [],
    enabled: true,
    path: "",
    server: "",
    exportPath: "",
    nfsVersion: "",
    share: "",
    username: "",
    password: "",
    domain: "",
    volumeGroup: "",
    baseStorage: "",
    baseVolume: "",
    thinPool: "",
    pool: "",
    blocksize: "",
    nfsOptions: "",
  };
}

function normalizeContent(content?: string): ContentType[] {
  return (content ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry): entry is ContentType => ALL_CONTENT_TYPES.includes(entry as ContentType));
}

function parseNfsVersion(options?: string) {
  const match = options?.match(/(?:^|,)vers=(3|4|4\.1|4\.2)(?:,|$)/);
  return match?.[1] ?? "";
}

function removeNfsVersion(options?: string) {
  return (options ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry && !entry.startsWith("vers="))
    .join(",");
}

function isDisabledValue(value: PveStorageConfig["disable"]) {
  return value === true || value === 1 || value === "1";
}

function storageConfigToForm(config: PveStorageConfig, fallback: { storage: string; type: string; content: string }): StorageFormState {
  const [baseStorage = "", baseVolume = ""] = (config.base ?? "").split(":", 2);
  return {
    storageId: config.storage ?? fallback.storage,
    type: config.type ?? fallback.type,
    content: normalizeContent(config.content ?? fallback.content),
    nodes: (config.nodes ?? "").split(",").map((node) => node.trim()).filter(Boolean),
    enabled: !isDisabledValue(config.disable),
    path: config.path ?? "",
    server: config.server ?? "",
    exportPath: config.export ?? "",
    nfsVersion: parseNfsVersion(config.options),
    share: config.share ?? "",
    username: config.username ?? "",
    password: "",
    domain: config.domain ?? "",
    volumeGroup: config.vgname ?? "",
    baseStorage,
    baseVolume,
    thinPool: config.thinpool ?? "",
    pool: config.pool ?? "",
    blocksize: config.blocksize ?? "",
    nfsOptions: config.options ?? "",
  };
}

function validateStorageForm(form: StorageFormState, mode: "create" | "edit", t: Translate): FormErrors {
  const errors: FormErrors = {};
  const required = (key: keyof StorageFormState, messageKey: string) => {
    const value = form[key];
    if (typeof value === "string" && !value.trim()) errors[key] = t(messageKey);
  };
  if (mode === "create") {
    const storageId = form.storageId.trim();
    if (!storageId) errors.storageId = t("storage.storageIdRequired");
    else if (!STORAGE_ID_PATTERN.test(storageId)) errors.storageId = t("storage.form.storageIdInvalid");
  }
  if (!form.type) errors.type = t("storage.form.typeRequired");
  if (form.content.length === 0) errors.content = t("storage.contentTypesRequired");
  if (form.type === "dir") required("path", "storage.pathRequired");
  if (form.type === "nfs") {
    required("server", "storage.serverRequired");
    required("exportPath", "storage.exportRequired");
  }
  if (form.type === "cifs") {
    required("server", "storage.serverRequired");
    required("share", "storage.shareRequired");
  }
  if (form.type === "lvm") {
    required("volumeGroup", "storage.volumeGroupRequired");
    if (!!form.baseStorage.trim() !== !!form.baseVolume.trim()) {
      errors[form.baseStorage.trim() ? "baseVolume" : "baseStorage"] = t("storage.baseVolumeRequired");
    }
  }
  if (form.type === "lvmthin") {
    required("volumeGroup", "storage.volumeGroupRequired");
    required("thinPool", "storage.thinPoolRequired");
  }
  if (form.type === "zfspool") required("pool", "storage.poolRequired");
  return errors;
}

/** Request parameters for POST /storage (create) and PUT /storage/{id} (edit). Call after validation. */
function buildStoragePayload(form: StorageFormState, mode: "create" | "edit"): URLSearchParams {
  const type = form.type;
  const nodes = form.nodes.map((node) => node.trim()).filter(Boolean).join(",");
  const body = new URLSearchParams();
  const deleteFields: string[] = [];

  if (mode === "create") {
    body.set("storage", form.storageId.trim());
    body.set("type", type);
  }
  body.set("content", form.content.join(","));
  body.set("disable", form.enabled ? "0" : "1");
  if (nodes) body.set("nodes", nodes);
  else if (mode === "edit") deleteFields.push("nodes");

  if (type === "dir") body.set("path", form.path.trim());

  if (type === "nfs") {
    body.set("server", form.server.trim());
    body.set("export", form.exportPath.trim());
    const remainingOptions = removeNfsVersion(form.nfsOptions);
    const options = [form.nfsVersion ? `vers=${form.nfsVersion}` : "", remainingOptions].filter(Boolean).join(",");
    if (options) body.set("options", options);
    else if (mode === "edit") deleteFields.push("options");
  }

  if (type === "cifs") {
    const username = form.username.trim();
    const domain = form.domain.trim();
    body.set("server", form.server.trim());
    body.set("share", form.share.trim());
    if (username) body.set("username", username);
    else if (mode === "edit") deleteFields.push("username");
    if (domain) body.set("domain", domain);
    else if (mode === "edit") deleteFields.push("domain");
    if (form.password.trim()) body.set("password", form.password);
  }

  if (type === "lvm") {
    const baseStorage = form.baseStorage.trim();
    const baseVolume = form.baseVolume.trim();
    body.set("vgname", form.volumeGroup.trim());
    if (baseStorage && baseVolume) body.set("base", `${baseStorage}:${baseVolume}`);
    else if (mode === "edit") deleteFields.push("base");
  }

  if (type === "lvmthin") {
    body.set("vgname", form.volumeGroup.trim());
    body.set("thinpool", form.thinPool.trim());
  }

  if (type === "zfspool") {
    const blocksize = form.blocksize.trim();
    body.set("pool", form.pool.trim());
    if (blocksize) body.set("blocksize", blocksize);
    else if (mode === "edit") deleteFields.push("blocksize");
  }

  if (mode === "edit" && deleteFields.length > 0) body.set("delete", deleteFields.join(","));
  return body;
}

function optionValue(option: SelectProps.Option | null) {
  return typeof option?.value === "string" ? option.value : "";
}

function StorageFormModal({ mode, initial, storageId, nodeNames, onDismiss, onSaved }: {
  mode: "create" | "edit";
  initial: StorageFormState;
  storageId?: string;
  nodeNames: string[];
  onDismiss: () => void;
  onSaved: (storageId: string) => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setValue = <K extends keyof StorageFormState>(key: K, value: StorageFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const typeOptions = useMemo<SelectProps.Option[]>(
    () => STORAGE_TYPES.map((type) => ({ label: storageTypeLabel(type, t), value: type })),
    [t],
  );
  const selectedType = typeOptions.find((option) => option.value === form.type)
    ?? (form.type ? { label: storageTypeLabel(form.type, t), value: form.type } : null);
  const nfsOptions = NFS_VERSIONS.map((version) => ({ label: version, value: version }));
  const nodeOptions = useMemo(
    () => [...new Set([...nodeNames, ...initial.nodes])].sort().map((node) => ({ label: node, value: node })),
    [initial.nodes, nodeNames],
  );
  const supported = new Set(getSupportedContentTypes(form.type));

  const close = () => {
    if (!submitting) onDismiss();
  };

  const submit = async () => {
    if (submitting) return;
    const nextErrors = validateStorageForm(form, mode, t);
    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.values(nextErrors).some(Boolean)) return;
    const id = mode === "create" ? form.storageId.trim() : storageId ?? form.storageId;
    try {
      setSubmitting(true);
      const body = buildStoragePayload(form, mode);
      await requestResource<string>(mode === "create" ? "/api/proxmox/storage" : `/api/proxmox/storage/${encodeURIComponent(id)}`, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      onSaved(id);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : t(mode === "create" ? "storage.createFailed" : "storage.updateFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  const textField = (key: keyof StorageFormState, labelKey: string, placeholderKey: string, options: { type?: "password"; description?: string; optional?: boolean } = {}) => (
    <FormField
      label={options.optional ? <>{t(labelKey)} <i>{t("storage.form.optional")}</i></> : t(labelKey)}
      description={options.description}
      errorText={errors[key]}
    >
      <Input
        type={options.type}
        value={form[key] as string}
        placeholder={t(placeholderKey)}
        onChange={({ detail }) => setValue(key, detail.value as never)}
      />
    </FormField>
  );

  const typeFields = (): ReactNode => {
    switch (form.type) {
      case "dir":
        return textField("path", "storage.path", "storage.pathPlaceholder", { description: t("storage.form.pathDescription") });
      case "nfs":
        return (
          <ColumnLayout columns={2}>
            {textField("server", "storage.server", "storage.serverPlaceholder")}
            {textField("exportPath", "storage.export_", "storage.exportPlaceholder")}
            <FormField label={<>{t("storage.nfsVersion")} <i>{t("storage.form.optional")}</i></>}>
              <Select
                selectedOption={nfsOptions.find((option) => option.value === form.nfsVersion) ?? null}
                options={nfsOptions}
                placeholder={t("storage.selectNfsVersion")}
                onChange={({ detail }) => setValue("nfsVersion", optionValue(detail.selectedOption))}
              />
            </FormField>
          </ColumnLayout>
        );
      case "cifs":
        return (
          <ColumnLayout columns={2}>
            {textField("server", "storage.server", "storage.serverPlaceholder")}
            {textField("share", "storage.share", "storage.sharePlaceholder")}
            {textField("username", "storage.username", "storage.usernamePlaceholder", { optional: true })}
            {textField("password", "storage.password", "storage.form.passwordPlaceholder", { type: "password", optional: true, description: mode === "edit" ? t("storage.form.passwordKeep") : undefined })}
            {textField("domain", "storage.domain", "storage.domainPlaceholder", { optional: true })}
          </ColumnLayout>
        );
      case "lvm":
        return (
          <ColumnLayout columns={2}>
            {textField("volumeGroup", "storage.volumeGroup", "storage.volumeGroupPlaceholder")}
            <div />
            {textField("baseStorage", "storage.baseStorage", "storage.baseStoragePlaceholder", { optional: true })}
            {textField("baseVolume", "storage.baseVolume", "storage.baseVolumePlaceholder", { optional: true })}
          </ColumnLayout>
        );
      case "lvmthin":
        return (
          <ColumnLayout columns={2}>
            {textField("volumeGroup", "storage.volumeGroup", "storage.volumeGroupPlaceholder")}
            {textField("thinPool", "storage.thinPool", "storage.thinPoolPlaceholder")}
          </ColumnLayout>
        );
      case "zfspool":
        return (
          <ColumnLayout columns={2}>
            {textField("pool", "storage.pool", "storage.poolPlaceholder")}
            {textField("blocksize", "storage.blocksize", "storage.blocksizePlaceholder", { optional: true })}
          </ColumnLayout>
        );
      default:
        return null;
    }
  };

  return (
    <Modal
      visible
      size="large"
      onDismiss={close}
      closeAriaLabel={t("common.close")}
      header={mode === "create" ? t("storage.form.createTitle") : t("storage.editStorageModalTitle")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>
              {mode === "create" ? t("storage.form.createSubmit") : t("storage.form.saveChanges")}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Form errorText={submitError} errorIconAriaLabel={t("common.error")}>
          <SpaceBetween size="l">
            <ColumnLayout columns={2}>
              <FormField
                label={t("storage.storageId")}
                description={mode === "create" ? t("storage.form.storageIdDescription") : undefined}
                errorText={errors.storageId}
              >
                <Input
                  value={form.storageId}
                  placeholder={t("storage.form.storageIdPlaceholder")}
                  disabled={mode === "edit"}
                  onChange={({ detail }) => setValue("storageId", detail.value)}
                />
              </FormField>
              <FormField label={t("storage.storageType")} errorText={errors.type}>
                <Select
                  selectedOption={selectedType}
                  options={typeOptions}
                  placeholder={t("storage.form.typePlaceholder")}
                  disabled={mode === "edit"}
                  onChange={({ detail }) => {
                    const type = optionValue(detail.selectedOption);
                    const allowed = new Set(getSupportedContentTypes(type));
                    setForm((current) => ({ ...current, type, content: current.content.filter((entry) => allowed.has(entry)) }));
                    setErrors((current) => ({ ...current, type: undefined }));
                  }}
                />
              </FormField>
            </ColumnLayout>

            <FormField
              label={t("storage.contentTypes")}
              info={<InfoLink helpId="storage.contentTypes" />}
              description={form.type ? t("storage.form.contentDescription") : t("storage.form.contentChooseType")}
              errorText={errors.content}
            >
              <ColumnLayout columns={3}>
                {ALL_CONTENT_TYPES.map((contentType) => (
                  <Checkbox
                    key={contentType}
                    checked={form.content.includes(contentType)}
                    disabled={!supported.has(contentType)}
                    onChange={({ detail }) => setValue(
                      "content",
                      detail.checked
                        ? [...form.content.filter((entry) => entry !== contentType), contentType]
                        : form.content.filter((entry) => entry !== contentType),
                    )}
                  >
                    {t(`storage.contentLabels.${contentType}`)}
                  </Checkbox>
                ))}
              </ColumnLayout>
            </FormField>

            {typeFields()}

            <FormField label={<>{t("storage.nodes")} <i>{t("storage.form.optional")}</i></>} description={t("storage.form.nodesDescription")}>
              <Multiselect
                selectedOptions={nodeOptions.filter((option) => form.nodes.includes(option.value))}
                options={nodeOptions}
                placeholder={t("storage.form.allNodes")}
                deselectAriaLabel={(option) => formatMessage(t("storage.form.removeNode"), { name: option.label ?? "" })}
                onChange={({ detail }) => setValue("nodes", detail.selectedOptions.map((option) => option.value ?? "").filter(Boolean))}
              />
            </FormField>

            <Checkbox
              checked={form.enabled}
              description={t("storage.form.enabledDescription")}
              onChange={({ detail }) => setValue("enabled", detail.checked)}
            >
              {t("storage.form.enabled")}
            </Checkbox>
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}

/**
 * Add, edit, and delete storage. Shared by the storage list and the storage details page.
 * Render `modals` once in the page.
 */
export function useStorageActions({ nodeNames, onChanged, onDeleted }: {
  nodeNames: string[];
  onChanged: () => void | Promise<void>;
  onDeleted?: (storageId: string) => void;
}) {
  const { t } = useTranslation();
  const { addError, addSuccess } = useNotifications();
  const [formTarget, setFormTarget] = useState<{ mode: "create" | "edit"; initial: StorageFormState; storageId?: string; key: number } | null>(null);
  const [loadingEdit, setLoadingEdit] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreate = useCallback(() => {
    setFormTarget({ mode: "create", initial: createDefaultForm(), key: Date.now() });
  }, []);

  const openEdit = useCallback(async (storage: { storage: string; type: string; content: string }) => {
    try {
      setLoadingEdit(storage.storage);
      const config = await requestResource<PveStorageConfig>(`/api/proxmox/storage/${encodeURIComponent(storage.storage)}`);
      setFormTarget({ mode: "edit", initial: storageConfigToForm(config, storage), storageId: storage.storage, key: Date.now() });
    } catch (error) {
      addError(error instanceof Error ? error.message : t("storage.updateFailed"));
    } finally {
      setLoadingEdit(null);
    }
  }, [addError, t]);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await requestResource<string>(`/api/proxmox/storage/${encodeURIComponent(deleteTarget)}`, { method: "DELETE" });
      addSuccess(formatMessage(t("storage.deleteSuccess"), { id: deleteTarget }));
      setDeleteTarget(null);
      if (onDeleted) onDeleted(deleteTarget);
      else await onChanged();
    } catch (error) {
      addError(error instanceof Error ? error.message : t("storage.deleteFailed"));
    } finally {
      setDeleting(false);
    }
  }, [addError, addSuccess, deleteTarget, onChanged, onDeleted, t]);

  const modals = (
    <>
      {formTarget ? (
        <StorageFormModal
          key={formTarget.key}
          mode={formTarget.mode}
          initial={formTarget.initial}
          storageId={formTarget.storageId}
          nodeNames={nodeNames}
          onDismiss={() => setFormTarget(null)}
          onSaved={(id) => {
            addSuccess(formatMessage(t(formTarget.mode === "create" ? "storage.createSuccess" : "storage.updateSuccess"), { id }));
            setFormTarget(null);
            void onChanged();
          }}
        />
      ) : null}
      <DeleteModal
        visible={deleteTarget !== null}
        header={t("storage.deleteStorageModalTitle")}
        resourceNames={deleteTarget ? [deleteTarget] : []}
        consequences={t("storage.deleteConsequences")}
        requireConfirmation
        loading={deleting}
        onDismiss={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );

  return { openCreate, openEdit, openDelete: setDeleteTarget, loadingEdit, modals };
}
