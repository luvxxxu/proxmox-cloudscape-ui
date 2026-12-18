"use client";

import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import Tiles from "@cloudscape-design/components/tiles";
import Toggle from "@cloudscape-design/components/toggle";
import { InfoLink } from "@/app/components/page-meta";
import { OptionSelect, OptionalLabel, optionLabel, type Translate } from "./form-controls";
import {
  AGENT_TYPE_OPTIONS,
  BIOS_OPTIONS,
  CPU_FLAGS,
  CPU_TYPE_OPTIONS,
  DISK_CACHE_OPTIONS,
  DISK_FORMAT_OPTIONS,
  HOTPLUG_OPTIONS,
  HUGEPAGES_OPTIONS,
  MACHINE_TYPE_OPTIONS,
  NETWORK_MODEL_OPTIONS,
  OS_TYPE_OPTIONS,
  SCSI_CONTROLLER_OPTIONS,
  VGA_TYPE_OPTIONS,
  type FieldKey,
  type VmCreateForm,
} from "./vm-form";

export interface StepProps {
  form: VmCreateForm;
  update: (patch: Partial<VmCreateForm>) => void;
  /** Error text for a field, once its step has been validated. */
  error: (field: FieldKey) => string | undefined;
  t: Translate;
}

export interface NodeResources {
  nodeOptions: SelectProps.Option[];
  nodesLoading: boolean;
  isoOptions: SelectProps.Option[];
  storageOptions: SelectProps.Option[];
  bridgeOptions: SelectProps.Option[];
  resourcesLoading: boolean;
}

function byValue(options: SelectProps.Option[], value: string) {
  return options.find((option) => option.value === value) ?? null;
}

function resourceStatus(node: string, loading: boolean): SelectProps["statusType"] {
  if (!node) return "pending";
  return loading ? "loading" : "finished";
}

