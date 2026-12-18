"use client";

import type { ReactNode } from "react";
import Button from "@cloudscape-design/components/button";
import Checkbox from "@cloudscape-design/components/checkbox";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import RadioGroup from "@cloudscape-design/components/radio-group";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Textarea from "@cloudscape-design/components/textarea";
import { EMPTY_VALUE, formatMessage } from "@/app/components/collection-states";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { sshKeyLines, STEP_IDS, type ContainerForm, type FieldName, type StepId } from "./container-form";

export type LoadStatus = "loading" | "finished" | "error";

export interface StepProps {
  form: ContainerForm;
  setField: <K extends FieldName>(field: K, value: ContainerForm[K]) => void;
  /** Translated error text for a field, or undefined when the field is valid or not validated yet. */
  error: (field: FieldName) => string | undefined;
}

export interface NodeResources {
  status: LoadStatus;
  templates: SelectProps.Options;
  storages: ReadonlyArray<SelectProps.Option>;
  bridges: ReadonlyArray<SelectProps.Option>;
  retry: () => void;
}

const W = "containers.wizard";

function OptionalLabel({ label }: { label: string }) {
  const { t } = useTranslation();
  return <span>{label} <i>- {t(`${W}.fields.optional`)}</i></span>;
}

export function GeneralStep({ form, setField, error, nodes, nodesStatus, pools, poolsStatus, onNodeChange }: StepProps & {
  nodes: ReadonlyArray<SelectProps.Option>;
  nodesStatus: LoadStatus;
  pools: ReadonlyArray<SelectProps.Option>;
  poolsStatus: LoadStatus;
  onNodeChange: (node: SelectProps.Option | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">{t(`${W}.containers.details`)}</Header>}>
        <SpaceBetween size="l">
          <FormField
            label={t(`${W}.fields.hostname`)}
            description={t(`${W}.fields.hostnameDescription`)}
            constraintText={t(`${W}.fields.hostnameConstraint`)}
            errorText={error("hostname")}
          >
            <Input value={form.hostname} placeholder={t(`${W}.fields.hostnamePlaceholder`)} onChange={({ detail }) => setField("hostname", detail.value)} />
          </FormField>
          <FormField
            label={t(`${W}.fields.ctid`)}
            description={t(`${W}.fields.ctidDescription`)}
            constraintText={t(`${W}.fields.ctidConstraint`)}
            errorText={error("ctid")}
          >
            <Input value={form.ctid} type="number" inputMode="numeric" onChange={({ detail }) => setField("ctid", detail.value)} />
          </FormField>
          <FormField
            label={t(`${W}.fields.unprivileged`)}
            description={t(`${W}.fields.unprivilegedDescription`)}
            info={<InfoLink helpId="containers.create.unprivileged" />}
          >
            <Checkbox checked={form.unprivileged} onChange={({ detail }) => setField("unprivileged", detail.checked)}>
              {t(`${W}.fields.unprivilegedLabel`)}
            </Checkbox>
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">{t(`${W}.containers.location`)}</Header>}>
        <SpaceBetween size="l">
          <FormField label={t(`${W}.fields.node`)} description={t(`${W}.fields.nodeDescription`)} errorText={error("node")}>
            <Select
              selectedOption={form.node}
              onChange={({ detail }) => onNodeChange(detail.selectedOption)}
              options={nodes}
              placeholder={t(`${W}.fields.nodePlaceholder`)}
              statusType={nodesStatus}
              loadingText={t(`${W}.fields.nodesLoading`)}
              errorText={t(`${W}.errors.loadFailed`)}
              empty={t(`${W}.fields.noNodes`)}
              filteringType="auto"
            />
          </FormField>
          <FormField label={<OptionalLabel label={t(`${W}.fields.pool`)} />} description={t(`${W}.fields.poolDescription`)}>
            <Select
              selectedOption={form.pool ?? pools[0] ?? null}
              onChange={({ detail }) => setField("pool", detail.selectedOption.value ? detail.selectedOption : null)}
              options={pools}
              statusType={poolsStatus}
              loadingText={t(`${W}.fields.poolsLoading`)}
              errorText={t(`${W}.errors.poolsFailed`)}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">{t(`${W}.containers.authentication`)}</Header>}>
        <SpaceBetween size="l">
          <ColumnLayout columns={2}>
            <FormField
              label={t(`${W}.fields.password`)}
              description={t(`${W}.fields.passwordDescription`)}
              constraintText={t(`${W}.fields.passwordConstraint`)}
              errorText={error("password")}
              stretch
            >
              <Input value={form.password} type="password" placeholder={t(`${W}.fields.passwordPlaceholder`)} onChange={({ detail }) => setField("password", detail.value)} />
            </FormField>
            <FormField label={t(`${W}.fields.confirmPassword`)} errorText={error("confirmPassword")} stretch>
              <Input value={form.confirmPassword} type="password" placeholder={t(`${W}.fields.confirmPasswordPlaceholder`)} onChange={({ detail }) => setField("confirmPassword", detail.value)} />
            </FormField>
          </ColumnLayout>
          <FormField
            label={<OptionalLabel label={t(`${W}.fields.sshKeys`)} />}
            description={t(`${W}.fields.sshKeysDescription`)}
            constraintText={t(`${W}.fields.sshKeysConstraint`)}
            errorText={error("sshKeys")}
            stretch
          >
            <Textarea value={form.sshKeys} rows={3} placeholder={t(`${W}.fields.sshKeysPlaceholder`)} onChange={({ detail }) => setField("sshKeys", detail.value)} />
          </FormField>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}

export function TemplateStep({ form, setField, error, resources }: StepProps & { resources: NodeResources }) {
  const { t } = useTranslation();
  return (
    <Container header={<Header variant="h2">{t(`${W}.containers.template`)}</Header>}>
      <FormField
        label={t(`${W}.fields.template`)}
        description={formatMessage(t(`${W}.fields.templateDescription`), { node: form.node?.label ?? EMPTY_VALUE })}
        errorText={error("template")}
      >
        <Select
          selectedOption={form.template}
          onChange={({ detail }) => setField("template", detail.selectedOption)}
          options={resources.templates}
          placeholder={t(`${W}.fields.templatePlaceholder`)}
          empty={t(`${W}.fields.templateEmpty`)}
          statusType={resources.status}
          loadingText={t(`${W}.fields.templatesLoading`)}
          errorText={t(`${W}.errors.nodeResourcesFailed`)}
          recoveryText={t(`${W}.fields.retry`)}
          onLoadItems={() => { if (resources.status === "error") resources.retry(); }}
          filteringType="auto"
        />
      </FormField>
    </Container>
  );
}

export function ResourcesStep({ form, setField, error, resources }: StepProps & { resources: NodeResources }) {
  const { t } = useTranslation();
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">{t(`${W}.containers.rootDisk`)}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t(`${W}.fields.storage`)} description={t(`${W}.fields.storageDescription`)} errorText={error("storage")} stretch>
            <Select
              selectedOption={form.storage}
              onChange={({ detail }) => setField("storage", detail.selectedOption)}
              options={resources.storages}
              placeholder={t(`${W}.fields.storagePlaceholder`)}
              empty={t(`${W}.fields.storageEmpty`)}
              statusType={resources.status}
              loadingText={t(`${W}.fields.storageLoading`)}
              errorText={t(`${W}.errors.nodeResourcesFailed`)}
              recoveryText={t(`${W}.fields.retry`)}
              onLoadItems={() => { if (resources.status === "error") resources.retry(); }}
            />
          </FormField>
          <FormField label={t(`${W}.fields.diskSize`)} constraintText={t(`${W}.fields.diskSizeConstraint`)} errorText={error("diskSize")} stretch>
            <Input value={form.diskSize} type="number" inputMode="decimal" onChange={({ detail }) => setField("diskSize", detail.value)} />
          </FormField>
        </ColumnLayout>
      </Container>
      <Container header={<Header variant="h2">{t(`${W}.containers.cpu`)}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t(`${W}.fields.cores`)} description={t(`${W}.fields.coresDescription`)} constraintText={t(`${W}.fields.coresConstraint`)} errorText={error("cores")} stretch>
            <Input value={form.cores} type="number" inputMode="numeric" onChange={({ detail }) => setField("cores", detail.value)} />
          </FormField>
        </ColumnLayout>
      </Container>
      <Container header={<Header variant="h2">{t(`${W}.containers.memory`)}</Header>}>
        <ColumnLayout columns={2}>
          <FormField label={t(`${W}.fields.memory`)} description={t(`${W}.fields.memoryDescription`)} constraintText={t(`${W}.fields.memoryConstraint`)} errorText={error("memory")} stretch>
            <Input value={form.memory} type="number" inputMode="numeric" onChange={({ detail }) => setField("memory", detail.value)} />
          </FormField>
          <FormField label={t(`${W}.fields.swap`)} description={t(`${W}.fields.swapDescription`)} constraintText={t(`${W}.fields.swapConstraint`)} errorText={error("swap")} stretch>
            <Input value={form.swap} type="number" inputMode="numeric" onChange={({ detail }) => setField("swap", detail.value)} />
          </FormField>
        </ColumnLayout>
      </Container>
    </SpaceBetween>
  );
}

export function NetworkStep({ form, setField, error, resources }: StepProps & { resources: NodeResources }) {
  const { t } = useTranslation();
  return (
    <Container header={<Header variant="h2" description={t(`${W}.containers.networkInterfaceDescription`)}>{t(`${W}.containers.networkInterface`)}</Header>}>
      <SpaceBetween size="l">
        <FormField label={t(`${W}.fields.bridge`)} description={t(`${W}.fields.bridgeDescription`)} errorText={error("bridge")}>
          <Select
            selectedOption={form.bridge}
            onChange={({ detail }) => setField("bridge", detail.selectedOption)}
            options={resources.bridges}
            placeholder={t(`${W}.fields.bridgePlaceholder`)}
            empty={t(`${W}.fields.bridgeEmpty`)}
            statusType={resources.status}
            loadingText={t(`${W}.fields.bridgesLoading`)}
            errorText={t(`${W}.errors.nodeResourcesFailed`)}
            recoveryText={t(`${W}.fields.retry`)}
            onLoadItems={() => { if (resources.status === "error") resources.retry(); }}
          />
        </FormField>
        <FormField label={t(`${W}.fields.ipv4`)}>
          <RadioGroup
            value={form.ipMode}
            onChange={({ detail }) => setField("ipMode", detail.value === "static" ? "static" : "dhcp")}
            items={[
              { value: "dhcp", label: t(`${W}.fields.dhcp`), description: t(`${W}.fields.dhcpDescription`) },
              { value: "static", label: t(`${W}.fields.static`), description: t(`${W}.fields.staticDescription`) },
            ]}
          />
        </FormField>
        {form.ipMode === "static" ? (
          <ColumnLayout columns={2}>
            <FormField label={t(`${W}.fields.ipAddress`)} constraintText={t(`${W}.fields.ipAddressConstraint`)} errorText={error("ipAddress")} stretch>
              <Input value={form.ipAddress} placeholder={t(`${W}.fields.ipAddressPlaceholder`)} onChange={({ detail }) => setField("ipAddress", detail.value)} />
            </FormField>
            <FormField label={<OptionalLabel label={t(`${W}.fields.gateway`)} />} constraintText={t(`${W}.fields.gatewayConstraint`)} errorText={error("gateway")} stretch>
              <Input value={form.gateway} placeholder={t(`${W}.fields.gatewayPlaceholder`)} onChange={({ detail }) => setField("gateway", detail.value)} />
            </FormField>
          </ColumnLayout>
        ) : null}
      </SpaceBetween>
    </Container>
  );
}

export function AdditionalStep({ form, setField }: StepProps) {
  const { t } = useTranslation();
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">{t(`${W}.containers.dns`)}</Header>}>
        <FormField label={<OptionalLabel label={t(`${W}.fields.dnsServer`)} />} description={t(`${W}.fields.dnsServerDescription`)}>
          <Input value={form.dnsServer} placeholder={t(`${W}.fields.dnsServerPlaceholder`)} onChange={({ detail }) => setField("dnsServer", detail.value)} />
        </FormField>
      </Container>
      <Container header={<Header variant="h2">{t(`${W}.containers.startup`)}</Header>}>
        <SpaceBetween size="l">
          <FormField label={t(`${W}.fields.startOnBoot`)}>
            <Checkbox checked={form.startOnBoot} onChange={({ detail }) => setField("startOnBoot", detail.checked)}>
              {t(`${W}.fields.startOnBootLabel`)}
            </Checkbox>
          </FormField>
          <FormField label={t(`${W}.fields.nesting`)} description={t(`${W}.fields.nestingDescription`)}>
            <Checkbox checked={form.nesting} onChange={({ detail }) => setField("nesting", detail.checked)}>
              {t(`${W}.fields.nestingLabel`)}
            </Checkbox>
          </FormField>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}

function ReviewSection({ title, onEdit, items }: { title: string; onEdit: () => void; items: { label: string; value: ReactNode }[] }) {
  const { t } = useTranslation();
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={<Button onClick={onEdit} ariaLabel={formatMessage(t(`${W}.review.editSection`), { section: title })}>{t(`${W}.review.edit`)}</Button>}
        >
          {title}
        </Header>
      }
    >
      <KeyValuePairs columns={2} items={items} />
    </Container>
  );
}

