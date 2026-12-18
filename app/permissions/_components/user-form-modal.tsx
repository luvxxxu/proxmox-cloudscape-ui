"use client";

import { useMemo, useRef, useState } from "react";
import Checkbox from "@cloudscape-design/components/checkbox";
import DatePicker from "@cloudscape-design/components/date-picker";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Multiselect from "@cloudscape-design/components/multiselect";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { useTranslation } from "@/app/lib/use-translation";
import { AccessApiError, accessRequest, formRequest } from "../access-api";
import { accessList, formatExpireInput, isValidUserId, parseExpireInput } from "../access-data";
import { isUserEnabled, type GroupRow, type PveRealm, type PveUser } from "./access-model";
import FormModal, { OptionalLabel } from "./form-modal";

interface UserFormState {
  userid: string;
  password: string;
  groups: string[];
  email: string;
  firstname: string;
  lastname: string;
  comment: string;
  enabled: boolean;
  expire: string;
}

function initialForm(user?: PveUser): UserFormState {
  if (!user) return { userid: "", password: "", groups: [], email: "", firstname: "", lastname: "", comment: "", enabled: true, expire: "" };
  return {
    userid: user.userid,
    password: "",
    groups: accessList(user.groups),
    email: user.email ?? "",
    firstname: user.firstname ?? "",
    lastname: user.lastname ?? "",
    comment: user.comment ?? "",
    enabled: isUserEnabled(user),
    expire: formatExpireInput(user.expire),
  };
}

/** Create or edit a user's profile. Passwords, API tokens, and two-factor authentication are managed separately. */
export default function UserFormModal({ mode, user, groups, realms, onDismiss, onSaved }: {
  mode: "create" | "edit";
  user?: PveUser;
  groups: GroupRow[];
  realms: PveRealm[];
  onDismiss: () => void;
  onSaved: (userid: string) => Promise<void> | void;
}) {
  const { t, language } = useTranslation();
  const [form, setForm] = useState<UserFormState>(() => initialForm(user));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const groupOptions = useMemo(() => groups.map((group) => ({ label: group.groupid, value: group.groupid, description: group.comment })), [groups]);
  const update = (patch: Partial<UserFormState>) => setForm((current) => ({ ...current, ...patch }));

  const submit = async () => {
    if (busy.current) return;
    const userid = form.userid.trim();
    const nextErrors: Record<string, string> = {};
    if (!isValidUserId(userid)) nextErrors.userid = t("permissions.userForm.userIdError");
    const realmId = userid.slice(userid.lastIndexOf("@") + 1);
    const userRealm = realms.find((realm) => realm.realm === realmId);
    if (mode === "create" && form.password && userRealm && userRealm.type !== "pve" && userRealm.type !== "pam") {
      nextErrors.password = t("permissions.userForm.externalPassword");
    } else if (mode === "create" && form.password && (form.password.length < 8 || form.password.length > 64)) {
      nextErrors.password = t("permissions.userForm.passwordLength");
    }
    const expireResult = parseExpireInput(form.expire);
    if (!expireResult.valid) nextErrors.expire = t("permissions.userForm.expireError");
    setErrors(nextErrors);
    setSubmitError("");
    if (Object.keys(nextErrors).length) return;

    busy.current = true;
    setSubmitting(true);
    try {
      const params = new URLSearchParams();
      if (mode === "create") params.set("userid", userid);
      params.set("groups", form.groups.join(","));
      params.set("email", form.email.trim());
      params.set("firstname", form.firstname.trim());
      params.set("lastname", form.lastname.trim());
      params.set("comment", form.comment.trim());
      params.set("enable", form.enabled ? "1" : "0");
      params.set("expire", expireResult.epoch);
      if (mode === "create" && form.password) params.set("password", form.password);
      const path = mode === "create" ? "/api/proxmox/access/users" : `/api/proxmox/access/users/${encodeURIComponent(userid)}`;
      await accessRequest<null>(path, formRequest(mode === "create" ? "POST" : "PUT", params));
      await onSaved(userid);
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
      header={t(mode === "create" ? "permissions.userForm.createHeader" : "permissions.userForm.editHeader")}
      submitLabel={t(mode === "create" ? "permissions.users.create" : "permissions.common.saveChanges")}
      submitting={submitting}
      errorText={submitError || undefined}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField label={t("permissions.userForm.userId")} description={mode === "create" ? t("permissions.userForm.userIdDescription") : undefined} errorText={errors.userid}>
          <Input value={form.userid} disabled={mode === "edit"} autoComplete="off" placeholder={t("permissions.userForm.userIdPlaceholder")} onChange={({ detail }) => update({ userid: detail.value })} />
        </FormField>
        {mode === "create" && (
          <FormField
            label={<OptionalLabel>{t("permissions.userForm.password")}</OptionalLabel>}
            description={t("permissions.userForm.passwordDescription")}
            constraintText={t("permissions.userForm.passwordConstraint")}
            errorText={errors.password}
          >
            <Input type="password" autoComplete="new-password" value={form.password} onChange={({ detail }) => update({ password: detail.value })} />
          </FormField>
        )}
        <FormField label={<OptionalLabel>{t("permissions.userForm.groups")}</OptionalLabel>} description={t("permissions.userForm.groupsDescription")} errorText={errors.groups}>
          <Multiselect
            filteringType="auto"
            selectedOptions={form.groups.map((value) => groupOptions.find((option) => option.value === value) ?? { label: value, value })}
            options={groupOptions}
            placeholder={t("permissions.userForm.groupsPlaceholder")}
            empty={t("permissions.userForm.noGroups")}
            onChange={({ detail }) => update({ groups: detail.selectedOptions.map((option) => option.value ?? "").filter(Boolean) })}
          />
        </FormField>
        <FormField label={<OptionalLabel>{t("permissions.userForm.firstName")}</OptionalLabel>} errorText={errors.firstname}>
          <Input value={form.firstname} onChange={({ detail }) => update({ firstname: detail.value })} />
        </FormField>
        <FormField label={<OptionalLabel>{t("permissions.userForm.lastName")}</OptionalLabel>} errorText={errors.lastname}>
          <Input value={form.lastname} onChange={({ detail }) => update({ lastname: detail.value })} />
        </FormField>
        <FormField label={<OptionalLabel>{t("permissions.userForm.email")}</OptionalLabel>} errorText={errors.email}>
          <Input type="email" value={form.email} placeholder={t("permissions.userForm.emailPlaceholder")} onChange={({ detail }) => update({ email: detail.value })} />
        </FormField>
        <FormField
          label={<OptionalLabel>{t("permissions.userForm.expire")}</OptionalLabel>}
          description={t("permissions.userForm.expireDescription")}
          constraintText={t("permissions.userForm.expireConstraint")}
          errorText={errors.expire}
        >
          <DatePicker
            value={form.expire}
            format="iso"
            locale={language}
            placeholder="YYYY-MM-DD"
            onChange={({ detail }) => update({ expire: detail.value })}
          />
        </FormField>
        <FormField label={<OptionalLabel>{t("permissions.userForm.comment")}</OptionalLabel>} errorText={errors.comment}>
          <Textarea rows={2} value={form.comment} onChange={({ detail }) => update({ comment: detail.value })} />
        </FormField>
        <FormField label={t("permissions.userForm.status")} errorText={errors.enable}>
          <Checkbox checked={form.enabled} description={t("permissions.userForm.enabledDescription")} onChange={({ detail }) => update({ enabled: detail.checked })}>
            {t("permissions.userForm.enabled")}
          </Checkbox>
        </FormField>
      </SpaceBetween>
    </FormModal>
  );
}