export function NameStep({ form, update, error, t, resources, onNodeChange }: StepProps & { resources: NodeResources; onNodeChange: (node: string) => void }) {
  return (
    <Container header={<Header variant="h2" description={t("vms.create.sections.generalDescription")}>{t("vms.create.sections.general")}</Header>}>
      <SpaceBetween size="l">
        <FormField label={t("vms.create.fields.name")} description={t("vms.create.fields.nameDescription")} constraintText={t("vms.create.fields.nameConstraint")} errorText={error("name")}>
          <Input value={form.name} onChange={({ detail }) => update({ name: detail.value })} placeholder={t("vms.create.fields.namePlaceholder")} />
        </FormField>
        <FormField label={t("vms.create.fields.node")} description={t("vms.create.fields.nodeDescription")} errorText={error("node")}>
          <Select
            selectedOption={byValue(resources.nodeOptions, form.node)}
            onChange={({ detail }) => onNodeChange(String(detail.selectedOption.value ?? ""))}
            options={resources.nodeOptions}
            placeholder={t("vms.create.fields.nodePlaceholder")}
            loadingText={t("vms.create.loadingNodes")}
            empty={t("vms.create.fields.nodeEmpty")}
            filteringType="auto"
            statusType={resources.nodesLoading ? "loading" : "finished"}
          />
        </FormField>
        <FormField label={t("vms.create.fields.vmid")} description={t("vms.create.fields.vmidDescription")} constraintText={t("vms.create.fields.vmidConstraint")} errorText={error("vmid")}>
          <Input value={form.vmid} type="number" inputMode="numeric" onChange={({ detail }) => update({ vmid: detail.value })} />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

export function OsStep({ form, update, t, resources }: StepProps & { resources: NodeResources }) {
  return (
    <Container header={<Header variant="h2" description={t("vms.create.sections.osDescription")}>{t("vms.create.sections.os")}</Header>}>
      <SpaceBetween size="l">
        <FormField label={t("vms.create.fields.osType")} description={t("vms.create.fields.osTypeDescription")} stretch>
          <Tiles
            value={form.osType}
            onChange={({ detail }) => update({ osType: detail.value })}
            columns={4}
            ariaLabel={t("vms.create.fields.osType")}
            items={OS_TYPE_OPTIONS.map((option) => ({
              value: option.value,
              label: optionLabel(option, t),
              description: t(`${option.labelKey}Description`),
            }))}
          />
        </FormField>
        <FormField
          label={<OptionalLabel t={t}>{t("vms.create.fields.iso")}</OptionalLabel>}
          description={t("vms.create.fields.isoDescription")}
        >
          <Select
            selectedOption={byValue(resources.isoOptions, form.iso)}
            onChange={({ detail }) => update({ iso: String(detail.selectedOption.value ?? "") })}
            options={resources.isoOptions}
            placeholder={form.node ? t("vms.create.fields.isoPlaceholder") : t("vms.create.chooseNodeFirst")}
            empty={t("vms.create.fields.isoEmpty")}
            loadingText={t("vms.create.loadingIso")}
            filteringType="auto"
            statusType={resourceStatus(form.node, resources.resourcesLoading)}
            disabled={!form.node}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

export function HardwareStep({ form, update, error, t }: StepProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2" description={t("vms.create.sections.systemDescription")}>{t("vms.create.sections.system")}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t("vms.create.fields.bios")} description={t("vms.create.fields.biosDescription")} stretch>
            <OptionSelect options={BIOS_OPTIONS} value={form.bios} t={t} onChange={(bios) => update({ bios, efiDisk: bios === "ovmf" })} />
          </FormField>
          <FormField label={t("vms.create.fields.machine")} description={t("vms.create.fields.machineDescription")} stretch>
            <OptionSelect options={MACHINE_TYPE_OPTIONS} value={form.machine} t={t} onChange={(machine) => update({ machine })} />
          </FormField>
          <FormField label={t("vms.create.fields.scsihw")} description={t("vms.create.fields.scsihwDescription")} stretch>
            <OptionSelect options={SCSI_CONTROLLER_OPTIONS} value={form.scsihw} t={t} onChange={(scsihw) => update({ scsihw })} />
          </FormField>
          <FormField label={t("vms.create.fields.vga")} description={t("vms.create.fields.vgaDescription")} stretch>
            <OptionSelect options={VGA_TYPE_OPTIONS} value={form.vga} t={t} onChange={(vga) => update({ vga })} />
          </FormField>
          <FormField label={t("vms.create.fields.efiDisk")} description={t("vms.create.fields.efiDiskDescription")} stretch>
            <Toggle checked={form.efiDisk} disabled={form.bios !== "ovmf"} onChange={({ detail }) => update({ efiDisk: detail.checked })}>
              {t("vms.create.fields.efiDiskToggle")}
            </Toggle>
          </FormField>
          <FormField label={t("vms.create.fields.tpm")} description={t("vms.create.fields.tpmDescription")} stretch>
            <Toggle checked={form.tpm} onChange={({ detail }) => update({ tpm: detail.checked })}>
              {t("vms.create.fields.tpmToggle")}
            </Toggle>
          </FormField>
        </ColumnLayout>
      </Container>

      <Container header={<Header variant="h2" description={t("vms.create.sections.processorDescription")}>{t("vms.create.sections.processor")}</Header>}>
        <SpaceBetween size="l">
          <ColumnLayout columns={2}>
            <FormField label={t("vms.create.fields.sockets")} constraintText={t("vms.create.fields.socketsConstraint")} errorText={error("sockets")} stretch>
              <Input value={form.sockets} type="number" inputMode="numeric" onChange={({ detail }) => update({ sockets: detail.value })} />
            </FormField>
            <FormField label={t("vms.create.fields.cores")} constraintText={t("vms.create.fields.coresConstraint")} errorText={error("cores")} stretch>
              <Input value={form.cores} type="number" inputMode="numeric" onChange={({ detail }) => update({ cores: detail.value })} />
            </FormField>
            <FormField label={t("vms.create.fields.cpuType")} description={t("vms.create.fields.cpuTypeDescription")} stretch>
              <OptionSelect options={CPU_TYPE_OPTIONS} value={form.cpuType} t={t} onChange={(cpuType) => update({ cpuType })} />
            </FormField>
            <FormField label={t("vms.create.fields.numa")} description={t("vms.create.fields.numaDescription")} stretch>
              <Toggle checked={form.numa} onChange={({ detail }) => update({ numa: detail.checked })}>
                {t("vms.create.fields.numaToggle")}
              </Toggle>
            </FormField>
          </ColumnLayout>
          <FormField label={<OptionalLabel t={t}>{t("vms.create.fields.cpuFlags")}</OptionalLabel>} description={t("vms.create.fields.cpuFlagsDescription")} stretch>
            <ColumnLayout columns={3}>
              {CPU_FLAGS.map((entry) => (
                <Checkbox
                  key={entry.id}
                  checked={form.cpuFlags[entry.id]}
                  onChange={({ detail }) => update({ cpuFlags: { ...form.cpuFlags, [entry.id]: detail.checked } })}
                >
                  {entry.label}
                </Checkbox>
              ))}
            </ColumnLayout>
          </FormField>
        </SpaceBetween>
      </Container>

      <Container header={<Header variant="h2" description={t("vms.create.sections.memoryDescription")}>{t("vms.create.sections.memory")}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t("vms.create.fields.memory")} constraintText={t("vms.create.fields.memoryConstraint")} errorText={error("memory")} stretch>
            <Input value={form.memory} type="number" inputMode="numeric" onChange={({ detail }) => update({ memory: detail.value })} />
          </FormField>
          <FormField label={t("vms.create.fields.hugepages")} description={t("vms.create.fields.hugepagesDescription")} stretch>
            <OptionSelect options={HUGEPAGES_OPTIONS} value={form.hugepages} t={t} onChange={(hugepages) => update({ hugepages })} />
          </FormField>
          <FormField label={t("vms.create.fields.balloon")} description={t("vms.create.fields.balloonDescription")} stretch>
            <Toggle checked={form.balloon} onChange={({ detail }) => update({ balloon: detail.checked })}>
              {t("vms.create.fields.balloonToggle")}
            </Toggle>
          </FormField>
          <FormField label={t("vms.create.fields.minMemory")} constraintText={t("vms.create.fields.minMemoryConstraint")} errorText={error("minMemory")} stretch>
            <Input value={form.minMemory} type="number" inputMode="numeric" disabled={!form.balloon} onChange={({ detail }) => update({ minMemory: detail.value })} />
          </FormField>
        </ColumnLayout>
      </Container>
    </SpaceBetween>
  );
}

export function StorageStep({ form, update, error, t, resources }: StepProps & { resources: NodeResources }) {
  const status = resourceStatus(form.node, resources.resourcesLoading);
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2" description={t("vms.create.sections.diskDescription")}>{t("vms.create.sections.disk")}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t("vms.create.fields.storage")} description={t("vms.create.fields.storageDescription")} errorText={error("storage")} stretch>
            <Select
              selectedOption={byValue(resources.storageOptions, form.storage)}
              onChange={({ detail }) => update({ storage: String(detail.selectedOption.value ?? "") })}
              options={resources.storageOptions}
              placeholder={form.node ? t("vms.create.fields.storagePlaceholder") : t("vms.create.chooseNodeFirst")}
              empty={t("vms.create.fields.storageEmpty")}
              loadingText={t("vms.create.loadingStorage")}
              statusType={status}
              disabled={!form.node}
            />
          </FormField>
          <FormField label={t("vms.create.fields.diskSize")} constraintText={t("vms.create.fields.diskSizeConstraint")} errorText={error("diskSize")} stretch>
            <Input value={form.diskSize} type="number" inputMode="numeric" onChange={({ detail }) => update({ diskSize: detail.value })} />
          </FormField>
          <FormField label={t("vms.create.fields.diskFormat")} description={t("vms.create.fields.diskFormatDescription")} stretch>
            <OptionSelect options={DISK_FORMAT_OPTIONS} value={form.diskFormat} t={t} onChange={(diskFormat) => update({ diskFormat })} />
          </FormField>
          <FormField label={t("vms.create.fields.diskCache")} description={t("vms.create.fields.diskCacheDescription")} stretch>
            <OptionSelect options={DISK_CACHE_OPTIONS} value={form.diskCache} t={t} onChange={(diskCache) => update({ diskCache })} />
          </FormField>
          <FormField label={t("vms.create.fields.diskOptions")} stretch>
            <SpaceBetween size="xs">
              <Toggle checked={form.ioThread} onChange={({ detail }) => update({ ioThread: detail.checked })} description={t("vms.create.fields.ioThreadDescription")}>
                {t("vms.create.fields.ioThread")}
              </Toggle>
              <Toggle checked={form.discard} onChange={({ detail }) => update({ discard: detail.checked })} description={t("vms.create.fields.discardDescription")}>
                {t("vms.create.fields.discard")}
              </Toggle>
              <Toggle checked={form.ssd} onChange={({ detail }) => update({ ssd: detail.checked })} description={t("vms.create.fields.ssdDescription")}>
                {t("vms.create.fields.ssd")}
              </Toggle>
            </SpaceBetween>
          </FormField>
        </ColumnLayout>
      </Container>

      <Container header={<Header variant="h2" description={t("vms.create.sections.networkDescription")}>{t("vms.create.sections.network")}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t("vms.create.fields.bridge")} description={t("vms.create.fields.bridgeDescription")} errorText={error("bridge")} stretch>
            <Select
              selectedOption={byValue(resources.bridgeOptions, form.bridge)}
              onChange={({ detail }) => update({ bridge: String(detail.selectedOption.value ?? "") })}
              options={resources.bridgeOptions}
              placeholder={form.node ? t("vms.create.fields.bridgePlaceholder") : t("vms.create.chooseNodeFirst")}
              empty={t("vms.create.fields.bridgeEmpty")}
              loadingText={t("vms.create.loadingBridges")}
              statusType={status}
              disabled={!form.node}
            />
          </FormField>
          <FormField label={t("vms.create.fields.netModel")} description={t("vms.create.fields.netModelDescription")} stretch>
            <OptionSelect options={NETWORK_MODEL_OPTIONS} value={form.netModel} t={t} onChange={(netModel) => update({ netModel })} />
          </FormField>
          <FormField label={<OptionalLabel t={t}>{t("vms.create.fields.vlanTag")}</OptionalLabel>} constraintText={t("vms.create.fields.vlanTagConstraint")} stretch>
            <Input value={form.vlanTag} inputMode="numeric" onChange={({ detail }) => update({ vlanTag: detail.value })} placeholder={t("vms.create.fields.vlanTagPlaceholder")} />
          </FormField>
          <FormField label={<OptionalLabel t={t}>{t("vms.create.fields.macAddress")}</OptionalLabel>} constraintText={t("vms.create.fields.macAddressConstraint")} stretch>
            <Input value={form.macAddress} onChange={({ detail }) => update({ macAddress: detail.value })} placeholder="BC:24:11:00:00:00" />
          </FormField>
          <FormField label={<OptionalLabel t={t}>{t("vms.create.fields.mtu")}</OptionalLabel>} constraintText={t("vms.create.fields.mtuConstraint")} stretch>
            <Input value={form.mtu} inputMode="numeric" onChange={({ detail }) => update({ mtu: detail.value })} placeholder={t("vms.create.fields.mtuPlaceholder")} />
          </FormField>
          <FormField label={<OptionalLabel t={t}>{t("vms.create.fields.multiqueue")}</OptionalLabel>} constraintText={t("vms.create.fields.multiqueueConstraint")} stretch>
            <Input value={form.multiqueue} inputMode="numeric" onChange={({ detail }) => update({ multiqueue: detail.value })} placeholder={t("vms.create.fields.multiqueuePlaceholder")} />
          </FormField>
          <FormField label={t("vms.create.fields.firewall")} stretch>
            <Checkbox checked={form.firewall} onChange={({ detail }) => update({ firewall: detail.checked })} description={t("vms.create.fields.firewallDescription")}>
              {t("vms.create.fields.firewallToggle")}
            </Checkbox>
          </FormField>
        </ColumnLayout>
      </Container>
    </SpaceBetween>
  );
}

export function AdditionalStep({ form, update, t }: StepProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2" description={t("vms.create.sections.startupDescription")}>{t("vms.create.sections.startup")}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t("vms.create.fields.startOnBoot")} stretch>
            <Toggle checked={form.startOnBoot} onChange={({ detail }) => update({ startOnBoot: detail.checked })} description={t("vms.create.fields.startOnBootDescription")}>
              {t("vms.create.fields.startOnBootToggle")}
            </Toggle>
          </FormField>
          <FormField label={t("vms.create.fields.protection")} stretch>
            <Toggle checked={form.protection} onChange={({ detail }) => update({ protection: detail.checked })} description={t("vms.create.fields.protectionDescription")}>
              {t("vms.create.fields.protectionToggle")}
            </Toggle>
          </FormField>
          <FormField
            label={t("vms.create.fields.bootOrder")}
            description={t("vms.create.fields.bootOrderDescription")}
            info={<InfoLink helpId="vms.create.additional" ariaLabel={t("vms.create.fields.bootOrderInfo")} />}
            stretch
          >
            <Input value={form.bootOrder} onChange={({ detail }) => update({ bootOrder: detail.value })} />
          </FormField>
        </ColumnLayout>
      </Container>

      <Container header={<Header variant="h2" description={t("vms.create.sections.agentDescription")}>{t("vms.create.sections.agent")}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t("vms.create.fields.agent")} stretch>
            <Toggle checked={form.agent} onChange={({ detail }) => update({ agent: detail.checked })} description={t("vms.create.fields.agentDescription")}>
              {t("vms.create.fields.agentToggle")}
            </Toggle>
          </FormField>
          <FormField label={t("vms.create.fields.agentType")} stretch>
            <OptionSelect options={AGENT_TYPE_OPTIONS} value={form.agentType} t={t} disabled={!form.agent} onChange={(agentType) => update({ agentType })} />
          </FormField>
          <FormField label={t("vms.create.fields.agentFstrim")} stretch>
            <Toggle checked={form.agentFstrim} disabled={!form.agent} onChange={({ detail }) => update({ agentFstrim: detail.checked })} description={t("vms.create.fields.agentFstrimDescription")}>
              {t("vms.create.fields.agentFstrimToggle")}
            </Toggle>
          </FormField>
        </ColumnLayout>
      </Container>

      <Container header={<Header variant="h2" description={t("vms.create.sections.devicesDescription")}>{t("vms.create.sections.devices")}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t("vms.create.fields.hotplug")} description={t("vms.create.fields.hotplugDescription")} stretch>
            <OptionSelect options={HOTPLUG_OPTIONS} value={form.hotplug} t={t} onChange={(hotplug) => update({ hotplug })} />
          </FormField>
          <FormField label={t("vms.create.fields.tablet")} stretch>
            <Toggle checked={form.tablet} onChange={({ detail }) => update({ tablet: detail.checked })} description={t("vms.create.fields.tabletDescription")}>
              {t("vms.create.fields.tabletToggle")}
            </Toggle>
          </FormField>
          <FormField label={t("vms.create.fields.localTime")} stretch>
            <Toggle checked={form.localTime} onChange={({ detail }) => update({ localTime: detail.checked })} description={t("vms.create.fields.localTimeDescription")}>
              {t("vms.create.fields.localTimeToggle")}
            </Toggle>
          </FormField>
        </ColumnLayout>
      </Container>

      <Container header={<Header variant="h2" description={t("vms.create.sections.metadataDescription")}>{t("vms.create.sections.metadata")}</Header>}>
        <SpaceBetween size="l">
          <FormField label={<OptionalLabel t={t}>{t("vms.create.fields.tags")}</OptionalLabel>} description={t("vms.create.fields.tagsDescription")}>
            <Input value={form.tags} onChange={({ detail }) => update({ tags: detail.value })} placeholder={t("vms.create.fields.tagsPlaceholder")} />
          </FormField>
          <FormField label={<OptionalLabel t={t}>{t("vms.create.fields.description")}</OptionalLabel>} description={t("vms.create.fields.descriptionDescription")}>
            <Textarea value={form.description} onChange={({ detail }) => update({ description: detail.value })} placeholder={t("vms.create.fields.descriptionPlaceholder")} rows={3} />
          </FormField>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
