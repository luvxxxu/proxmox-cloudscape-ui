"use client";

import { useState } from "react";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Select from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { EMPTY_VALUE, formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { readPropertyValue, setOptionalParameters, updatePropertyValue } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import { HARDWARE_KEY } from "./hardware-tab";
import type { Translate, VmConfig, VmDetailData } from "./types";
import { decodeUrlValue, encodeFormBody, errorText, fetchProxmox, getConfigStringValue, guestPath, hasCloudInitDrive, isEnabled, optionValue, osTypeLabel, textOrDash, yesNo } from "./utils";

const CLOUD_INIT_KEY = /^(ciuser|cipassword|citype|ciupgrade|cicustom|nameserver|searchdomain|sshkeys|ipconfig\d+)$/;
/** Shown elsewhere on the page (title, details, notes) or internal. */
const HIDDEN_KEYS = new Set(["name", "description", "tags", "digest", "template"]);
const OPTION_KEYS = ["onboot", "startup", "ostype", "boot", "tablet", "hotplug", "acpi", "kvm", "freeze", "localtime", "startdate", "smbios1", "agent", "protection"];

interface OptionsForm {
  boot: string;
  onboot: boolean;
  agent: boolean;
  protection: boolean;
  hotplug: string;
  tablet: boolean;
  localtime: boolean;
}

interface CloudInitForm {
  ciuser: string;
  cipassword: string;
  nameserver: string;
  searchdomain: string;
  sshkeys: string;
  ipconfig0: string;
  citype: string;
}

function buildOptionsForm(config: VmConfig): OptionsForm {
  return {
    boot: getConfigStringValue(config.boot),
    onboot: isEnabled(config.onboot),
    agent: isEnabled(readPropertyValue(config.agent, "enabled")),
    protection: isEnabled(config.protection),
    hotplug: getConfigStringValue(config.hotplug),
    tablet: isEnabled(config.tablet ?? 1),
    localtime: isEnabled(config.localtime),
  };
}

function buildCloudInitForm(config: VmConfig): CloudInitForm {
  return {
    ciuser: getConfigStringValue(config.ciuser),
    cipassword: "",
    nameserver: getConfigStringValue(config.nameserver),
    searchdomain: getConfigStringValue(config.searchdomain),
    sshkeys: decodeUrlValue(getConfigStringValue(config.sshkeys)),
    ipconfig0: getConfigStringValue(config.ipconfig0),
    citype: getConfigStringValue(config.citype) || (/^w/.test(getConfigStringValue(config.ostype)) ? "configdrive2" : "nocloud"),
  };
}

function optionLabel(key: string, t: Translate) {
  const label = t(`vmDetail.options.keys.${key}`);
  return label.startsWith("vmDetail.") ? key : label;
}

function optionItems(config: VmConfig, t: Translate) {
  const value = (key: string) => getConfigStringValue(config[key]);
  const known: Record<string, string> = {
    onboot: yesNo(isEnabled(config.onboot), t),
    startup: value("startup") || t("vmDetail.options.defaultStartup"),
    ostype: osTypeLabel(config.ostype, t),
    boot: textOrDash(value("boot")),
    tablet: yesNo(isEnabled(config.tablet ?? 1), t),
    hotplug: value("hotplug") || t("vmDetail.options.defaultHotplug"),
    acpi: yesNo(isEnabled(config.acpi ?? 1), t),
    kvm: yesNo(isEnabled(config.kvm ?? 1), t),
    freeze: yesNo(isEnabled(config.freeze), t),
    localtime: yesNo(isEnabled(config.localtime), t),
    startdate: value("startdate") || t("vmDetail.options.defaultStartDate"),
    smbios1: textOrDash(value("smbios1")),
    agent: isEnabled(readPropertyValue(config.agent, "enabled")) ? t("vmDetail.options.enabled") : t("vmDetail.options.disabled"),
    protection: yesNo(isEnabled(config.protection), t),
  };
  const extra = Object.keys(config)
    .filter((key) => !OPTION_KEYS.includes(key) && !HIDDEN_KEYS.has(key) && !HARDWARE_KEY.test(key) && !CLOUD_INIT_KEY.test(key))
    .filter((key) => value(key) !== "")
    .sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  return [
    ...OPTION_KEYS.map((key) => ({ label: optionLabel(key, t), value: known[key] })),
    ...extra.map((key) => ({ label: optionLabel(key, t), value: value(key) })),
  ];
}

function sshKeySummary(value: string, t: Translate) {
  const keys = decodeUrlValue(value).split("\n").map((line) => line.trim()).filter(Boolean);
  if (!keys.length) return EMPTY_VALUE;
  const comments = keys.map((key) => key.split(/\s+/).slice(2).join(" ")).filter(Boolean);
  const count = formatMessage(t(keys.length === 1 ? "vmDetail.cloudInit.keyCount" : "vmDetail.cloudInit.keysCount"), { count: keys.length });
  return comments.length ? `${count} (${comments.join(", ")})` : count;
}

export default function OptionsTab({ data, vmid, onChanged }: { data: VmDetailData; vmid: number; onChanged: () => Promise<void> }) {
  const { t } = useTranslation();
  const [modal, setModal] = useState<"options" | "cloudinit" | null>(null);
  const { config } = data;
  const ipConfigs = Object.keys(config).filter((key) => /^ipconfig\d+$/.test(key)).sort((left, right) => left.localeCompare(right, undefined, { numeric: true }));
  const cloudInitDrive = hasCloudInitDrive(config);

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description={t("vmDetail.options.description")}
            actions={<Button onClick={() => setModal("options")}>{t("common.edit")}</Button>}
          >
            {t("vmDetail.options.title")}
          </Header>
        }
      >
        <KeyValuePairs columns={3} items={optionItems(config, t)} />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink helpId="vmDetail.cloudInit" />}
            description={cloudInitDrive ? t("vmDetail.cloudInit.description") : t("vmDetail.cloudInit.noDrive")}
            actions={<Button onClick={() => setModal("cloudinit")}>{t("common.edit")}</Button>}
          >
            {t("vmDetail.cloudInit.title")}
          </Header>
        }
      >
        <KeyValuePairs
          columns={3}
          items={[
            { label: t("vmDetail.cloudInit.user"), value: textOrDash(getConfigStringValue(config.ciuser)) },
            { label: t("vmDetail.cloudInit.password"), value: getConfigStringValue(config.cipassword) ? t("vmDetail.cloudInit.passwordSet") : EMPTY_VALUE },
            { label: t("vmDetail.cloudInit.dnsServers"), value: textOrDash(getConfigStringValue(config.nameserver)) },
            { label: t("vmDetail.cloudInit.searchDomain"), value: textOrDash(getConfigStringValue(config.searchdomain)) },
            { label: t("vmDetail.cloudInit.sshKeys"), value: sshKeySummary(getConfigStringValue(config.sshkeys), t) },
            { label: t("vmDetail.cloudInit.type"), value: textOrDash(getConfigStringValue(config.citype)) },
            ...(ipConfigs.length ? ipConfigs : ["ipconfig0"]).map((key) => ({
              label: formatMessage(t("vmDetail.cloudInit.ipConfigFor"), { key: key.replace("ipconfig", "net") }),
              value: textOrDash(getConfigStringValue(config[key])),
            })),
            ...(config.ciupgrade !== undefined ? [{ label: t("vmDetail.cloudInit.upgrade"), value: yesNo(isEnabled(config.ciupgrade), t) }] : []),
            ...(config.cicustom ? [{ label: t("vmDetail.cloudInit.custom"), value: getConfigStringValue(config.cicustom) }] : []),
          ]}
        />
      </Container>
      {modal === "options" && <EditOptionsModal data={data} vmid={vmid} onDismiss={() => setModal(null)} onChanged={onChanged} />}
      {modal === "cloudinit" && <EditCloudInitModal data={data} vmid={vmid} onDismiss={() => setModal(null)} onChanged={onChanged} />}
    </SpaceBetween>
  );
}

