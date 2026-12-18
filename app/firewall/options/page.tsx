"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Toggle from "@cloudscape-design/components/toggle";
import { formatMessage } from "@/app/components/collection-states";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useNotifications } from "@/app/components/notifications";
import { setOptionalParameters } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage, isFlagSet, parsePropertyString } from "@/app/cluster/_shared/api";
import { FormModal } from "@/app/cluster/_shared/form-modal";
import { FIREWALL_PATHS, type FirewallOptions } from "../_components/firewall-model";

interface OptionsFormState {
  enable: boolean;
  policyIn: string;
  policyOut: string;
  logRateLimit: string;
  ebtables: boolean;
}

function buildForm(options: FirewallOptions): OptionsFormState {
  return {
    enable: isFlagSet(options.enable),
    policyIn: options.policy_in ?? "DROP",
    policyOut: options.policy_out ?? "ACCEPT",
    logRateLimit: options.log_ratelimit ?? "",
    ebtables: isFlagSet(options.ebtables ?? 1),
  };
}

function usePolicyOptions() {
  const { t } = useTranslation();
  return useMemo<SelectProps.Option[]>(() => [
    { label: t("firewall.actionAccept"), value: "ACCEPT", description: t("firewall.rules.acceptDescription") },
    { label: t("firewall.actionDrop"), value: "DROP", description: t("firewall.rules.dropDescription") },
    { label: t("firewall.actionReject"), value: "REJECT", description: t("firewall.rules.rejectDescription") },
  ], [t]);
}

function EditOptionsModal({ options, onDismiss, onSaved }: { options: FirewallOptions; onDismiss: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const policyOptions = usePolicyOptions();
  const [form, setForm] = useState<OptionsFormState>(() => buildForm(options));
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const update = <K extends keyof OptionsFormState>(key: K, value: OptionsFormState[K]) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    const params = new URLSearchParams();
    params.set("enable", form.enable ? "1" : "0");
    params.set("policy_in", form.policyIn || "DROP");
    params.set("policy_out", form.policyOut || "ACCEPT");
    params.set("ebtables", form.ebtables ? "1" : "0");
    setOptionalParameters(params, { log_ratelimit: form.logRateLimit }, true);
    setSaving(true);
    setSubmitError(null);
    try {
      await apiSend(FIREWALL_PATHS.options, "PUT", params);
      onSaved();
    } catch (error) {
      setSubmitError(errorMessage(error, t("firewall.updateOptionsFailed")));
      setSaving(false);
    }
  };

  return (
    <FormModal
      size="medium"
      header={t("firewall.editOptionsModalTitle")}
      submitLabel={t("firewall.common.saveChanges")}
      onSubmit={() => void submit()}
      onDismiss={onDismiss}
      submitting={saving}
      errorText={submitError}
    >
      <SpaceBetween size="l">
        <Toggle checked={form.enable} description={t("firewall.options.enableDescription")} onChange={({ detail }) => update("enable", detail.checked)}>
          {t("firewall.options.enableFirewall")}
        </Toggle>
        <ColumnLayout columns={2}>
          <FormField label={t("firewall.options.inputPolicy")} description={t("firewall.options.inputPolicyDescription")}>
            <Select selectedOption={policyOptions.find((option) => option.value === form.policyIn) ?? null} options={policyOptions} onChange={({ detail }) => update("policyIn", String(detail.selectedOption.value ?? "DROP"))} />
          </FormField>
          <FormField label={t("firewall.options.outputPolicy")} description={t("firewall.options.outputPolicyDescription")}>
            <Select selectedOption={policyOptions.find((option) => option.value === form.policyOut) ?? null} options={policyOptions} onChange={({ detail }) => update("policyOut", String(detail.selectedOption.value ?? "ACCEPT"))} />
          </FormField>
        </ColumnLayout>
        <FormField label={t("firewall.options.logRateLimitOptional")} description={t("firewall.options.logRateLimitDescription")} info={<InfoLink helpId="firewall.options.logRateLimit" />}>
          <Input value={form.logRateLimit} placeholder={t("firewall.options.logRateLimitPlaceholder")} onChange={({ detail }) => update("logRateLimit", detail.value)} />
        </FormField>
        <Checkbox checked={form.ebtables} description={t("firewall.options.ebtablesDescription")} onChange={({ detail }) => update("ebtables", detail.checked)}>
          {t("firewall.options.ebtablesLabel")}
        </Checkbox>
      </SpaceBetween>
    </FormModal>
  );
}

export default function FirewallOptionsPage() {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [options, setOptions] = useState<FirewallOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  usePageHelp("firewall.options");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setOptions((await apiGet<FirewallOptions>(FIREWALL_PATHS.options)) ?? {});
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("firewall.failedToLoadOptions")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  const values = options ? buildForm(options) : null;
  const pending = <StatusIndicator type="loading">{t("firewall.loadingOptions")}</StatusIndicator>;
  const flag = (on: boolean) => (on ? <StatusIndicator type="success">{t("firewall.enabled")}</StatusIndicator> : <StatusIndicator type="stopped">{t("firewall.disabled")}</StatusIndicator>);
  const policy = (value: string) => value;
  const rateLimit = (raw: string) => {
    if (!raw) return t("firewall.options.defaultValue");
    const parsed = parsePropertyString(raw);
    if (parsed.enable === "0") return t("firewall.disabled");
    const rate = parsed.rate ?? "1/second";
    return parsed.burst ? formatMessage(t("firewall.options.rateWithBurst"), { rate, burst: parsed.burst }) : rate;
  };

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={t("firewall.options.pageDescription")}
        info={<InfoLink helpId="firewall.options" />}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("firewall.options.refreshLabel")} loading={loading && !!options} onClick={() => void load()} />
            <Button disabled={!options} onClick={() => setEditing(true)}>{t("common.edit")}</Button>
          </SpaceBetween>
        }
      >
        {t("firewall.options.pageTitle")}
      </Header>

      {error ? (
        <Alert type="error" header={t("firewall.failedToLoadOptions")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      <Container header={<Header variant="h2" description={t("firewall.options.generalDescription")}>{t("firewall.options.general")}</Header>}>
        {!values ? (loading ? pending : <Box color="text-body-secondary">-</Box>) : (
          <KeyValuePairs
            columns={3}
            items={[
              { label: t("firewall.options.firewall"), value: flag(values.enable) },
              { label: t("firewall.options.ebtables"), value: flag(values.ebtables) },
              { label: t("firewall.options.logRateLimit"), value: rateLimit(values.logRateLimit) },
            ]}
          />
        )}
      </Container>

      <Container header={<Header variant="h2" description={t("firewall.options.policiesDescription")}>{t("firewall.options.policies")}</Header>}>
        {!values ? (loading ? pending : <Box color="text-body-secondary">-</Box>) : (
          <KeyValuePairs
            columns={3}
            items={[
              { label: t("firewall.options.inputPolicy"), value: policy(values.policyIn) },
              { label: t("firewall.options.outputPolicy"), value: policy(values.policyOut) },
            ]}
          />
        )}
      </Container>

      {editing && options ? (
        <EditOptionsModal
          options={options}
          onDismiss={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            addSuccess(t("firewall.updateOptionsSuccess"));
            void load();
          }}
        />
      ) : null}
    </SpaceBetween>
  );
}
