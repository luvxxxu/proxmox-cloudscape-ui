"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import DatePicker from "@cloudscape-design/components/date-picker";
import FormField from "@cloudscape-design/components/form-field";
import Grid from "@cloudscape-design/components/grid";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Modal from "@cloudscape-design/components/modal";
import Pagination from "@cloudscape-design/components/pagination";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EmptyState, NoMatchState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { useTranslation } from "@/app/lib/use-translation";
import { registerWebAuthn } from "@/app/lib/webauthn-client";
import { accessRequest, formRequest } from "./access-api";
import { formatExpireInput, isValidTokenId, makeTotpUri, parseExpireInput } from "./access-data";
import { formatDate, formatTimestamp, headerCounter, matchesFilter, type TfaEntry } from "./_components/access-model";
import { useSelectionLabels } from "./_components/collection";
import FormModal, { OptionalLabel } from "./_components/form-modal";
import { useAccessResource } from "./_components/use-access-data";

type Token = { tokenid: string; comment?: string; expire?: number; privsep?: number | boolean };
type Changed = () => Promise<void> | void;

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : String(cause);
}

function isAbort(cause: unknown) {
  return cause instanceof Error && cause.name === "AbortError";
}

function hasPrivsep(token: Token) {
  return token.privsep !== 0 && token.privsep !== false;
}

function userPathOf(userid: string) {
  return `/api/proxmox/access/users/${encodeURIComponent(userid)}`;
}

function tfaPathOf(userid: string) {
  return `/api/proxmox/access/tfa/${encodeURIComponent(userid)}`;
}

/** Inline copy control for secrets, IDs, and recovery codes. */
function CopyValue({ value, label }: { value: string; label: string }) {
  const { t } = useTranslation();
  return <CopyToClipboard variant="inline" textToCopy={value} copyButtonAriaLabel={label} copySuccessText={t("permissions.common.copied")} copyErrorText={t("permissions.common.copyFailed")} />;
}

/* ------------------------------------------------------------------------------------------------
 * Change password
 * ---------------------------------------------------------------------------------------------- */

/**
 * Changes a user's password through PUT /access/password. Proxmox VE can require the signed-in operator's
 * current password as confirmation. Every password is cleared from state as soon as the change succeeds.
 */
