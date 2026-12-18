"use client";

import { useCallback, useEffect, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table from "@cloudscape-design/components/table";
import { EMPTY_VALUE, EmptyState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { setOptionalParameters } from "@/app/lib/resource-api";
import { useTranslation } from "@/app/lib/use-translation";
import FormModal from "./form-modal";
import type { ContainerScope, PveContainerConfig } from "./types";
import { configString, containerPath, encodeFormBody, errorText, fetchProxmox, getNetworkInterfaces } from "./utils";

interface DnsSettings { nameserver: string; searchdomain: string }

function dnsFrom(config: PveContainerConfig | null | undefined): DnsSettings {
  return { nameserver: configString(config?.nameserver), searchdomain: configString(config?.searchdomain) };
}

/**
 * Network tab: the configured interfaces and the DNS settings. DNS settings load the first time the
 * tab opens; mount the tab with a key per node so a migrated container starts from a clean state.
 */
export default function NetworkTab({ scope, config, active, reload }: { scope: ContainerScope; config: PveContainerConfig; active: boolean; reload: () => Promise<void> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const [dns, setDns] = useState<DnsSettings | null>(null);
  const [dnsLoading, setDnsLoading] = useState(false);
  const [dnsInitialized, setDnsInitialized] = useState(false);
  const [dnsError, setDnsError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<DnsSettings>({ nameserver: "", searchdomain: "" });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const interfaces = getNetworkInterfaces(config);
  const copyLabels = { copySuccessText: t("containerDetail.copied"), copyErrorText: t("containerDetail.copyFailed") };

  const loadDns = useCallback(async () => {
    setDnsInitialized(true);
    try {
      setDnsLoading(true);
      const latest = await fetchProxmox<PveContainerConfig>(`${containerPath(scope.node, scope.vmid)}/config`);
      setDns(dnsFrom(latest));
      setDnsError(null);
    } catch (loadError) {
      setDnsError(errorText(loadError, t("containerDetail.network.dnsLoadFailed")));
    } finally {
      setDnsLoading(false);
    }
  }, [scope.node, scope.vmid, t]);

  useEffect(() => {
    // Load the DNS settings once, the first time the tab opens; the refresh button reloads them.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (active && !dnsInitialized) void loadDns();
  }, [active, dnsInitialized, loadDns]);

  const shown = dns ?? dnsFrom(config);

  const openEditor = () => {
    setForm(shown);
    setSaveError(null);
    setEditing(true);
  };

  const save = async () => {
    try {
      setSaving(true);
      setSaveError(null);
      const params = new URLSearchParams();
      setOptionalParameters(params, { nameserver: form.nameserver, searchdomain: form.searchdomain }, true);
      await fetchProxmox(`${containerPath(scope.node, scope.vmid)}/config`, { method: "PUT", ...encodeFormBody(params) });
      addSuccess(formatMessage(t("containerDetail.network.dnsUpdated"), { id: scope.vmid }));
      setEditing(false);
      await Promise.all([loadDns(), reload()]);
    } catch (error) {
      setSaveError(errorText(error, t("containerDetail.network.dnsFailed")));
    } finally {
      setSaving(false);
    }
  };

  const hostSettings = t("containerDetail.network.hostSettings");

  return (
    <SpaceBetween size="l">
      <Table
        variant="container"
        trackBy="id"
        items={interfaces}
        header={
          <Header
            variant="h2"
            counter={`(${interfaces.length})`}
            description={t("containerDetail.network.interfacesDescription")}
            info={<InfoLink helpId="containerDetail.network" />}
          >
            {t("containerDetail.network.interfaces")}
          </Header>
        }
        columnDefinitions={[
          { id: "name", header: t("containerDetail.network.name"), cell: ({ id, name }) => (name === id ? name : `${name} (${id})`), isRowHeader: true },
          { id: "bridge", header: t("containerDetail.network.bridge"), cell: ({ bridge }) => valueOrDash(bridge) },
          {
            id: "hwaddr",
            header: t("containerDetail.network.mac"),
            cell: ({ hwaddr }) => (hwaddr ? <CopyToClipboard variant="inline" textToCopy={hwaddr} copyButtonAriaLabel={t("containerDetail.network.mac")} {...copyLabels} /> : EMPTY_VALUE),
          },
          { id: "ip", header: t("containerDetail.network.ipv4"), cell: ({ ip }) => valueOrDash(ip.toLowerCase() === "dhcp" ? t("containerDetail.details.dhcp") : ip) },
          { id: "gw", header: t("containerDetail.network.gateway"), cell: ({ gw }) => valueOrDash(gw) },
          { id: "ip6", header: t("containerDetail.network.ipv6"), cell: ({ ip6 }) => valueOrDash(ip6) },
          {
            id: "firewall",
            header: t("containerDetail.network.firewall"),
            cell: ({ firewall }) => <StatusIndicator type={firewall ? "success" : "stopped"}>{firewall ? t("containerDetail.firewall.on") : t("containerDetail.firewall.off")}</StatusIndicator>,
          },
          { id: "tag", header: t("containerDetail.network.vlan"), cell: ({ tag }) => valueOrDash(tag) },
          { id: "rate", header: t("containerDetail.network.rate"), cell: ({ rate }) => (rate ? formatMessage(t("containerDetail.network.rateValue"), { rate }) : EMPTY_VALUE) },
        ]}
        empty={<EmptyState title={t("containerDetail.network.noInterfaces")} description={t("containerDetail.network.noInterfacesDescription")} />}
      />
      <Container
        header={
          <Header
            variant="h2"
            description={t("containerDetail.network.dnsDescription")}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("containerDetail.network.refreshDns")} loading={dnsLoading} onClick={() => void loadDns()} />
                <Button disabled={dnsLoading} onClick={openEditor}>{t("containerDetail.network.editDns")}</Button>
              </SpaceBetween>
            }
          >
            {t("containerDetail.network.dns")}
          </Header>
        }
      >
        <SpaceBetween size="m">
          {dnsError ? (
            <Alert type="error" header={t("containerDetail.network.dnsLoadFailed")} action={<Button onClick={() => void loadDns()}>{t("common.retry")}</Button>}>
              {dnsError}
            </Alert>
          ) : null}
          {dnsLoading && !dns ? (
            <StatusIndicator type="loading">{t("containerDetail.network.loadingDns")}</StatusIndicator>
          ) : (
            <KeyValuePairs
              columns={4}
              items={[
                { label: t("containerDetail.network.nameserver"), value: shown.nameserver || hostSettings },
                { label: t("containerDetail.network.searchdomain"), value: shown.searchdomain || hostSettings },
              ]}
            />
          )}
        </SpaceBetween>
      </Container>
      <FormModal
        visible={editing}
        header={t("containerDetail.network.dnsTitle")}
        submitLabel={t("common.save")}
        loading={saving}
        error={saveError}
        errorHeader={t("containerDetail.network.dnsFailed")}
        onDismiss={() => setEditing(false)}
        onSubmit={() => void save()}
      >
        <FormField label={t("containerDetail.network.nameserver")} description={t("containerDetail.network.nameserverDescription")}>
          <Input value={form.nameserver} placeholder={t("containerDetail.network.nameserverPlaceholder")} onChange={({ detail }) => setForm((current) => ({ ...current, nameserver: detail.value }))} />
        </FormField>
        <FormField label={t("containerDetail.network.searchdomain")} description={t("containerDetail.network.searchdomainDescription")}>
          <Input value={form.searchdomain} placeholder={t("containerDetail.network.searchdomainPlaceholder")} onChange={({ detail }) => setForm((current) => ({ ...current, searchdomain: detail.value }))} />
        </FormField>
      </FormModal>
    </SpaceBetween>
  );
}
