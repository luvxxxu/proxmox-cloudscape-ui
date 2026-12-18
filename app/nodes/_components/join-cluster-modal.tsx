"use client";

import { useCallback, useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { buildClusterJoinParameters, parseClusterJoinInfo } from "@/app/lib/resource-api";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";

interface JoinClusterForm {
  joinInfo: string;
  hostname: string;
  password: string;
  fingerprint: string;
  links: Record<string, string>;
}

interface JoinClusterErrors {
  joinInfo?: string;
  hostname?: string;
  password?: string;
  fingerprint?: string;
}

const EMPTY_FORM: JoinClusterForm = { joinInfo: "", hostname: "", password: "", fingerprint: "", links: {} };

/** Join this node to an existing cluster with the encoded join information or manually entered peer details. */
export default function JoinClusterModal({ onDismiss, onJoined }: { onDismiss: () => void; onJoined: () => void | Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const [form, setForm] = useState<JoinClusterForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<JoinClusterErrors>({});
  const [requestError, setRequestError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const parsedJoinInfo = useMemo(() => {
    try { return parseClusterJoinInfo(form.joinInfo); }
    catch { return null; }
  }, [form.joinInfo]);

  const handleJoinInfoChange = useCallback((value: string) => {
    try {
      const parsed = parseClusterJoinInfo(value);
      setForm((current) => ({ ...current, joinInfo: value, hostname: parsed?.hostname ?? current.hostname, fingerprint: parsed?.fingerprint ?? current.fingerprint, links: {} }));
      setErrors({});
    } catch {
      setForm((current) => ({ ...current, joinInfo: value }));
      setErrors((current) => ({ ...current, joinInfo: t("nodes.joinInformationInvalid") }));
    }
  }, [t]);

  const close = () => { if (!loading) onDismiss(); };

  const submit = async () => {
    const nextErrors: JoinClusterErrors = {};
    if (form.joinInfo.trim() && !parsedJoinInfo) nextErrors.joinInfo = t("nodes.joinInformationInvalid");
    if (!form.hostname.trim()) nextErrors.hostname = t("nodes.peerHostnameRequired");
    if (!form.password) nextErrors.password = t("nodes.joinPasswordRequired");
    if (!form.fingerprint.trim()) nextErrors.fingerprint = t("nodes.joinFingerprintRequired");
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    try {
      setLoading(true);
      setRequestError(null);
      setErrors({});
      const body = buildClusterJoinParameters(form, parsedJoinInfo);
      await requestResource("/api/proxmox/cluster/config/join", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
      });
      addSuccess(t("nodes.joinSuccess"));
      setLoading(false);
      onDismiss();
      await onJoined();
    } catch (joinError) {
      const message = joinError instanceof Error && joinError.message ? joinError.message : t("nodes.joinFailed");
      setRequestError(message);
      addError(message);
      setLoading(false);
    }
  };

  return (
    <Modal
      visible
      onDismiss={close}
      header={t("nodes.joinClusterModalTitle")}
      closeAriaLabel={t("common.close")}
      footer={
        <Box float="right">
          <SpaceBetween size="xs" direction="horizontal">
            <Button variant="link" disabled={loading} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={loading} onClick={() => void submit()}>{t("nodes.join.submit")}</Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <SpaceBetween size="m">
          <Box variant="p">{t("nodes.joinClusterDescription")}</Box>
          {requestError ? <Alert type="error" header={t("nodes.joinFailed")}>{requestError}</Alert> : null}
          <FormField
            label={t("nodes.clusterJoinLink")}
            info={<InfoLink helpId="nodes.joinCluster" />}
            description={t("nodes.join.joinInfoDescription")}
            errorText={errors.joinInfo}
          >
            <Textarea
              value={form.joinInfo}
              rows={4}
              placeholder={t("nodes.clusterJoinLinkPlaceholder")}
              onChange={({ detail }) => handleJoinInfoChange(detail.value)}
            />
          </FormField>
          <FormField label={t("nodes.peerHostname")} description={t("nodes.join.peerDescription")} errorText={errors.hostname}>
            <Input
              value={form.hostname}
              placeholder={t("nodes.peerHostnamePlaceholder")}
              onChange={({ detail }) => {
                setForm((current) => ({ ...current, hostname: detail.value }));
                setErrors((current) => ({ ...current, hostname: undefined }));
              }}
            />
          </FormField>
          <FormField label={t("nodes.joinFingerprint")} description={t("nodes.join.fingerprintDescription")} errorText={errors.fingerprint}>
            <Input
              value={form.fingerprint}
              placeholder={t("nodes.joinFingerprintPlaceholder")}
              onChange={({ detail }) => {
                setForm((current) => ({ ...current, fingerprint: detail.value }));
                setErrors((current) => ({ ...current, fingerprint: undefined }));
              }}
            />
          </FormField>
          <FormField label={t("nodes.joinPassword")} description={t("nodes.join.passwordDescription")} errorText={errors.password}>
            <Input
              type="password"
              value={form.password}
              placeholder={t("nodes.joinPasswordPlaceholder")}
              onChange={({ detail }) => {
                setForm((current) => ({ ...current, password: detail.value }));
                setErrors((current) => ({ ...current, password: undefined }));
              }}
            />
          </FormField>
          {(parsedJoinInfo?.links ?? [0]).map((number) => (
            <FormField
              key={number}
              label={formatMessage(t("nodes.localClusterLink"), { number })}
              description={parsedJoinInfo?.requiredLinks.includes(number) ? t("nodes.localClusterLinkRequired") : t("nodes.localClusterLinkOptional")}
            >
              <Input
                value={form.links[String(number)] ?? ""}
                placeholder={t("nodes.join.linkPlaceholder")}
                onChange={({ detail }) => setForm((current) => ({ ...current, links: { ...current.links, [number]: detail.value } }))}
              />
            </FormField>
          ))}
        </SpaceBetween>
      </form>
    </Modal>
  );
}