export function ChangePasswordModal({ userid, onDismiss }: { userid: string; onDismiss: () => void }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [errors, setErrors] = useState<{ password?: string; repeat?: string }>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);

  const submit = async () => {
    if (busy.current) return;
    const nextErrors: { password?: string; repeat?: string } = {};
    if (password.length < 8 || password.length > 64) nextErrors.password = t("permissions.changePassword.lengthError");
    else if (password !== repeat) nextErrors.repeat = t("permissions.changePassword.mismatchError");
    setErrors(nextErrors);
    setSubmitError("");
    if (nextErrors.password || nextErrors.repeat) return;
    busy.current = true;
    setSubmitting(true);
    try {
      const params = new URLSearchParams({ userid, password });
      if (confirmation) params.set("confirmation-password", confirmation);
      await accessRequest("/api/proxmox/access/password", formRequest("PUT", params));
      setPassword("");
      setRepeat("");
      setConfirmation("");
      addSuccess(formatMessage(t("permissions.changePassword.success"), { name: userid }));
      onDismiss();
    } catch (cause) {
      setSubmitError(errorMessage(cause));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      header={t("permissions.changePassword.header")}
      submitLabel={t("permissions.changePassword.submit")}
      submitting={submitting}
      errorText={submitError || undefined}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <Alert type="info">{t("permissions.changePassword.info")}</Alert>
        <FormField label={t("permissions.changePassword.user")}>
          <Input value={userid} disabled />
        </FormField>
        <FormField label={t("permissions.changePassword.newPassword")} constraintText={t("permissions.changePassword.constraint")} errorText={errors.password}>
          <Input type="password" autoComplete="new-password" value={password} onChange={({ detail }) => setPassword(detail.value)} />
        </FormField>
        <FormField label={t("permissions.changePassword.repeatPassword")} errorText={errors.repeat}>
          <Input type="password" autoComplete="new-password" value={repeat} onChange={({ detail }) => setRepeat(detail.value)} />
        </FormField>
        <FormField label={<OptionalLabel>{t("permissions.common.operatorPassword")}</OptionalLabel>} description={t("permissions.common.operatorPasswordDescription")}>
          <Input type="password" autoComplete="current-password" value={confirmation} onChange={({ detail }) => setConfirmation(detail.value)} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

/* ------------------------------------------------------------------------------------------------
 * API tokens
 * ---------------------------------------------------------------------------------------------- */

type TokenDialog =
  | { kind: "create" }
  | { kind: "edit"; token: Token }
  | { kind: "regenerate"; token: Token }
  | { kind: "delete"; token: Token };

interface TokenFormState { tokenid: string; comment: string; privsep: boolean; setExpire: boolean; expire: string }

/** Create or edit an API token. Saving a new token returns its secret, which is shown once. */
function TokenFormModal({ userid, token, onDismiss, onSaved }: {
  userid: string;
  token?: Token;
  onDismiss: () => void;
  onSaved: (tokenId: string, secret: { id: string; value: string } | null) => Promise<void>;
}) {
  const { t, language } = useTranslation();
  const mode = token ? "edit" : "create";
  const [form, setForm] = useState<TokenFormState>(() => ({
    tokenid: token?.tokenid ?? "",
    comment: token?.comment ?? "",
    privsep: token ? hasPrivsep(token) : true,
    setExpire: Boolean(token?.expire),
    expire: formatExpireInput(token?.expire),
  }));
  const [errors, setErrors] = useState<{ tokenid?: string; expire?: string }>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const update = (patch: Partial<TokenFormState>) => setForm((current) => ({ ...current, ...patch }));

  const submit = async () => {
    if (busy.current) return;
    const nextErrors: { tokenid?: string; expire?: string } = {};
    if (!isValidTokenId(form.tokenid)) nextErrors.tokenid = t("permissions.tokens.tokenIdError");
    const expiry = parseExpireInput(form.expire);
    if (form.setExpire && !expiry.valid) nextErrors.expire = t("permissions.tokens.expireError");
    setErrors(nextErrors);
    setSubmitError("");
    if (nextErrors.tokenid || nextErrors.expire) return;
    busy.current = true;
    setSubmitting(true);
    try {
      const params = new URLSearchParams();
      params.set("comment", form.comment);
      params.set("privsep", form.privsep ? "1" : "0");
      if (form.setExpire) params.set("expire", expiry.epoch);
      else if (mode === "edit") params.set("expire", "0");
      const path = `${userPathOf(userid)}/token/${encodeURIComponent(form.tokenid)}`;
      const result = await accessRequest<{ "full-tokenid"?: string; value?: string } | null>(path, formRequest(mode === "create" ? "POST" : "PUT", params));
      const fullId = result?.["full-tokenid"] ?? `${userid}!${form.tokenid}`;
      await onSaved(fullId, result?.value ? { id: fullId, value: result.value } : null);
    } catch (cause) {
      setSubmitError(errorMessage(cause));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      header={t(mode === "create" ? "permissions.tokens.createHeader" : "permissions.tokens.editHeader")}
      submitLabel={t(mode === "create" ? "permissions.tokens.create" : "permissions.common.saveChanges")}
      submitting={submitting}
      errorText={submitError || undefined}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField label={t("permissions.tokens.tokenId")} description={mode === "create" ? t("permissions.tokens.tokenIdDescription") : undefined} errorText={errors.tokenid}>
          <Input value={form.tokenid} disabled={mode === "edit"} autoComplete="off" onChange={({ detail }) => update({ tokenid: detail.value })} />
        </FormField>
        <FormField label={<OptionalLabel>{t("permissions.tokens.comment")}</OptionalLabel>}>
          <Input value={form.comment} onChange={({ detail }) => update({ comment: detail.value })} />
        </FormField>
        <FormField label={t("permissions.tokens.privsep")} info={<InfoLink helpId="permissions.tokens" />}>
          <Checkbox checked={form.privsep} description={t("permissions.tokens.privsepDescription")} onChange={({ detail }) => update({ privsep: detail.checked })}>
            {t("permissions.tokens.privsepLabel")}
          </Checkbox>
        </FormField>
        {!form.privsep && <Alert type="warning">{t("permissions.tokens.privsepWarning")}</Alert>}
        <FormField label={t("permissions.tokens.expiration")}>
          <Checkbox checked={form.setExpire} description={t("permissions.tokens.setExpireDescription")} onChange={({ detail }) => update({ setExpire: detail.checked })}>
            {t("permissions.tokens.setExpire")}
          </Checkbox>
        </FormField>
        {form.setExpire && (
          <FormField label={t("permissions.tokens.expireDate")} constraintText={t("permissions.tokens.expireConstraint")} errorText={errors.expire}>
            <DatePicker value={form.expire} format="iso" locale={language} placeholder="YYYY-MM-DD" onChange={({ detail }) => update({ expire: detail.value })} />
          </FormField>
        )}
      </SpaceBetween>
    </FormModal>
  );
}

/** One-time secret display. The secret stays on screen only until the operator acknowledges it. */
function SecretModal({ secret, onDismiss }: { secret: { id: string; value: string }; onDismiss: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal
      visible
      header={t("permissions.tokens.secretHeader")}
      closeAriaLabel={t("common.close")}
      onDismiss={onDismiss}
      footer={<Box float="right"><Button variant="primary" onClick={onDismiss}>{t("permissions.tokens.savedSecret")}</Button></Box>}
    >
      <SpaceBetween size="m">
        <Alert type="warning">{t("permissions.tokens.secretWarning")}</Alert>
        <KeyValuePairs
          columns={1}
          items={[
            { label: t("permissions.tokens.fullTokenId"), value: <CopyValue value={secret.id} label={t("permissions.tokens.copyTokenId")} /> },
            { label: t("permissions.tokens.secret"), value: <CopyValue value={secret.value} label={t("permissions.tokens.copySecret")} /> },
          ]}
        />
      </SpaceBetween>
    </Modal>
  );
}

/** API tokens of one user: create, edit, regenerate the secret, and delete. */
export function ApiTokensPanel({ userid, onChanged }: { userid: string; onChanged?: Changed }) {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const tokensResource = useAccessResource<Token[]>(`${userPathOf(userid)}/token`);
  const tokens = useMemo(() => tokensResource.data ?? [], [tokensResource.data]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dialog, setDialog] = useState<TokenDialog | null>(null);
  const [secret, setSecret] = useState<{ id: string; value: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const selected = tokens.find((token) => token.tokenid === selectedIds[0]) ?? null;
  const ariaLabels = useSelectionLabels<Token>((token) => token.tokenid);

  const refresh = async () => {
    tokensResource.reload();
    await onChanged?.();
  };

  const runAction = async (operation: () => Promise<void>, success: string) => {
    if (busy.current) return;
    busy.current = true;
    setSubmitting(true);
    try {
      await operation();
      setDialog(null);
      addSuccess(success);
      await refresh();
    } catch (cause) {
      addError(errorMessage(cause));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  const deleteToken = (token: Token) => runAction(
    () => accessRequest(`${userPathOf(userid)}/token/${encodeURIComponent(token.tokenid)}`, { method: "DELETE" }).then(() => setSelectedIds([])),
    formatMessage(t("permissions.tokens.deleted"), { name: `${userid}!${token.tokenid}` }),
  );

  const regenerate = (token: Token) => runAction(async () => {
    const params = new URLSearchParams();
    params.set("regenerate", "1");
    const result = await accessRequest<{ "full-tokenid"?: string; value?: string } | null>(`${userPathOf(userid)}/token/${encodeURIComponent(token.tokenid)}`, formRequest("PUT", params));
    if (result?.value) setSecret({ id: result["full-tokenid"] ?? `${userid}!${token.tokenid}`, value: result.value });
  }, formatMessage(t("permissions.tokens.regenerated"), { name: `${userid}!${token.tokenid}` }));

  const expiresLabel = (token: Token) => {
    if (token.expire === undefined) return t("permissions.tokens.sameAsUser");
    return token.expire ? formatDate(token.expire) : t("permissions.common.never");
  };

  return (
    <>
      <Table
        variant="container"
        items={tokens}
        trackBy="tokenid"
        loading={tokensResource.loading}
        loadingText={t("permissions.tokens.loading")}
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedIds(detail.selectedItems.map((token) => token.tokenid))}
        ariaLabels={ariaLabels}
        empty={tokensResource.error
          ? <StatusIndicator type="error">{tokensResource.error}</StatusIndicator>
          : <EmptyState title={t("permissions.tokens.empty")} description={t("permissions.tokens.emptyDescription")} action={<Button onClick={() => setDialog({ kind: "create" })}>{t("permissions.tokens.create")}</Button>} />}
        header={
          <Header
            variant="h2"
            counter={headerCounter(selected ? 1 : 0, tokens.length)}
            description={t("permissions.tokens.description")}
            info={<InfoLink helpId="permissions.tokens" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("permissions.tokens.refresh")} disabled={submitting} onClick={() => void refresh()} />
                <Button disabled={!selected || submitting} onClick={() => selected && setDialog({ kind: "delete", token: selected })}>{t("common.delete")}</Button>
                <Button disabled={!selected || submitting} onClick={() => selected && setDialog({ kind: "regenerate", token: selected })}>{t("permissions.tokens.regenerate")}</Button>
                <Button disabled={!selected || submitting} onClick={() => selected && setDialog({ kind: "edit", token: selected })}>{t("common.edit")}</Button>
                <Button variant="primary" disabled={submitting} onClick={() => setDialog({ kind: "create" })}>{t("permissions.tokens.create")}</Button>
              </SpaceBetween>
            }
          >
            {t("permissions.tokens.title")}
          </Header>
        }
        columnDefinitions={[
          { id: "tokenid", header: t("permissions.tokens.tokenId"), cell: (token) => token.tokenid, isRowHeader: true },
          { id: "comment", header: t("permissions.tokens.comment"), cell: (token) => valueOrDash(token.comment) },
          { id: "expire", header: t("permissions.tokens.expires"), cell: expiresLabel },
          {
            id: "privsep",
            header: t("permissions.tokens.privsep"),
            cell: (token) => hasPrivsep(token) ? t("permissions.tokens.privsepOn") : <StatusIndicator type="warning">{t("permissions.tokens.privsepOff")}</StatusIndicator>,
          },
        ]}
      />
      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <TokenFormModal
          userid={userid}
          token={dialog.kind === "edit" ? dialog.token : undefined}
          onDismiss={() => setDialog(null)}
          onSaved={async (tokenId, created) => {
            const message = t(dialog.kind === "create" ? "permissions.tokens.created" : "permissions.tokens.updated");
            setDialog(null);
            if (created) setSecret(created);
            addSuccess(formatMessage(message, { name: tokenId }));
            await refresh();
          }}
        />
      )}
      {dialog?.kind === "regenerate" && (
        <FormModal
          header={t("permissions.tokens.regenerateHeader")}
          submitLabel={t("permissions.tokens.regenerate")}
          submitting={submitting}
          onSubmit={() => void regenerate(dialog.token)}
          onDismiss={() => setDialog(null)}
        >
          <SpaceBetween size="m">
            <Box>{formatMessage(t("permissions.tokens.regenerateBody"), { name: `${userid}!${dialog.token.tokenid}` })}</Box>
            <Alert type="warning">{t("permissions.tokens.regenerateWarning")}</Alert>
          </SpaceBetween>
        </FormModal>
      )}
      {dialog?.kind === "delete" && (
        <DeleteModal
          visible
          header={t("permissions.tokens.deleteHeader")}
          resourceNames={[`${userid}!${dialog.token.tokenid}`]}
          consequences={t("permissions.tokens.deleteConsequences")}
          loading={submitting}
          onDismiss={() => setDialog(null)}
          onConfirm={() => void deleteToken(dialog.token)}
        />
      )}
      {secret && <SecretModal secret={secret} onDismiss={() => setSecret(null)} />}
    </>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Two-factor authentication
 * ---------------------------------------------------------------------------------------------- */

type TfaType = "totp" | "recovery" | "yubico" | "webauthn";

const TFA_TYPE_KEYS: Record<string, string> = {
  totp: "permissions.tfa.typeTotp",
  recovery: "permissions.tfa.typeRecovery",
  yubico: "permissions.tfa.typeYubico",
  webauthn: "permissions.tfa.typeWebauthn",
  u2f: "permissions.tfa.typeU2f",
};

export function tfaTypeLabel(t: (key: string) => string, type: string) {
  return TFA_TYPE_KEYS[type] ? t(TFA_TYPE_KEYS[type]) : type;
}

function isFactorEnabled(entry: TfaEntry) {
  return entry.enable !== 0 && entry.enable !== false;
}

interface TfaFormState { type: TfaType; description: string; enable: boolean; uri: string; value: string; password: string }

/**
 * Adds or edits an authentication factor. WebAuthn registration runs the Proxmox VE challenge and attestation
 * exchange; the browser prompt can be canceled, which aborts the registration without submitting anything.
 */
function TfaFormModal({ userid, entry, onDismiss, onSaved }: {
  userid: string;
  entry?: TfaEntry;
  onDismiss: () => void;
  onSaved: (result: { recovery?: string[] }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const mode = entry ? "edit" : "create";
  const tfaPath = tfaPathOf(userid);
  const [form, setForm] = useState<TfaFormState>(() => ({
    type: (entry?.type as TfaType | undefined) ?? "totp",
    description: entry?.description ?? "",
    enable: entry ? isFactorEnabled(entry) : true,
    uri: entry ? "" : makeTotpUri(userid, crypto.getRandomValues(new Uint8Array(20))),
    value: "",
    password: "",
  }));
  const [errors, setErrors] = useState<{ value?: string; description?: string }>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [phase, setPhase] = useState<"starting" | "prompt" | "saving" | null>(null);
  const busy = useRef(false);
  const registration = useRef<AbortController | null>(null);
  useEffect(() => () => registration.current?.abort(), []);
  const update = (patch: Partial<TfaFormState>) => setForm((current) => ({ ...current, ...patch }));

  const typeOptions = [
    { label: t("permissions.tfa.typeTotp"), value: "totp" },
    { label: t("permissions.tfa.typeRecovery"), value: "recovery" },
    { label: t("permissions.tfa.typeYubico"), value: "yubico" },
    { label: t("permissions.tfa.typeWebauthn"), value: "webauthn" },
  ];

  const cancel = () => {
    registration.current?.abort();
    onDismiss();
  };

  const submit = async () => {
    if (busy.current) return;
    const nextErrors: { value?: string; description?: string } = {};
    if (mode === "create" && form.type === "totp" && !/^\d{6}$/.test(form.value)) nextErrors.value = t("permissions.tfa.codeError");
    if (mode === "create" && form.type === "yubico" && !form.value.trim()) nextErrors.value = t("permissions.tfa.yubicoError");
    if (mode === "create" && form.type === "webauthn" && !form.description.trim()) nextErrors.description = t("permissions.tfa.webauthnNameError");
    setErrors(nextErrors);
    setSubmitError("");
    if (nextErrors.value || nextErrors.description) return;
    busy.current = true;
    setSubmitting(true);
    try {
      const params = new URLSearchParams();
      if (form.password) params.set("password", form.password);
      let recovery: string[] | undefined;
      if (mode === "create") {
        params.set("type", form.type);
        if (form.description) params.set("description", form.description);
        if (form.type === "totp") params.set("totp", form.uri);
        if (form.value) params.set("value", form.value);
        if (form.type === "webauthn") {
          const controller = new AbortController();
          registration.current = controller;
          setPhase("starting");
          const result = await accessRequest<{ challenge?: string } | null>(tfaPath, { ...formRequest("POST", params), signal: controller.signal });
          if (typeof result?.challenge !== "string") throw new Error(t("permissions.tfa.noChallenge"));
          setPhase("prompt");
          const attestation = await registerWebAuthn(result.challenge, controller.signal);
          if (controller.signal.aborted) throw controller.signal.reason;
          setPhase("saving");
          const finish = new URLSearchParams({ type: "webauthn", challenge: attestation.challenge, value: attestation.value });
          if (form.password) finish.set("password", form.password);
          const registered = await accessRequest<{ id?: string } | null>(tfaPath, formRequest("POST", finish));
          if (typeof registered?.id !== "string") throw new Error(t("permissions.tfa.noCredentialId"));
        } else {
          const result = await accessRequest<{ recovery?: string[] } | null>(tfaPath, formRequest("POST", params));
          recovery = result?.recovery;
        }
      } else if (entry) {
        params.set("description", form.description);
        params.set("enable", form.enable ? "1" : "0");
        await accessRequest(`${tfaPath}/${encodeURIComponent(entry.id)}`, formRequest("PUT", params));
      }
      setForm((current) => ({ ...current, password: "", value: "" }));
      await onSaved({ recovery });
    } catch (cause) {
      if (!isAbort(cause)) setSubmitError(errorMessage(cause));
    } finally {
      busy.current = false;
      registration.current = null;
      setSubmitting(false);
      setPhase(null);
    }
  };

  const secret = form.uri ? new URL(form.uri).searchParams.get("secret") ?? "" : "";

  return (
    <FormModal
      header={t(mode === "create" ? "permissions.tfa.addHeader" : "permissions.tfa.editHeader")}
      submitLabel={t(mode === "create" ? "permissions.tfa.add" : "permissions.common.saveChanges")}
      submitting={submitting}
      cancelable={phase === "prompt"}
      errorText={submitError || undefined}
      onSubmit={() => void submit()}
      onDismiss={cancel}
    >
      <SpaceBetween size="m">
        {mode === "create" && (
          <FormField label={t("permissions.tfa.type")}>
            <Select
              disabled={submitting}
              selectedOption={typeOptions.find((option) => option.value === form.type) ?? null}
              options={typeOptions}
              onChange={({ detail }) => {
                const type = (detail.selectedOption.value ?? "totp") as TfaType;
                setErrors({});
                setSubmitError("");
                update({ type, uri: type === "totp" ? makeTotpUri(userid, crypto.getRandomValues(new Uint8Array(20))) : "", value: "", password: "" });
              }}
            />
          </FormField>
        )}
        <FormField
          label={mode === "create" && form.type === "webauthn" ? t("permissions.tfa.descriptionLabel") : <OptionalLabel>{t("permissions.tfa.descriptionLabel")}</OptionalLabel>}
          description={t("permissions.tfa.descriptionHint")}
          errorText={errors.description}
        >
          <Input disabled={submitting} value={form.description} onChange={({ detail }) => update({ description: detail.value })} />
        </FormField>
        {mode === "edit" && (
          <FormField label={t("permissions.tfa.status")}>
            <Checkbox checked={form.enable} disabled={submitting} onChange={({ detail }) => update({ enable: detail.checked })}>{t("permissions.tfa.enabledLabel")}</Checkbox>
          </FormField>
        )}
        {mode === "create" && form.type === "totp" && (
          <>
            <FormField label={t("permissions.tfa.secretLabel")} description={t("permissions.tfa.secretDescription")}>
              <CopyValue value={secret} label={t("permissions.tfa.copySecret")} />
            </FormField>
            <FormField label={t("permissions.tfa.uriLabel")}>
              <CopyValue value={form.uri} label={t("permissions.tfa.copyUri")} />
            </FormField>
          </>
        )}
        {mode === "create" && (form.type === "totp" || form.type === "yubico") && (
          <FormField label={t(form.type === "totp" ? "permissions.tfa.code" : "permissions.tfa.yubicoOtp")} errorText={errors.value}>
            <Input disabled={submitting} autoComplete="one-time-code" value={form.value} onChange={({ detail }) => update({ value: detail.value })} />
          </FormField>
        )}
        {mode === "create" && form.type === "webauthn" && (
          <Alert type="info">{t(phase === "prompt" ? "permissions.tfa.webauthnPrompt" : "permissions.tfa.webauthnInfo")}</Alert>
        )}
        {mode === "create" && form.type === "recovery" && <Alert type="info">{t("permissions.tfa.recoveryInfo")}</Alert>}
        <FormField label={<OptionalLabel>{t("permissions.common.operatorPassword")}</OptionalLabel>} description={t("permissions.common.operatorPasswordDescription")}>
          <Input type="password" autoComplete="current-password" disabled={submitting} value={form.password} onChange={({ detail }) => update({ password: detail.value })} />
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}

type TfaDialog = { kind: "create" } | { kind: "edit"; entry: TfaEntry } | { kind: "delete"; entry: TfaEntry } | { kind: "unlock" };

/** Two-factor authentication factors of one user: add, edit, delete, and unlock after failed attempts. */
export function TwoFactorPanel({ userid, onChanged }: { userid: string; onChanged?: Changed }) {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const factors = useAccessResource<TfaEntry[]>(tfaPathOf(userid));
  const entries = useMemo(() => factors.data ?? [], [factors.data]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dialog, setDialog] = useState<TfaDialog | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [deletePassword, setDeletePassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const selected = entries.find((entry) => entry.id === selectedIds[0]) ?? null;
  const ariaLabels = useSelectionLabels<TfaEntry>((entry) => entry.description || entry.id);
  const entryName = (entry: TfaEntry) => entry.description || entry.id;

  const refresh = async () => {
    factors.reload();
    await onChanged?.();
  };

  const closeDialog = () => {
    setDialog(null);
    setDeletePassword("");
  };

  const runAction = async (operation: () => Promise<void>, success: string) => {
    if (busy.current) return;
    busy.current = true;
    setSubmitting(true);
    try {
      await operation();
      closeDialog();
      addSuccess(success);
      await refresh();
    } catch (cause) {
      addError(errorMessage(cause));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  const deleteFactor = (entry: TfaEntry) => runAction(async () => {
    const params = new URLSearchParams();
    if (deletePassword) params.set("password", deletePassword);
    await accessRequest(`${tfaPathOf(userid)}/${encodeURIComponent(entry.id)}`, formRequest("DELETE", params));
    setSelectedIds([]);
  }, formatMessage(t("permissions.tfa.deleted"), { name: entryName(entry) }));

  const unlock = () => runAction(
    () => accessRequest(`${userPathOf(userid)}/unlock-tfa`, { method: "PUT" }).then(() => undefined),
    formatMessage(t("permissions.tfa.unlocked"), { name: userid }),
  );

  return (
    <>
      <Table
        variant="container"
        items={entries}
        trackBy="id"
        loading={factors.loading}
        loadingText={t("permissions.tfa.loading")}
        selectionType="single"
        selectedItems={selected ? [selected] : []}
        onSelectionChange={({ detail }) => setSelectedIds(detail.selectedItems.map((entry) => entry.id))}
        ariaLabels={ariaLabels}
        empty={factors.error
          ? <StatusIndicator type="error">{factors.error}</StatusIndicator>
          : <EmptyState title={t("permissions.tfa.empty")} description={t("permissions.tfa.emptyDescription")} action={<Button onClick={() => setDialog({ kind: "create" })}>{t("permissions.tfa.add")}</Button>} />}
        header={
          <Header
            variant="h2"
            counter={headerCounter(selected ? 1 : 0, entries.length)}
            description={t("permissions.tfa.description")}
            info={<InfoLink helpId="permissions.tfa" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("permissions.tfa.refresh")} disabled={submitting} onClick={() => void refresh()} />
                <Button disabled={submitting} onClick={() => setDialog({ kind: "unlock" })}>{t("permissions.tfa.unlock")}</Button>
                <Button disabled={!selected || submitting} onClick={() => selected && setDialog({ kind: "delete", entry: selected })}>{t("common.delete")}</Button>
                <Button disabled={!selected || submitting} onClick={() => selected && setDialog({ kind: "edit", entry: selected })}>{t("common.edit")}</Button>
                <Button variant="primary" disabled={submitting} onClick={() => setDialog({ kind: "create" })}>{t("permissions.tfa.add")}</Button>
              </SpaceBetween>
            }
          >
            {t("permissions.tfa.title")}
          </Header>
        }
        columnDefinitions={[
          { id: "type", header: t("permissions.tfa.type"), cell: (entry) => tfaTypeLabel(t, entry.type), isRowHeader: true },
          { id: "description", header: t("permissions.tfa.descriptionLabel"), cell: (entry) => entry.description || entry.id },
          {
            id: "status",
            header: t("permissions.tfa.status"),
            cell: (entry) => isFactorEnabled(entry)
              ? <ResourceStatus kind="generic" status="active" label={t("permissions.common.enabled")} />
              : <ResourceStatus kind="generic" status="disabled" label={t("permissions.common.disabled")} />,
          },
          { id: "created", header: t("permissions.tfa.created"), cell: (entry) => valueOrDash(formatTimestamp(entry.created)) },
        ]}
      />
      {(dialog?.kind === "create" || dialog?.kind === "edit") && (
        <TfaFormModal
          userid={userid}
          entry={dialog.kind === "edit" ? dialog.entry : undefined}
          onDismiss={closeDialog}
          onSaved={async ({ recovery }) => {
            const created = dialog.kind === "create";
            closeDialog();
            if (recovery?.length) setRecoveryCodes(recovery);
            addSuccess(t(created ? "permissions.tfa.added" : "permissions.tfa.updated"));
            await refresh();
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteModal
          visible
          header={t("permissions.tfa.deleteHeader")}
          resourceNames={[entryName(dialog.entry)]}
          consequences={t("permissions.tfa.deleteConsequences")}
          loading={submitting}
          onDismiss={closeDialog}
          onConfirm={() => void deleteFactor(dialog.entry)}
        >
          <FormField label={<OptionalLabel>{t("permissions.common.operatorPassword")}</OptionalLabel>} description={t("permissions.common.operatorPasswordDescription")}>
            <Input type="password" autoComplete="current-password" value={deletePassword} onChange={({ detail }) => setDeletePassword(detail.value)} />
          </FormField>
        </DeleteModal>
      )}
      {dialog?.kind === "unlock" && (
        <FormModal
          header={t("permissions.tfa.unlockHeader")}
          submitLabel={t("permissions.tfa.unlock")}
          submitting={submitting}
          onSubmit={() => void unlock()}
          onDismiss={closeDialog}
        >
          <Box>{formatMessage(t("permissions.tfa.unlockBody"), { name: userid })}</Box>
        </FormModal>
      )}
      {recoveryCodes.length > 0 && (
        <Modal
          visible
          header={t("permissions.tfa.recoveryHeader")}
          closeAriaLabel={t("common.close")}
          onDismiss={() => setRecoveryCodes([])}
          footer={<Box float="right"><Button variant="primary" onClick={() => setRecoveryCodes([])}>{t("permissions.tfa.savedCodes")}</Button></Box>}
        >
          <SpaceBetween size="m">
            <Alert type="warning">{t("permissions.tfa.recoveryWarning")}</Alert>
            <CopyValue value={recoveryCodes.join("\n")} label={t("permissions.tfa.copyCodes")} />
          </SpaceBetween>
        </Modal>
      )}
    </>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Effective permissions
 * ---------------------------------------------------------------------------------------------- */

interface EffectivePermission { path: string; privilege: string; propagate: boolean }

/** Effective privileges of the user or one of its API tokens, as evaluated by Proxmox VE. */
export function EffectivePermissionsPanel({ userid }: { userid: string }) {
  const { t } = useTranslation();
  const [subject, setSubject] = useState(userid);
  const tokens = useAccessResource<Token[]>(`${userPathOf(userid)}/token`);
  const permissions = useAccessResource<Record<string, Record<string, number | boolean>>>(`/api/proxmox/access/permissions?${new URLSearchParams({ userid: subject })}`);
  const rows = useMemo<EffectivePermission[]>(() => Object.entries(permissions.data ?? {}).flatMap(([path, privileges]) => (
    Object.entries(privileges).map(([privilege, propagate]) => ({ path, privilege, propagate: Boolean(propagate) }))
  )), [permissions.data]);
  const subjectOptions = useMemo(() => [
    { label: userid, value: userid },
    ...(tokens.data ?? []).map((token) => ({ label: `${userid}!${token.tokenid}`, value: `${userid}!${token.tokenid}` })),
  ], [tokens.data, userid]);
  const emptyState = permissions.error
    ? <StatusIndicator type="error">{permissions.error}</StatusIndicator>
    : <EmptyState title={t("permissions.effective.empty")} description={t("permissions.effective.emptyDescription")} />;
  const { items, collectionProps, filterProps, filteredItemsCount, paginationProps, actions } = useCollection(rows, {
    filtering: {
      filteringFunction: (row, text) => matchesFilter([row.path, row.privilege], text),
    },
    sorting: {},
    pagination: { pageSize: 20 },
  });
  const tableEmpty = filterProps.filteringText && rows.length
    ? <NoMatchState onClearFilter={() => actions.setFiltering("")} />
    : emptyState;

  return (
    <Table
      {...collectionProps}
      empty={tableEmpty}
      variant="container"
      items={items}
      trackBy={(row) => `${row.path}:${row.privilege}`}
      loading={permissions.loading}
      loadingText={t("permissions.effective.loading")}
      header={
        <Header variant="h2" counter={`(${rows.length})`} description={t("permissions.effective.description")}>
          {t("permissions.effective.title")}
        </Header>
      }
      filter={
        <Grid gridDefinition={[{ colspan: { default: 12, xs: 7 } }, { colspan: { default: 12, xs: 5 } }]}>
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("permissions.effective.find")}
            filteringAriaLabel={t("permissions.effective.find")}
            countText={formatMessage(t("permissions.common.matches"), { count: filteredItemsCount ?? 0 })}
          />
          <Select
            inlineLabelText={t("permissions.effective.subject")}
            selectedOption={subjectOptions.find((option) => option.value === subject) ?? null}
            options={subjectOptions}
            onChange={({ detail }) => setSubject(detail.selectedOption.value ?? userid)}
          />
        </Grid>
      }
      pagination={<Pagination {...paginationProps} />}
      columnDefinitions={[
        { id: "path", header: t("permissions.effective.path"), cell: (row) => row.path, sortingField: "path", isRowHeader: true },
        { id: "privilege", header: t("permissions.effective.privilege"), cell: (row) => row.privilege, sortingField: "privilege" },
        { id: "propagate", header: t("permissions.effective.propagate"), cell: (row) => row.propagate ? t("common.yes") : t("common.no") },
      ]}
    />
  );
}