function EditOptionsModal({ data, vmid, onDismiss, onChanged }: { data: VmDetailData; vmid: number; onDismiss: () => void; onChanged: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [form, setForm] = useState(() => buildOptionsForm(data.config));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (patch: Partial<OptionsForm>) => setForm((current) => ({ ...current, ...patch }));

  const save = async () => {
    try {
      setSaving(true);
      setError(null);
      const params = new URLSearchParams();
      setOptionalParameters(params, { boot: form.boot, hotplug: form.hotplug }, true);
      params.set("onboot", form.onboot ? "1" : "0");
      params.set("agent", updatePropertyValue(data.config.agent, "enabled", form.agent ? "1" : "0"));
      params.set("protection", form.protection ? "1" : "0");
      params.set("tablet", form.tablet ? "1" : "0");
      params.set("localtime", form.localtime ? "1" : "0");
      await fetchProxmox(guestPath(data.node, vmid, "/config"), { method: "PUT", ...encodeFormBody(params) });
      addSuccess(t("vmDetail.options.updated"));
      onDismiss();
      await onChanged();
    } catch (saveError) {
      setError(errorText(saveError, t("vmDetail.options.updateFailed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal visible header={t("vmDetail.options.edit")} submitLabel={t("vmDetail.saveChanges")} loading={saving} error={error} onDismiss={onDismiss} onSubmit={() => void save()}>
      <FormField label={t("vmDetail.options.keys.boot")} description={t("vmDetail.options.bootDescription")}>
        <Input value={form.boot} placeholder={t("vmDetail.options.bootPlaceholder")} onChange={({ detail }) => update({ boot: detail.value })} />
      </FormField>
      <FormField label={t("vmDetail.options.keys.hotplug")} description={t("vmDetail.options.hotplugDescription")}>
        <Input value={form.hotplug} placeholder={t("vmDetail.options.hotplugPlaceholder")} onChange={({ detail }) => update({ hotplug: detail.value })} />
      </FormField>
      <Checkbox checked={form.onboot} description={t("vmDetail.options.onbootDescription")} onChange={({ detail }) => update({ onboot: detail.checked })}>
        {t("vmDetail.options.keys.onboot")}
      </Checkbox>
      <Checkbox checked={form.agent} description={t("vmDetail.options.agentDescription")} onChange={({ detail }) => update({ agent: detail.checked })}>
        {t("vmDetail.options.keys.agent")}
      </Checkbox>
      <Checkbox checked={form.protection} description={t("vmDetail.options.protectionDescription")} onChange={({ detail }) => update({ protection: detail.checked })}>
        {t("vmDetail.options.keys.protection")}
      </Checkbox>
      <Checkbox checked={form.tablet} description={t("vmDetail.options.tabletDescription")} onChange={({ detail }) => update({ tablet: detail.checked })}>
        {t("vmDetail.options.keys.tablet")}
      </Checkbox>
      <Checkbox checked={form.localtime} description={t("vmDetail.options.localtimeDescription")} onChange={({ detail }) => update({ localtime: detail.checked })}>
        {t("vmDetail.options.keys.localtime")}
      </Checkbox>
    </FormModal>
  );
}

function EditCloudInitModal({ data, vmid, onDismiss, onChanged }: { data: VmDetailData; vmid: number; onDismiss: () => void; onChanged: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [form, setForm] = useState(() => buildCloudInitForm(data.config));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (patch: Partial<CloudInitForm>) => setForm((current) => ({ ...current, ...patch }));
  const typeOptions = [
    { label: "NoCloud", value: "nocloud" },
    { label: "ConfigDrive2", value: "configdrive2" },
  ];
  const passwordSet = Boolean(getConfigStringValue(data.config.cipassword));

  const save = async () => {
    try {
      setSaving(true);
      setError(null);
      const params = new URLSearchParams();
      setOptionalParameters(params, {
        ciuser: form.ciuser,
        nameserver: form.nameserver,
        searchdomain: form.searchdomain,
        sshkeys: form.sshkeys.trim() ? encodeURIComponent(form.sshkeys.trim()) : "",
        ipconfig0: form.ipconfig0,
      }, true);
      params.set("citype", form.citype || "nocloud");
      if (form.cipassword.trim()) params.set("cipassword", form.cipassword);
      await fetchProxmox(guestPath(data.node, vmid, "/config"), { method: "PUT", ...encodeFormBody(params) });
      addSuccess(t("vmDetail.cloudInit.updated"));
      onDismiss();
      await onChanged();
    } catch (saveError) {
      setError(errorText(saveError, t("vmDetail.cloudInit.updateFailed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal visible size="medium" header={t("vmDetail.cloudInit.edit")} submitLabel={t("vmDetail.saveChanges")} loading={saving} error={error} onDismiss={onDismiss} onSubmit={() => void save()}>
      <FormField label={t("vmDetail.cloudInit.user")} description={t("vmDetail.cloudInit.userDescription")}>
        <Input value={form.ciuser} placeholder={t("vmDetail.cloudInit.userPlaceholder")} onChange={({ detail }) => update({ ciuser: detail.value })} />
      </FormField>
      <FormField label={t("vmDetail.cloudInit.password")} description={passwordSet ? t("vmDetail.cloudInit.passwordKeep") : undefined}>
        <Input type="password" value={form.cipassword} placeholder={t("vmDetail.cloudInit.passwordPlaceholder")} onChange={({ detail }) => update({ cipassword: detail.value })} />
      </FormField>
      <FormField label={t("vmDetail.cloudInit.dnsServers")} description={t("vmDetail.cloudInit.dnsDescription")}>
        <Input value={form.nameserver} placeholder={t("vmDetail.cloudInit.dnsPlaceholder")} onChange={({ detail }) => update({ nameserver: detail.value })} />
      </FormField>
      <FormField label={t("vmDetail.cloudInit.searchDomain")} description={t("vmDetail.cloudInit.searchDomainDescription")}>
        <Input value={form.searchdomain} placeholder={t("vmDetail.cloudInit.searchDomainPlaceholder")} onChange={({ detail }) => update({ searchdomain: detail.value })} />
      </FormField>
      <FormField label={t("vmDetail.cloudInit.sshKeys")} description={t("vmDetail.cloudInit.sshKeysDescription")}>
        <Textarea value={form.sshkeys} rows={4} placeholder={t("vmDetail.cloudInit.sshKeysPlaceholder")} onChange={({ detail }) => update({ sshkeys: detail.value })} />
      </FormField>
      <FormField label={formatMessage(t("vmDetail.cloudInit.ipConfigFor"), { key: "net0" })} description={t("vmDetail.cloudInit.ipConfigDescription")}>
        <Input value={form.ipconfig0} placeholder={t("vmDetail.cloudInit.ipConfigPlaceholder")} onChange={({ detail }) => update({ ipconfig0: detail.value })} />
      </FormField>
      <FormField label={t("vmDetail.cloudInit.type")} description={t("vmDetail.cloudInit.typeDescription")}>
        <Select
          selectedOption={typeOptions.find((option) => option.value === form.citype) ?? null}
          onChange={({ detail }) => update({ citype: optionValue(detail.selectedOption) || "nocloud" })}
          options={typeOptions}
        />
      </FormField>
    </FormModal>
  );
}
