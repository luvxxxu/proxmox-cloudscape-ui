"use client";

import { useMemo, useState } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Input from "@cloudscape-design/components/input";
import Modal from "@cloudscape-design/components/modal";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { parseNetworkIpv4 as parseIpv4Cidr } from "@/app/lib/resource-api";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { interfaceTypeLabel, ipv4Cidr, type PveNetwork } from "./network-data";

export interface NetworkFormState {
  node: string;
  iface: string;
  type: string;
  ipv4Cidr: string;
  gateway: string;
  autostart: boolean;
  comments: string;
  bridgePorts: string;
  bondSlaves: string;
  bondMode: string;
  vlanRawDevice: string;
  vlanTag: string;
}

type FormErrors = Partial<Record<keyof NetworkFormState, string>>;

export const CREATE_TYPES = ["bridge", "bond", "vlan"] as const;

const BOND_MODE_VALUES = ["balance-rr", "active-backup", "balance-xor", "broadcast", "802.3ad", "balance-tlb", "balance-alb"] as const;

export const EMPTY_FORM: NetworkFormState = {
  node: "",
  iface: "",
  type: "bridge",
  ipv4Cidr: "",
  gateway: "",
  autostart: true,
  comments: "",
  bridgePorts: "",
  bondSlaves: "",
  bondMode: "active-backup",
  vlanRawDevice: "",
  vlanTag: "",
};

export function buildFormState(network: PveNetwork): NetworkFormState {
  return {
    node: network.node,
    iface: network.iface,
    type: network.type,
    ipv4Cidr: ipv4Cidr(network),
    gateway: network.gateway ?? "",
    autostart: network.autostart === 1,
    comments: network.comments ?? "",
    bridgePorts: network.bridge_ports ?? "",
    bondSlaves: network.slaves ?? "",
    bondMode: network.bond_mode ?? "active-backup",
    vlanRawDevice: network.vlan_raw_device ?? network["vlan-raw-device"] ?? "",
    vlanTag: String(network.vlan_id ?? network["vlan-id"] ?? ""),
  };
}

/** Request parameters for POST (create) and PUT (edit) /nodes/{node}/network. Throws on an invalid IPv4 address. */
function buildRequestParams(formState: NetworkFormState, mode: "create" | "edit") {
  const params = new URLSearchParams();
  const deleteFields: string[] = [];
  const iface = formState.iface.trim();
  const gateway = formState.gateway.trim();
  const comments = formState.comments.trim();
  const { address, netmask } = parseIpv4Cidr(formState.ipv4Cidr);

  const setOrDelete = (key: string, value: string) => {
    if (value) params.set(key, value);
    else if (mode === "edit") deleteFields.push(key);
  };

  if (iface) params.set("iface", iface);
  if (mode === "create") params.set("type", formState.type);
  params.set("autostart", formState.autostart ? "1" : "0");
  setOrDelete("address", address);
  setOrDelete("netmask", netmask);
  setOrDelete("gateway", gateway);
  setOrDelete("comments", comments);

  if (formState.type === "bridge") setOrDelete("bridge_ports", formState.bridgePorts.trim());
  if (formState.type === "bond") {
    setOrDelete("slaves", formState.bondSlaves.trim());
    setOrDelete("bond_mode", formState.bondMode.trim());
  }
  if (formState.type === "vlan") {
    setOrDelete("vlan-raw-device", formState.vlanRawDevice.trim());
    setOrDelete("vlan-id", formState.vlanTag.trim());
  }

  if (mode === "edit" && deleteFields.length > 0) params.set("delete", deleteFields.join(","));
  return params;
}

function optionValue(option: SelectProps.Option | null) {
  return typeof option?.value === "string" ? option.value : "";
}

