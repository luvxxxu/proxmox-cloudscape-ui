"use client";

import { useRef, useState } from "react";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { AccessApiError, accessRequest, formRequest } from "../access-api";
import { realmTfaType } from "../access-data";
import { isFlagSet, isRealmType, type PveRealm, type RealmType } from "./access-model";
import FormModal, { OptionalLabel } from "./form-modal";

type LdapMode = "ldap" | "ldaps" | "ldap+starttls";

interface RealmFormState {
  realm: string;
  type: RealmType | "";
  comment: string;
  default: boolean;
  tfa: "none" | "oath" | "yubico";
  server: string;
  baseDn: string;
  userAttribute: string;
  port: string;
  mode: LdapMode;
  verify: boolean;
  fallbackServer: string;
  digest: string;
  tfaConfig: string;
  bindDn: string;
  bindPassword: string;
  domain: string;
  issuerUrl: string;
  clientId: string;
  clientKey: string;
  autocreate: boolean;
  usernameClaim: string;
}

const EMPTY_REALM_FORM: RealmFormState = {
  realm: "",
  type: "",
  comment: "",
  default: false,
  tfa: "none",
  server: "",
  baseDn: "",
  userAttribute: "uid",
  port: "",
  mode: "ldaps",
  verify: true,
  fallbackServer: "",
  digest: "",
  tfaConfig: "",
  bindDn: "",
  bindPassword: "",
  domain: "",
  issuerUrl: "",
  clientId: "",
  clientKey: "",
  autocreate: false,
  usernameClaim: "",
};

function buildRealmForm(realm: PveRealm): RealmFormState {
  return {
    realm: realm.realm,
    type: isRealmType(realm.type) ? realm.type : "",
    comment: realm.comment ?? "",
    default: isFlagSet(realm.default),
    tfa: realmTfaType(realm.tfa),
    server: realm.server1 ?? "",
    baseDn: realm.base_dn ?? "",
    userAttribute: realm.user_attr ?? "uid",
    port: realm.port ? String(realm.port) : "",
    mode: realm.mode ?? (isFlagSet(realm.secure) ? "ldaps" : "ldap"),
    verify: isFlagSet(realm.verify),
    fallbackServer: realm.server2 ?? "",
    digest: realm.digest ?? "",
    tfaConfig: realm.tfa?.includes("=") ? realm.tfa : realm.tfa ? `type=${realm.tfa}` : "",
    bindDn: realm.bind_dn ?? "",
    bindPassword: "",
    domain: realm.domain ?? "",
    issuerUrl: realm["issuer-url"] ?? "",
    clientId: realm["client-id"] ?? "",
    clientKey: "",
    autocreate: isFlagSet(realm.autocreate),
    usernameClaim: realm["username-claim"] ?? "",
  };
}

export function realmTypeLabel(t: (key: string) => string, type: string) {
  return isRealmType(type) ? t(`permissions.realms.types.${type}`) : type;
}

export function realmTfaLabel(t: (key: string) => string, value?: string) {
  if (!value || value === "none") return t("permissions.realms.tfaTypes.none");
  const type = realmTfaType(value);
  return type === "none" ? value : t(`permissions.realms.tfaTypes.${type}`);
}

/**
 * Add or edit an authentication realm. `realm` is the complete realm configuration (GET /access/domains/{realm})
 * when editing, so security settings that aren't shown in the list (TFA options, connection mode, digest) are kept.
 */
