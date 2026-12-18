"use client";

import { useMemo, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Autosuggest from "@cloudscape-design/components/autosuggest";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EmptyState, formatMessage, NoMatchState, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { useTranslation } from "@/app/lib/use-translation";
import { formatTimestamp } from "../../_components/format";
import CertificatesSection from "./certificates-section";
import { EditModal, errorMessage, mutate, nodePath, Preformatted, SectionError, useNodeResource } from "./shared";
import type { PveNodeDnsConfig, PveNodeHostsData, PveNodeService, PveNodeTimeConfig } from "./types";

type ServiceAction = "start" | "stop" | "restart";


function ServicesSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const services = useNodeResource<PveNodeService[]>(nodePath(node, "services"), t("nodeDetail.failedToLoadServices"), refreshToken);
  const [running, setRunning] = useState<{ service: string; action: ServiceAction } | null>(null);
  const items = useMemo(() => (Array.isArray(services.data) ? services.data : []), [services.data]);

  const columns: TableProps.ColumnDefinition<PveNodeService>[] = [
    { id: "service", header: t("nodeDetail.serviceName"), cell: ({ service }) => service, isRowHeader: true, sortingField: "service" },
    { id: "state", header: t("common.status"), cell: ({ state }) => <ResourceStatus kind="service" status={state} />, sortingField: "state" },
    { id: "active-state", header: t("nodeDetail.activeState"), cell: (item) => valueOrDash(item["active-state"]) },
    { id: "unit-state", header: t("nodeDetail.serviceList.startup"), cell: (item) => valueOrDash(item["unit-state"]) },
    { id: "desc", header: t("nodeDetail.serviceDescription"), cell: ({ desc, name }) => valueOrDash(desc ?? name) },
  ];
  const { items: visibleItems, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(items, {
    filtering: {
      empty: <EmptyState title={t("nodeDetail.noServices")} />,
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
    selection: { trackBy: "service", keepSelection: true },
  });
  const selected = collectionProps.selectedItems?.[0];
  const current = selected ? items.find((item) => item.service === selected.service) : undefined;
  const isRunning = current?.state === "running";

  const run = async (action: ServiceAction) => {
    if (!current) return;
    const service = current.service;
    const actionLabel = t(action === "start" ? "nodeDetail.startService" : action === "stop" ? "nodeDetail.stopService" : "nodeDetail.restartService");
    try {
      setRunning({ service, action });
      await mutate(nodePath(node, `services/${encodeURIComponent(service)}/${action}`), "POST");
      addSuccess(formatMessage(t("nodeDetail.serviceList.actionSuccess"), { service, action: actionLabel }));
      await services.reload();
    } catch (runError) {
      addError(errorMessage(runError, formatMessage(t("nodeDetail.serviceList.actionFailed"), { service, action: actionLabel })));
    } finally {
      setRunning(null);
    }
  };

  const busy = running !== null;
  return (
    <SpaceBetween size="s">
      <SectionError header={t("nodeDetail.failedToLoadServices")} error={services.error} onRetry={() => void services.reload()} />
      <Table
        {...collectionProps}
        variant="container"
        items={visibleItems}
        columnDefinitions={columns}
        selectionType="single"
        trackBy="service"
        loading={services.loading && !services.loaded}
        loadingText={t("nodeDetail.serviceList.loading")}
        resizableColumns
        enableKeyboardNavigation
        ariaLabels={{ selectionGroupLabel: t("nodeDetail.serviceList.title"), itemSelectionLabel: (_selection, item) => item.service, allItemsSelectionLabel: () => t("nodeDetail.serviceList.title") }}
        header={
          <Header
            variant="h2"
            counter={current ? `(1/${items.length})` : `(${items.length})`}
            description={t("nodeDetail.serviceList.description")}
            info={<InfoLink helpId="nodeDetail.system" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("nodeDetail.serviceList.refresh")} loading={services.loading && services.loaded} onClick={() => void services.reload()} />
                <Button disabled={!current || isRunning || busy} loading={running?.action === "start"} onClick={() => void run("start")}>{t("nodeDetail.startService")}</Button>
                <Button disabled={!current || !isRunning || busy} loading={running?.action === "stop"} onClick={() => void run("stop")}>{t("nodeDetail.stopService")}</Button>
                <Button disabled={!current || busy} loading={running?.action === "restart"} onClick={() => void run("restart")}>{t("nodeDetail.restartService")}</Button>
              </SpaceBetween>
            }
          >
            {t("nodeDetail.serviceList.title")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("nodeDetail.serviceList.findPlaceholder")}
            filteringAriaLabel={t("nodeDetail.serviceList.findPlaceholder")}
            countText={formatMessage(t("nodes.list.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
      />
    </SpaceBetween>
  );
}

function DnsSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const dns = useNodeResource<PveNodeDnsConfig>(nodePath(node, "dns"), t("nodeDetail.failedToLoadDns"), refreshToken);
  const [form, setForm] = useState<PveNodeDnsConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const config = dns.data && !Array.isArray(dns.data) ? dns.data : undefined;

  const open = () => {
    setForm({ search: config?.search ?? "", dns1: config?.dns1 ?? "", dns2: config?.dns2 ?? "", dns3: config?.dns3 ?? "" });
    setSaveError(null);
    setSearchError(null);
  };

  const save = async () => {
    if (!form) return;
    const search = form.search?.trim() ?? "";
    if (!search) {
      setSearchError(t("nodeDetail.searchDomainRequired"));
      return;
    }
    try {
      setSaving(true);
      setSaveError(null);
      const params: Record<string, string> = { search };
      for (const key of ["dns1", "dns2", "dns3"] as const) {
        const value = form[key]?.trim() ?? "";
        if (value) params[key] = value;
      }
      await mutate(nodePath(node, "dns"), "PUT", params);
      addSuccess(t("nodeDetail.dnsUpdated"));
      setForm(null);
      await dns.reload();
    } catch (saveFailure) {
      setSaveError(errorMessage(saveFailure, t("nodeDetail.failedToUpdateDns")));
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof PveNodeDnsConfig, label: string, placeholder: string, description?: string, errorText?: string | null) => (
    <FormField label={label} description={description} errorText={errorText}>
      <Input
        value={form?.[key] ?? ""}
        placeholder={placeholder}
        onChange={({ detail }) => {
          setForm((current) => ({ ...current, [key]: detail.value }));
          if (key === "search") setSearchError(null);
        }}
      />
    </FormField>
  );

  return (
    <Container
      fitHeight
      header={
        <Header
          variant="h2"
          description={t("nodeDetail.dnsSettings.description")}
          actions={<Button ariaLabel={t("nodeDetail.editDns")} disabled={dns.loading && !dns.loaded} onClick={open}>{t("common.edit")}</Button>}
        >
          {t("nodeDetail.dnsSettings.title")}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <SectionError header={t("nodeDetail.failedToLoadDns")} error={dns.error} onRetry={() => void dns.reload()} />
        {dns.loading && !dns.loaded ? (
          <StatusIndicator type="loading">{t("common.loading")}</StatusIndicator>
        ) : (
          <KeyValuePairs
            columns={2}
            items={[
              { label: t("nodeDetail.searchDomain"), value: valueOrDash(config?.search) },
              { label: t("nodeDetail.dnsServer1"), value: valueOrDash(config?.dns1) },
              { label: t("nodeDetail.dnsServer2"), value: valueOrDash(config?.dns2) },
              { label: t("nodeDetail.dnsServer3"), value: valueOrDash(config?.dns3) },
            ]}
          />
        )}
      </SpaceBetween>
      {form && (
        <EditModal header={t("nodeDetail.dnsSettings.editTitle")} saving={saving} error={saveError} onDismiss={() => setForm(null)} onSave={() => void save()}>
          {field("search", t("nodeDetail.searchDomain"), t("nodeDetail.searchDomainPlaceholder"), t("nodeDetail.dnsSettings.searchDescription"), searchError)}
          {field("dns1", t("nodeDetail.dnsServer1"), t("nodeDetail.dnsPlaceholder"))}
          {field("dns2", t("nodeDetail.dnsServer2"), t("nodeDetail.dnsPlaceholder"))}
          {field("dns3", t("nodeDetail.dnsServer3"), t("nodeDetail.dnsPlaceholder"))}
        </EditModal>
      )}
    </Container>
  );
}

function timezoneOptions() {
  try {
    return Intl.supportedValuesOf("timeZone").map((value) => ({ value }));
  } catch {
    return [];
  }
}

function TimeSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const time = useNodeResource<PveNodeTimeConfig>(nodePath(node, "time"), t("nodeDetail.failedToLoadTime"), refreshToken);
  const [timezone, setTimezone] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const options = useMemo(() => timezoneOptions(), []);
  const config = time.data && !Array.isArray(time.data) ? time.data : undefined;

  const save = async () => {
    const value = timezone?.trim() ?? "";
    if (!value) {
      setFieldError(t("nodeDetail.timezoneRequired"));
      return;
    }
    try {
      setSaving(true);
      setSaveError(null);
      await mutate(nodePath(node, "time"), "PUT", { timezone: value });
      addSuccess(t("nodeDetail.timeUpdated"));
      setTimezone(null);
      await time.reload();
    } catch (saveFailure) {
      setSaveError(errorMessage(saveFailure, t("nodeDetail.failedToUpdateTime")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container
      fitHeight
      header={
        <Header
          variant="h2"
          description={t("nodeDetail.timeSettings.description")}
          actions={
            <Button
              ariaLabel={t("nodeDetail.timeSettings.editTitle")}
              disabled={time.loading && !time.loaded}
              onClick={() => { setTimezone(config?.timezone ?? ""); setSaveError(null); setFieldError(null); }}
            >
              {t("common.edit")}
            </Button>
          }
        >
          {t("nodeDetail.timeSettings.title")}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <SectionError header={t("nodeDetail.failedToLoadTime")} error={time.error} onRetry={() => void time.reload()} />
        {time.loading && !time.loaded ? (
          <StatusIndicator type="loading">{t("common.loading")}</StatusIndicator>
        ) : (
          <KeyValuePairs
            columns={2}
            items={[
              { label: t("nodeDetail.timezone"), value: valueOrDash(config?.timezone) },
              { label: t("nodeDetail.timeSettings.serverTime"), value: formatTimestamp(config?.time) },
            ]}
          />
        )}
      </SpaceBetween>
      {timezone !== null && (
        <EditModal header={t("nodeDetail.timeSettings.editTitle")} saving={saving} error={saveError} onDismiss={() => setTimezone(null)} onSave={() => void save()}>
          <FormField label={t("nodeDetail.timezone")} description={t("nodeDetail.timeSettings.timezoneDescription")} errorText={fieldError}>
            <Autosuggest
              value={timezone}
              options={options}
              placeholder={t("nodeDetail.timezonePlaceholder")}
              enteredTextLabel={(value) => formatMessage(t("nodeDetail.timeSettings.useValue"), { value })}
              empty={t("nodeDetail.timeSettings.noTimezones")}
              ariaLabel={t("nodeDetail.timezone")}
              onChange={({ detail }) => { setTimezone(detail.value); setFieldError(null); }}
            />
          </FormField>
        </EditModal>
      )}
    </Container>
  );
}

function HostsSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const hosts = useNodeResource<PveNodeHostsData>(nodePath(node, "hosts"), t("nodeDetail.failedToLoadHosts"), refreshToken);
  const [content, setContent] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const data = hosts.data && !Array.isArray(hosts.data) ? hosts.data : undefined;

  const save = async () => {
    if (content === null || !data) return;
    try {
      setSaving(true);
      setSaveError(null);
      await mutate(nodePath(node, "hosts"), "POST", { data: content, digest: data.digest });
      addSuccess(t("nodeDetail.hostsUpdated"));
      setContent(null);
      await hosts.reload();
    } catch (saveFailure) {
      setSaveError(errorMessage(saveFailure, t("nodeDetail.failedToUpdateHosts")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={t("nodeDetail.hostsSection.description")}
          actions={<Button ariaLabel={t("nodeDetail.hostsSection.editTitle")} disabled={!data} onClick={() => { setContent(data?.data ?? ""); setSaveError(null); }}>{t("common.edit")}</Button>}
        >
          {t("nodeDetail.hostsSection.title")}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <SectionError header={t("nodeDetail.failedToLoadHosts")} error={hosts.error} onRetry={() => void hosts.reload()} />
        {hosts.loading && !hosts.loaded ? (
          <StatusIndicator type="loading">{t("common.loading")}</StatusIndicator>
        ) : data?.data ? (
          <Preformatted>{data.data}</Preformatted>
        ) : !hosts.error ? (
          <EmptyState title={t("nodeDetail.hostsSection.empty")} />
        ) : null}
      </SpaceBetween>
      {content !== null && (
        <EditModal header={t("nodeDetail.hostsSection.editTitle")} saving={saving} error={saveError} onDismiss={() => setContent(null)} onSave={() => void save()}>
          <FormField label={t("nodeDetail.hostsContent")} description={t("nodeDetail.hostsSection.contentDescription")} stretch>
            <Textarea
              value={content}
              rows={14}
              spellcheck={false}
              onChange={({ detail }) => setContent(detail.value)}
            />
          </FormField>
        </EditModal>
      )}
    </Container>
  );
}

/** System tab: services, DNS, time, hosts file, and certificates. */
export default function SystemTab({ node, refreshToken }: { node: string; refreshToken: number }) {
  return (
    <SpaceBetween size="l">
      <ServicesSection node={node} refreshToken={refreshToken} />
      <ColumnLayout columns={2}>
        <DnsSection node={node} refreshToken={refreshToken} />
        <TimeSection node={node} refreshToken={refreshToken} />
      </ColumnLayout>
      <HostsSection node={node} refreshToken={refreshToken} />
      <CertificatesSection node={node} refreshToken={refreshToken} />
    </SpaceBetween>
  );
}