export default function NetworkFormModal({ mode, initial, nodeOptions, onDismiss, onSaved }: {
  mode: "create" | "edit";
  initial: NetworkFormState;
  nodeOptions: SelectProps.Option[];
  onDismiss: () => void;
  onSaved: (form: NetworkFormState) => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const setValue = <K extends keyof NetworkFormState>(key: K, value: NetworkFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
  };

  const typeOptions = useMemo<SelectProps.Option[]>(
    () => CREATE_TYPES.map((type) => ({ label: interfaceTypeLabel(type, t), value: type })),
    [t],
  );
  // Bond mode names are Linux bonding driver modes and aren't translated.
  const bondModeOptions: SelectProps.Option[] = BOND_MODE_VALUES.map((value) => ({ label: value, value }));
  const selectedType = typeOptions.find((option) => option.value === form.type) ?? { label: interfaceTypeLabel(form.type, t), value: form.type };

  const close = () => {
    if (!submitting) onDismiss();
  };

  const submit = async () => {
    if (submitting) return;
    const nextErrors: FormErrors = {};
    if (!form.node.trim()) nextErrors.node = t("network.nodeRequired");
    if (!form.iface.trim()) nextErrors.iface = t("network.interfaceNameRequired");
    try {
      parseIpv4Cidr(form.ipv4Cidr);
    } catch (error) {
      nextErrors.ipv4Cidr = error instanceof Error ? t("network.form.ipv4Invalid") : undefined;
    }
    if (form.type === "vlan" && form.vlanTag.trim() && !/^\d+$/.test(form.vlanTag.trim())) nextErrors.vlanTag = t("network.form.vlanTagInvalid");
    setErrors(nextErrors);
    setSubmitError(null);
    if (Object.values(nextErrors).some(Boolean)) return;

    const node = form.node.trim();
    try {
      setSubmitting(true);
      const params = buildRequestParams(form, mode);
      await requestResource<string>(mode === "create" ? `/api/proxmox/nodes/${node}/network` : `/api/proxmox/nodes/${node}/network/${form.iface}`, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        body: params.toString(),
      });
      onSaved(form);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : t(mode === "create" ? "network.createFailed" : "network.updateFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible
      onDismiss={close}
      closeAriaLabel={t("common.close")}
      header={mode === "create" ? t("network.createModalTitle") : t("network.editModalTitle")}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" disabled={submitting} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={submitting} onClick={() => void submit()}>
              {mode === "create" ? t("network.createInterface") : t("network.form.saveChanges")}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Form errorText={submitError} errorIconAriaLabel={t("common.error")}>
          <SpaceBetween size="m">
            <ColumnLayout columns={2}>
              <FormField label={t("network.node")} errorText={errors.node}>
                <Select
                  selectedOption={nodeOptions.find((option) => option.value === form.node) ?? (form.node ? { label: form.node, value: form.node } : null)}
                  onChange={({ detail }) => setValue("node", optionValue(detail.selectedOption))}
                  options={nodeOptions}
                  placeholder={t("network.form.nodePlaceholder")}
                  disabled={mode === "edit"}
                />
              </FormField>
              <FormField label={t("network.typeLabel")}>
                <Select
                  selectedOption={selectedType}
                  onChange={({ detail }) => setValue("type", optionValue(detail.selectedOption))}
                  options={typeOptions}
                  disabled={mode === "edit"}
                />
              </FormField>
            </ColumnLayout>
            <FormField
              label={t("network.interfaceNameLabel")}
              description={mode === "create" ? t("network.form.nameDescription") : undefined}
              errorText={errors.iface}
            >
              <Input
                value={form.iface}
                placeholder={form.type === "vlan" ? t("network.form.vlanNamePlaceholder") : form.type === "bond" ? t("network.form.bondNamePlaceholder") : t("network.interfaceNamePlaceholder")}
                onChange={({ detail }) => setValue("iface", detail.value)}
                disabled={mode === "edit"}
              />
            </FormField>
            <ColumnLayout columns={2}>
              <FormField label={<>{t("network.ipv4Cidr")} <i>{t("network.form.optional")}</i></>} errorText={errors.ipv4Cidr}>
                <Input
                  value={form.ipv4Cidr}
                  placeholder={t("network.ipv4CidrPlaceholder")}
                  onChange={({ detail }) => setValue("ipv4Cidr", detail.value)}
                />
              </FormField>
              <FormField label={<>{t("network.gatewayLabel")} <i>{t("network.form.optional")}</i></>}>
                <Input
                  value={form.gateway}
                  placeholder={t("network.gatewayPlaceholder")}
                  onChange={({ detail }) => setValue("gateway", detail.value)}
                />
              </FormField>
            </ColumnLayout>
            {form.type === "bridge" ? (
              <FormField label={<>{t("network.bridgePorts")} <i>{t("network.form.optional")}</i></>} description={t("network.bridgePortsHelp")}>
                <Input
                  value={form.bridgePorts}
                  placeholder={t("network.bridgePortsPlaceholder")}
                  onChange={({ detail }) => setValue("bridgePorts", detail.value)}
                />
              </FormField>
            ) : null}
            {form.type === "bond" ? (
              <ColumnLayout columns={2}>
                <FormField label={t("network.bondSlaves")} description={t("network.bondSlavesHelp")}>
                  <Input
                    value={form.bondSlaves}
                    placeholder={t("network.bondSlavesPlaceholder")}
                    onChange={({ detail }) => setValue("bondSlaves", detail.value)}
                  />
                </FormField>
                <FormField label={t("network.bondMode")}>
                  <Select
                    selectedOption={bondModeOptions.find((option) => option.value === form.bondMode) ?? null}
                    onChange={({ detail }) => setValue("bondMode", optionValue(detail.selectedOption))}
                    options={bondModeOptions}
                    placeholder={t("network.selectBondMode")}
                  />
                </FormField>
              </ColumnLayout>
            ) : null}
            {form.type === "vlan" ? (
              <ColumnLayout columns={2}>
                <FormField label={t("network.vlanRawDevice")} description={t("network.form.vlanRawDeviceDescription")}>
                  <Input
                    value={form.vlanRawDevice}
                    placeholder={t("network.vlanRawDevicePlaceholder")}
                    onChange={({ detail }) => setValue("vlanRawDevice", detail.value)}
                  />
                </FormField>
                <FormField label={t("network.vlanTag")} constraintText={t("network.form.vlanTagConstraint")} errorText={errors.vlanTag}>
                  <Input
                    type="number"
                    value={form.vlanTag}
                    placeholder={t("network.vlanTagPlaceholder")}
                    onChange={({ detail }) => setValue("vlanTag", detail.value)}
                  />
                </FormField>
              </ColumnLayout>
            ) : null}
            <Checkbox
              checked={form.autostart}
              description={t("network.form.autostartDescription")}
              onChange={({ detail }) => setValue("autostart", detail.checked)}
            >
              {t("network.autostart")}
            </Checkbox>
            <FormField label={<>{t("network.commentsLabel")} <i>{t("network.form.optional")}</i></>}>
              <Textarea
                value={form.comments}
                rows={2}
                placeholder={t("network.commentsPlaceholder")}
                onChange={({ detail }) => setValue("comments", detail.value)}
              />
            </FormField>
          </SpaceBetween>
        </Form>
      </form>
    </Modal>
  );
}
