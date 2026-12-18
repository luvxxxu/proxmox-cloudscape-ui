"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Textarea from "@cloudscape-design/components/textarea";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import { useNotifications } from "@/app/components/notifications";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, apiSend, errorMessage } from "@/app/cluster/_shared/api";
import {
  EMPTY_OPTIONS_FORM, OPTIONS_PATH, buildOptionsForm, buildOptionsParams, useOptionChoices, validateOptionsForm,
  type ClusterOptions, type OptionsFormErrors, type OptionsFormState,
} from "../_components/options-model";

export default function EditClusterOptionsPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { addSuccess } = useNotifications();
  const choices = useOptionChoices();
  const [form, setForm] = useState<OptionsFormState>(EMPTY_OPTIONS_FORM);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errors, setErrors] = useState<OptionsFormErrors>({});
  const [saving, setSaving] = useState(false);
  usePageHelp("cluster.options");
  usePageBreadcrumbs([
    { text: "Proxmox VE", href: "/" },
    { text: t("cluster.options.pageTitle"), href: "/cluster/options" },
    { text: t("common.edit"), href: "/cluster/options/edit" },
  ]);

  const load = useCallback(async () => {
    try {
      const options = await apiGet<ClusterOptions>(OPTIONS_PATH);
      setForm(buildOptionsForm(options ?? {}));
      setLoaded(true);
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error, t("cluster.options.failedToLoad")));
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  const update = <K extends keyof OptionsFormState>(key: K, value: OptionsFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };
  const selected = (options: readonly SelectProps.Option[], value: string) => options.find((option) => option.value === value) ?? null;
  const withDefault = (options: readonly SelectProps.Option[]): SelectProps.Option[] => [{ label: t("cluster.options.defaultValue"), value: "" }, ...options];

  const submit = async () => {
    const nextErrors = validateOptionsForm(form, t);
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    setSaving(true);
    setSubmitError(null);
    try {
      await apiSend(OPTIONS_PATH, "PUT", buildOptionsParams(form));
      addSuccess(t("cluster.options.saveSuccess"));
      router.push("/cluster/options");
    } catch (error) {
      setSubmitError(errorMessage(error, t("cluster.options.saveFailed")));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <Form
        header={<Header variant="h1" description={t("cluster.options.editDescription")} info={<InfoLink helpId="cluster.options" />}>{t("cluster.options.editTitle")}</Header>}
        errorText={submitError}
        errorIconAriaLabel={t("common.error")}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button formAction="none" variant="link" disabled={saving} onClick={() => router.push("/cluster/options")}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={saving} disabled={!loaded}>{t("cluster.options.saveChanges")}</Button>
          </SpaceBetween>
        }
      >
        {loadError ? (
          <Alert type="error" header={t("cluster.options.failedToLoad")} action={<Button formAction="none" onClick={() => void load()}>{t("common.retry")}</Button>}>
            {loadError}
          </Alert>
        ) : !loaded ? (
          <StatusIndicator type="loading">{t("cluster.options.loading")}</StatusIndicator>
        ) : (
          <SpaceBetween size="l">
            <Container header={<Header variant="h2" description={t("cluster.options.generalDescription")}>{t("cluster.options.general")}</Header>}>
              <ColumnLayout columns={2}>
                <FormField label={t("cluster.options.keyboard")} description={t("cluster.options.keyboardDescription")}>
                  <Select selectedOption={selected(withDefault(choices.keyboard), form.keyboard)} options={withDefault(choices.keyboard)} placeholder={t("cluster.options.selectKeyboard")} onChange={({ detail }) => update("keyboard", String(detail.selectedOption.value ?? ""))} />
                </FormField>
                <FormField label={t("cluster.options.consoleViewer")} description={t("cluster.options.consoleDescription")}>
                  <Select selectedOption={selected(withDefault(choices.consoleViewer), form.console)} options={withDefault(choices.consoleViewer)} placeholder={t("cluster.options.selectConsole")} onChange={({ detail }) => update("console", String(detail.selectedOption.value ?? ""))} />
                </FormField>
                <FormField label={t("cluster.options.emailFrom")} description={t("cluster.options.emailDescription")} errorText={errors.emailFrom}>
                  <Input type="email" value={form.emailFrom} placeholder={t("cluster.options.emailPlaceholder")} onChange={({ detail }) => update("emailFrom", detail.value)} />
                </FormField>
                <FormField label={t("cluster.options.httpProxy")} description={t("cluster.options.proxyDescription")} errorText={errors.httpProxy}>
                  <Input value={form.httpProxy} placeholder={t("cluster.options.proxyPlaceholder")} onChange={({ detail }) => update("httpProxy", detail.value)} />
                </FormField>
                <FormField label={t("cluster.options.macPrefix")} description={t("cluster.options.macPrefixDescription")} errorText={errors.macPrefix}>
                  <Input value={form.macPrefix} placeholder={t("cluster.options.macPrefixPlaceholder")} onChange={({ detail }) => update("macPrefix", detail.value)} />
                </FormField>
                <FormField label={t("cluster.options.u2fAppId")} description={t("cluster.options.u2fDescription")}>
                  <Input value={form.u2fAppId} placeholder={t("cluster.options.u2fPlaceholder")} onChange={({ detail }) => update("u2fAppId", detail.value)} />
                </FormField>
              </ColumnLayout>
            </Container>

            <Container header={<Header variant="h2" description={t("cluster.options.migrationDescription")}>{t("cluster.options.migrationAndHa")}</Header>}>
              <ColumnLayout columns={2}>
                <FormField label={t("cluster.options.migrationType")} description={t("cluster.options.migrationTypeDescription")}>
                  <Select selectedOption={selected(withDefault(choices.migrationType), form.migrationType)} options={withDefault(choices.migrationType)} placeholder={t("cluster.options.selectMigrationType")} onChange={({ detail }) => update("migrationType", String(detail.selectedOption.value ?? ""))} />
                </FormField>
                <FormField label={t("cluster.options.migrationNetwork")} description={t("cluster.options.migrationNetworkDescription")} errorText={errors.migrationNetwork}>
                  <Input value={form.migrationNetwork} placeholder={t("cluster.options.cidrPlaceholder")} onChange={({ detail }) => update("migrationNetwork", detail.value)} />
                </FormField>
                <FormField label={t("cluster.options.haShutdownPolicy")} description={t("cluster.options.haShutdownPolicyDescription")} info={<InfoLink helpId="cluster.options.haShutdownPolicy" />}>
                  <Select selectedOption={selected(withDefault(choices.haPolicy), form.haShutdownPolicy)} options={withDefault(choices.haPolicy)} placeholder={t("cluster.options.selectHaShutdownPolicy")} onChange={({ detail }) => update("haShutdownPolicy", String(detail.selectedOption.value ?? ""))} />
                </FormField>
              </ColumnLayout>
            </Container>

            <Container header={<Header variant="h2" description={t("cluster.options.notesDescription")}>{t("cluster.options.notes")}</Header>}>
              <FormField label={t("cluster.options.description")} stretch>
                <Textarea value={form.description} rows={5} placeholder={t("cluster.options.descriptionPlaceholder")} onChange={({ detail }) => update("description", detail.value)} />
              </FormField>
            </Container>
          </SpaceBetween>
        )}
      </Form>
    </form>
  );
}