export default function RealmFormModal({ realm, onDismiss, onSaved }: {
  realm?: PveRealm;
  onDismiss: () => void;
  onSaved: (realmId: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const mode = realm ? "edit" : "create";
  const [form, setForm] = useState<RealmFormState>(() => (realm ? buildRealmForm(realm) : EMPTY_REALM_FORM));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const update = (patch: Partial<RealmFormState>) => setForm((current) => ({ ...current, ...patch }));

  const typeOptions: SelectProps.Option[] = [
    ...(mode === "edit" ? (["pam", "pve"] as const).map((value) => ({ label: t(`permissions.realms.types.${value}`), value })) : []),
    ...(["ldap", "ad", "openid"] as const).map((value) => ({ label: t(`permissions.realms.types.${value}`), value })),
  ];
  const tfaOptions: SelectProps.Option[] = (["none", "oath", "yubico"] as const).map((value) => ({ label: t(`permissions.realms.tfaTypes.${value}`), value }));
  const modeOptions: SelectProps.Option[] = (["ldaps", "ldap+starttls", "ldap"] as const).map((value) => ({ label: t(`permissions.realms.modes.${value}`), value }));
  const isDirectory = form.type === "ldap" || form.type === "ad";

  const validate = () => {
    const next: Record<string, string> = {};
    const realmId = form.realm.trim();
    if (!realmId) next.realm = t("permissions.realms.realmIdRequired");
    else if (mode === "create" && (!/^[A-Za-z][A-Za-z0-9._-]+$/.test(realmId) || form.realm.length > 32)) next.realm = t("permissions.realms.realmIdError");
    if (!form.type) next.type = t("permissions.realms.typeRequired");
    else if (mode === "create" && (form.type === "pam" || form.type === "pve")) next.type = t("permissions.realms.typeRequired");
    if (isDirectory && !form.server.trim()) next.server1 = t("permissions.realms.serverRequired");
    if (form.type === "ldap" && !form.baseDn.trim()) next.base_dn = t("permissions.realms.baseDnRequired");
    if (form.type === "ad" && !form.domain.trim()) next.domain = t("permissions.realms.domainRequired");
    if (form.type === "openid") {
      if (!form.issuerUrl.trim()) next["issuer-url"] = t("permissions.realms.issuerUrlRequired");
      else {
        try {
          const url = new URL(form.issuerUrl);
          if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) next["issuer-url"] = t("permissions.realms.issuerUrlError");
        } catch {
          next["issuer-url"] = t("permissions.realms.issuerUrlError");
        }
      }
      if (!form.clientId.trim()) next["client-id"] = t("permissions.realms.clientIdRequired");
    }
    if (form.port && (!/^\d+$/.test(form.port) || Number(form.port) < 1 || Number(form.port) > 65535)) next.port = t("permissions.realms.portError");
    return next;
  };

  const submit = async () => {
    if (busy.current) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    setSubmitError("");
    if (Object.keys(nextErrors).length) return;
    busy.current = true;
    setSubmitting(true);
    try {
      const params = new URLSearchParams();
      const deleteFields: string[] = [];
      if (mode === "edit" && form.digest) params.set("digest", form.digest);
      if (mode === "create") {
        params.set("realm", form.realm.trim());
        params.set("type", form.type);
      }
      params.set("comment", form.comment.trim());
      params.set("default", form.default ? "1" : "0");
      if (form.type !== "openid") {
        if (form.tfa === "none") { if (mode === "edit" && realm?.tfa) deleteFields.push("tfa"); }
        else params.set("tfa", form.tfaConfig || `type=${form.tfa}`);
      }
      if (form.type === "ldap") {
        params.set("server1", form.server.trim());
        params.set("base_dn", form.baseDn.trim());
        params.set("user_attr", form.userAttribute.trim() || "uid");
        if (form.port) params.set("port", form.port);
        else if (mode === "edit" && realm?.port) deleteFields.push("port");
        params.set("mode", form.mode);
        params.set("verify", form.verify ? "1" : "0");
        if (form.fallbackServer) params.set("server2", form.fallbackServer);
        else if (mode === "edit" && realm?.server2) deleteFields.push("server2");
        if (form.bindDn.trim()) params.set("bind_dn", form.bindDn.trim());
        else if (mode === "edit" && realm?.bind_dn) deleteFields.push("bind_dn");
        if (form.bindPassword.trim()) params.set("password", form.bindPassword);
      }
      if (form.type === "ad") {
        if (form.bindDn.trim()) params.set("bind_dn", form.bindDn.trim());
        else if (mode === "edit" && realm?.bind_dn) deleteFields.push("bind_dn");
        if (form.bindPassword) params.set("password", form.bindPassword);
        params.set("server1", form.server.trim());
        params.set("domain", form.domain.trim());
        if (form.port) params.set("port", form.port);
        else if (mode === "edit" && realm?.port) deleteFields.push("port");
        params.set("mode", form.mode);
        params.set("verify", form.verify ? "1" : "0");
        if (form.fallbackServer) params.set("server2", form.fallbackServer);
        else if (mode === "edit" && realm?.server2) deleteFields.push("server2");
      }
      if (form.type === "openid") {
        params.set("issuer-url", form.issuerUrl.trim());
        params.set("client-id", form.clientId.trim());
        params.set("autocreate", form.autocreate ? "1" : "0");
        if (mode === "create" && form.usernameClaim) params.set("username-claim", form.usernameClaim);
        if (form.clientKey.trim()) params.set("client-key", form.clientKey);
      }
      if (deleteFields.length) params.set("delete", deleteFields.join(","));
      const realmId = form.realm.trim();
      const path = mode === "create" ? "/api/proxmox/access/domains" : `/api/proxmox/access/domains/${encodeURIComponent(realmId)}`;
      await accessRequest<null>(path, formRequest(mode === "create" ? "POST" : "PUT", params));
      setForm((current) => ({ ...current, bindPassword: "", clientKey: "" }));
      await onSaved(realmId);
    } catch (cause) {
      if (cause instanceof AccessApiError) setErrors(cause.fields);
      setSubmitError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };

  return (
    <FormModal
      size="large"
      header={t(mode === "create" ? "permissions.realms.addHeader" : "permissions.realms.editHeader")}
      submitLabel={t(mode === "create" ? "permissions.realms.add" : "permissions.common.saveChanges")}
      submitting={submitting}
      errorText={submitError || undefined}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="l">
        <SpaceBetween size="m">
          <ColumnLayout columns={2}>
            <FormField label={t("permissions.realms.realmId")} constraintText={mode === "create" ? t("permissions.realms.realmIdConstraint") : undefined} errorText={errors.realm}>
              <Input value={form.realm} disabled={mode === "edit"} autoComplete="off" placeholder={t("permissions.realms.realmIdPlaceholder")} onChange={({ detail }) => update({ realm: detail.value })} />
            </FormField>
            <FormField label={t("permissions.realms.type")} errorText={errors.type}>
              <Select
                selectedOption={typeOptions.find((option) => option.value === form.type) ?? null}
                options={typeOptions}
                disabled={mode === "edit"}
                placeholder={t("permissions.realms.typePlaceholder")}
                onChange={({ detail }) => {
                  const next = detail.selectedOption.value ?? "";
                  update({ type: isRealmType(next) ? next : "", userAttribute: form.userAttribute || "uid" });
                }}
              />
            </FormField>
          </ColumnLayout>
          <FormField label={<OptionalLabel>{t("permissions.realms.comment")}</OptionalLabel>} errorText={errors.comment}>
            <Textarea rows={2} value={form.comment} onChange={({ detail }) => update({ comment: detail.value })} />
          </FormField>
          <FormField label={t("permissions.realms.defaultRealm")}>
            <Checkbox checked={form.default} description={t("permissions.realms.defaultDescription")} onChange={({ detail }) => update({ default: detail.checked })}>
              {t("permissions.realms.defaultLabel")}
            </Checkbox>
          </FormField>
          {form.type !== "openid" && (
            <ColumnLayout columns={2}>
              <FormField label={t("permissions.realms.tfa")} info={<InfoLink helpId="permissions.realms.tfa" />}>
                <Select
                  selectedOption={tfaOptions.find((option) => option.value === form.tfa) ?? null}
                  options={tfaOptions}
                  onChange={({ detail }) => {
                    const value = detail.selectedOption.value;
                    update({ tfa: value === "oath" || value === "yubico" ? value : "none", tfaConfig: value === "none" ? "" : `type=${value}` });
                  }}
                />
              </FormField>
              {form.tfa !== "none" && (
                <FormField label={t("permissions.realms.tfaConfig")} constraintText={t("permissions.realms.tfaConfigConstraint")} errorText={errors.tfa}>
                  <Input value={form.tfaConfig} onChange={({ detail }) => update({ tfaConfig: detail.value })} />
                </FormField>
              )}
            </ColumnLayout>
          )}
        </SpaceBetween>

        {isDirectory && (
          <SpaceBetween size="m">
            <Header variant="h3">{t("permissions.realms.serverSection")}</Header>
            <ColumnLayout columns={2}>
              <FormField label={t("permissions.realms.server")} errorText={errors.server1}>
                <Input value={form.server} placeholder={t(form.type === "ad" ? "permissions.realms.adServerPlaceholder" : "permissions.realms.ldapServerPlaceholder")} onChange={({ detail }) => update({ server: detail.value })} />
              </FormField>
              <FormField label={<OptionalLabel>{t("permissions.realms.fallbackServer")}</OptionalLabel>} errorText={errors.server2}>
                <Input value={form.fallbackServer} onChange={({ detail }) => update({ fallbackServer: detail.value })} />
              </FormField>
              <FormField label={<OptionalLabel>{t("permissions.realms.port")}</OptionalLabel>} constraintText={t("permissions.realms.portConstraint")} errorText={errors.port}>
                <Input value={form.port} inputMode="numeric" placeholder={form.mode === "ldaps" ? "636" : "389"} onChange={({ detail }) => update({ port: detail.value })} />
              </FormField>
              <FormField label={t("permissions.realms.connectionSecurity")} errorText={errors.mode}>
                <Select
                  selectedOption={modeOptions.find((option) => option.value === form.mode) ?? null}
                  options={modeOptions}
                  onChange={({ detail }) => update({ mode: (detail.selectedOption.value ?? "ldaps") as LdapMode })}
                />
              </FormField>
            </ColumnLayout>
            <Checkbox checked={form.verify} description={t("permissions.realms.verifyDescription")} onChange={({ detail }) => update({ verify: detail.checked })}>
              {t("permissions.realms.verify")}
            </Checkbox>
            {form.type === "ldap" ? (
              <ColumnLayout columns={2}>
                <FormField label={t("permissions.realms.baseDn")} errorText={errors.base_dn}>
                  <Input value={form.baseDn} placeholder={t("permissions.realms.baseDnPlaceholder")} onChange={({ detail }) => update({ baseDn: detail.value })} />
                </FormField>
                <FormField label={t("permissions.realms.userAttribute")} errorText={errors.user_attr}>
                  <Input value={form.userAttribute} placeholder="uid" onChange={({ detail }) => update({ userAttribute: detail.value })} />
                </FormField>
              </ColumnLayout>
            ) : (
              <FormField label={t("permissions.realms.domain")} errorText={errors.domain}>
                <Input value={form.domain} placeholder={t("permissions.realms.domainPlaceholder")} onChange={({ detail }) => update({ domain: detail.value })} />
              </FormField>
            )}
            <Header variant="h3">{t("permissions.realms.bindSection")}</Header>
            <ColumnLayout columns={2}>
              <FormField label={<OptionalLabel>{t("permissions.realms.bindDn")}</OptionalLabel>} errorText={errors.bind_dn}>
                <Input value={form.bindDn} placeholder={t("permissions.realms.bindDnPlaceholder")} onChange={({ detail }) => update({ bindDn: detail.value })} />
              </FormField>
              <FormField
                label={<OptionalLabel>{t("permissions.realms.bindPassword")}</OptionalLabel>}
                description={mode === "edit" ? t("permissions.realms.keepSecretDescription") : undefined}
                errorText={errors.password}
              >
                <Input type="password" autoComplete="new-password" value={form.bindPassword} onChange={({ detail }) => update({ bindPassword: detail.value })} />
              </FormField>
            </ColumnLayout>
          </SpaceBetween>
        )}

        {form.type === "openid" && (
          <SpaceBetween size="m">
            <Header variant="h3">{t("permissions.realms.openidSection")}</Header>
            <ColumnLayout columns={2}>
              <FormField label={t("permissions.realms.issuerUrl")} errorText={errors["issuer-url"]}>
                <Input value={form.issuerUrl} type="url" placeholder="https://auth.example.com" onChange={({ detail }) => update({ issuerUrl: detail.value })} />
              </FormField>
              <FormField label={t("permissions.realms.clientId")} errorText={errors["client-id"]}>
                <Input value={form.clientId} onChange={({ detail }) => update({ clientId: detail.value })} />
              </FormField>
              <FormField
                label={<OptionalLabel>{t("permissions.realms.clientKey")}</OptionalLabel>}
                description={mode === "edit" ? t("permissions.realms.keepSecretDescription") : undefined}
                errorText={errors["client-key"]}
              >
                <Input type="password" autoComplete="new-password" value={form.clientKey} onChange={({ detail }) => update({ clientKey: detail.value })} />
              </FormField>
              <FormField label={<OptionalLabel>{t("permissions.realms.usernameClaim")}</OptionalLabel>} description={t("permissions.realms.usernameClaimDescription")} errorText={errors["username-claim"]}>
                <Input disabled={mode === "edit"} value={form.usernameClaim} onChange={({ detail }) => update({ usernameClaim: detail.value })} />
              </FormField>
            </ColumnLayout>
            <Checkbox checked={form.autocreate} description={t("permissions.realms.autocreateDescription")} onChange={({ detail }) => update({ autocreate: detail.checked })}>
              {t("permissions.realms.autocreate")}
            </Checkbox>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </FormModal>
  );
}
