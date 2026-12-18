"use client";

import { useState } from "react";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Toggle from "@cloudscape-design/components/toggle";
import { formatMessage, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { ContainerScope, PveContainerConfig } from "./types";
import { configString, containerPath, encodeFormBody, errorText, fetchProxmox, isEnabled, optionValue } from "./utils";

interface OptionsForm { onboot: boolean; protection: boolean; cmode: string }

/** Configuration keys shown elsewhere on the page; anything else is listed under "Additional configuration". */
const SHOWN_KEYS = new Set([
  "hostname", "description", "tags", "template", "digest",
  "cores", "cpulimit", "cpuunits", "memory", "swap", "rootfs",
  "nameserver", "searchdomain",
  "onboot", "startup", "protection", "cmode", "tty", "console", "unprivileged", "features", "ostype", "arch", "timezone", "hookscript", "lock",
]);
const SHOWN_PATTERN = /^(net|mp|unused)\d+$/;

/** Options tab: startup, protection, and console behavior (editable), then the remaining configuration. */
export default function OptionsTab({ scope, config, reload }: { scope: ContainerScope; config: PveContainerConfig; reload: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<OptionsForm>({ onboot: false, protection: false, cmode: "console" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const yesNo = (value: boolean) => (value ? t("containerDetail.yes") : t("containerDetail.no"));
  const consoleModes = [
    { label: t("containerDetail.options.cmodeConsole"), value: "console" },
    { label: t("containerDetail.options.cmodeShell"), value: "shell" },
    { label: t("containerDetail.options.cmodeTty"), value: "tty" },
  ];
  const cmode = configString(config.cmode) || "console";
  const additional = Object.entries(config)
    .filter(([key, value]) => !SHOWN_KEYS.has(key) && !SHOWN_PATTERN.test(key) && value !== null && value !== undefined && value !== "")
    .sort(([left], [right]) => left.localeCompare(right, undefined, { numeric: true }))
    .map(([key, value]) => ({ label: key, value: typeof value === "boolean" ? yesNo(value) : String(value) }));

  const openEditor = () => {
    setForm({ onboot: isEnabled(config.onboot), protection: isEnabled(config.protection), cmode });
    setError(null);
    setEditing(true);
  };

  const save = async () => {
    try {
      setSaving(true);
      setError(null);
      const params = new URLSearchParams();
      params.set("onboot", form.onboot ? "1" : "0");
      params.set("protection", form.protection ? "1" : "0");
      params.set("cmode", form.cmode || "console");
      await fetchProxmox(`${containerPath(scope.node, scope.vmid)}/config`, { method: "PUT", ...encodeFormBody(params) });
      addSuccess(formatMessage(t("containerDetail.options.updated"), { id: scope.vmid }));
      setEditing(false);
      await reload();
    } catch (saveError) {
      setError(errorText(saveError, t("containerDetail.options.failed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description={t("containerDetail.options.description")}
            info={<InfoLink helpId="containerDetail.options" />}
            actions={<Button onClick={openEditor}>{t("containerDetail.options.edit")}</Button>}
          >
            {t("containerDetail.options.title")}
          </Header>
        }
      >
        <KeyValuePairs
          columns={4}
          items={[
            { label: t("containerDetail.options.onboot"), value: yesNo(isEnabled(config.onboot)) },
            { label: t("containerDetail.options.startup"), value: valueOrDash(configString(config.startup)) },
            { label: t("containerDetail.options.protection"), value: yesNo(isEnabled(config.protection)) },
            { label: t("containerDetail.options.unprivileged"), value: yesNo(isEnabled(config.unprivileged)) },
            { label: t("containerDetail.options.consoleMode"), value: consoleModes.find((mode) => mode.value === cmode)?.label ?? cmode },
            { label: t("containerDetail.options.console"), value: yesNo(config.console === undefined || config.console === null || isEnabled(config.console)) },
            { label: t("containerDetail.options.tty"), value: valueOrDash(configString(config.tty)) },
            { label: t("containerDetail.options.features"), value: valueOrDash(configString(config.features)) },
            { label: t("containerDetail.options.ostype"), value: valueOrDash(configString(config.ostype)) },
            { label: t("containerDetail.options.arch"), value: valueOrDash(configString(config.arch)) },
            { label: t("containerDetail.options.timezone"), value: valueOrDash(configString(config.timezone)) },
            { label: t("containerDetail.options.hookscript"), value: valueOrDash(configString(config.hookscript)) },
            ...(configString(config.lock) ? [{ label: t("containerDetail.options.lock"), value: configString(config.lock) }] : []),
          ]}
        />
      </Container>
      {additional.length > 0 ? (
        <Container header={<Header variant="h2" description={t("containerDetail.options.additionalDescription")}>{t("containerDetail.options.additional")}</Header>}>
          <KeyValuePairs columns={4} items={additional} />
        </Container>
      ) : null}
      <FormModal
        visible={editing}
        header={t("containerDetail.options.editTitle")}
        submitLabel={t("common.save")}
        loading={saving}
        error={error}
        errorHeader={t("containerDetail.options.failed")}
        onDismiss={() => setEditing(false)}
        onSubmit={() => void save()}
      >
        <Toggle checked={form.onboot} description={t("containerDetail.options.onbootDescription")} onChange={({ detail }) => setForm((current) => ({ ...current, onboot: detail.checked }))}>
          {t("containerDetail.options.onboot")}
        </Toggle>
        <Toggle checked={form.protection} description={t("containerDetail.options.protectionDescription")} onChange={({ detail }) => setForm((current) => ({ ...current, protection: detail.checked }))}>
          {t("containerDetail.options.protection")}
        </Toggle>
        <FormField label={t("containerDetail.options.consoleMode")} description={t("containerDetail.options.consoleModeDescription")}>
          <Select
            selectedOption={consoleModes.find((mode) => mode.value === form.cmode) ?? null}
            onChange={({ detail }) => setForm((current) => ({ ...current, cmode: optionValue(detail.selectedOption) || "console" }))}
            options={consoleModes}
          />
        </FormField>
      </FormModal>
    </SpaceBetween>
  );
}