export function ReviewStep({ form, onEdit }: { form: ContainerForm; onEdit: (step: StepId) => void }) {
  const { t } = useTranslation();
  const yesNo = (value: boolean) => t(value ? `${W}.review.yes` : `${W}.review.no`);
  const text = (value: string) => value.trim() || EMPTY_VALUE;
  const keys = sshKeyLines(form.sshKeys).length;
  const sections: { step: Exclude<StepId, "review">; items: { label: string; value: ReactNode }[] }[] = [
    {
      step: "general",
      items: [
        { label: t(`${W}.fields.hostname`), value: text(form.hostname) },
        { label: t(`${W}.fields.ctid`), value: text(form.ctid) },
        { label: t(`${W}.fields.unprivileged`), value: yesNo(form.unprivileged) },
        { label: t(`${W}.fields.node`), value: form.node?.label ?? EMPTY_VALUE },
        { label: t(`${W}.fields.pool`), value: form.pool?.label ?? EMPTY_VALUE },
        { label: t(`${W}.fields.password`), value: t(form.password ? `${W}.review.set` : `${W}.review.notSet`) },
        { label: t(`${W}.fields.sshKeys`), value: keys === 0 ? EMPTY_VALUE : keys === 1 ? t(`${W}.review.keyOne`) : formatMessage(t(`${W}.review.keyCount`), { count: keys }) },
      ],
    },
    {
      step: "template",
      items: [{ label: t(`${W}.fields.template`), value: form.template?.value ?? EMPTY_VALUE }],
    },
    {
      step: "resources",
      items: [
        { label: t(`${W}.fields.storage`), value: form.storage?.label ?? EMPTY_VALUE },
        { label: t(`${W}.fields.diskSize`), value: text(form.diskSize) },
        { label: t(`${W}.fields.cores`), value: text(form.cores) },
        { label: t(`${W}.fields.memory`), value: text(form.memory) },
        { label: t(`${W}.fields.swap`), value: text(form.swap) },
      ],
    },
    {
      step: "network",
      items: [
        { label: t(`${W}.fields.bridge`), value: form.bridge?.label ?? EMPTY_VALUE },
        { label: t(`${W}.fields.ipv4`), value: t(form.ipMode === "static" ? `${W}.fields.static` : `${W}.fields.dhcp`) },
        ...(form.ipMode === "static" ? [
          { label: t(`${W}.fields.ipAddress`), value: text(form.ipAddress) },
          { label: t(`${W}.fields.gateway`), value: text(form.gateway) },
        ] : []),
      ],
    },
    {
      step: "additional",
      items: [
        { label: t(`${W}.fields.dnsServer`), value: text(form.dnsServer) },
        { label: t(`${W}.fields.startOnBoot`), value: yesNo(form.startOnBoot) },
        { label: t(`${W}.fields.nesting`), value: yesNo(form.nesting) },
      ],
    },
  ];
  return (
    <SpaceBetween size="l">
      {sections.map((section) => (
        <ReviewSection
          key={section.step}
          title={t(`${W}.sections.${section.step}`)}
          onEdit={() => onEdit(section.step)}
          items={section.items}
        />
      ))}
    </SpaceBetween>
  );
}

export function stepIndex(step: StepId) {
  return STEP_IDS.indexOf(step);
}
