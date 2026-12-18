"use client";

import { useResourceTaskRefresh } from "@/app/lib/resource-request";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import ButtonDropdown from "@cloudscape-design/components/button-dropdown";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import Header from "@cloudscape-design/components/header";
import Pagination from "@cloudscape-design/components/pagination";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { spaceScaledXs } from "@cloudscape-design/design-tokens";
import DeleteModal from "@/app/components/delete-modal";
import { EmptyState, NoMatchState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { requestResource } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { TablePreferencesModal, collectionCounter, matchCountText, usePersistedPreferences, useSearchParamFilter, type TablePreferences } from "../storage/_components/collection-utils";
import { interfacePorts, interfaceTypeLabel, ipv4Cidr, ipv6Cidr, loadClusterNetwork, vlanTag, type NodeNetworkChanges, type PveNetwork } from "./_components/network-data";
import NetworkFormModal, { CREATE_TYPES, EMPTY_FORM, buildFormState, type NetworkFormState } from "./_components/network-form-modal";
import NodeConfigModal from "./_components/node-config-modal";

const DEFAULT_PREFERENCES: TablePreferences = {
  pageSize: 20,
  wrapLines: false,
  stripedRows: false,
  contentDensity: "comfortable",
  contentDisplay: [
    { id: "iface", visible: true },
    { id: "node", visible: true },
    { id: "type", visible: true },
    { id: "active", visible: true },
    { id: "autostart", visible: true },
    { id: "ports", visible: true },
    { id: "cidr", visible: true },
    { id: "gateway", visible: true },
    { id: "vlan", visible: false },
    { id: "cidr6", visible: false },
    { id: "comments", visible: true },
  ],
};

const ALL_NODES = "__all__";

export default function NetworkPage() {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  usePageHelp("network.list");

  const [nodeOptions, setNodeOptions] = useState<SelectProps.Option[]>([]);
  const [interfaces, setInterfaces] = useState<PveNetwork[]>([]);
  const [pending, setPending] = useState<NodeNetworkChanges[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preferences, setPreferences] = usePersistedPreferences("network", DEFAULT_PREFERENCES);
  const [nodeFilter, setNodeFilter] = useState<string>(ALL_NODES);
  const [formTarget, setFormTarget] = useState<{ mode: "create" | "edit"; initial: NetworkFormState; key: number } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PveNetwork | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [nodeAction, setNodeAction] = useState<"apply" | "revert" | null>(null);

  const loadInterfaces = useCallback(async () => {
    try {
      setLoading(true);
      const result = await loadClusterNetwork(t);
      setNodeOptions(result.nodes.map((node) => ({ label: node.node, value: node.node })));
      setInterfaces(result.interfaces);
      setPending(result.pending);
      setError(result.errors.length ? result.errors.join("; ") : null);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : t("network.failedToLoad"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useResourceTaskRefresh(loadInterfaces);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadInterfaces();
  }, [loadInterfaces]);

  const pendingNodes = useMemo(() => new Set(pending.map((entry) => entry.node)), [pending]);

  const columnDefinitions = useMemo<TableProps.ColumnDefinition<PveNetwork>[]>(() => [
    { id: "iface", header: t("common.name"), cell: (item) => item.iface, sortingField: "iface", isRowHeader: true, width: 110, minWidth: 90 },
    { id: "node", header: t("network.node"), cell: (item) => item.node, sortingField: "node", width: 100, minWidth: 80 },
    {
      id: "type",
      header: t("network.type"),
      cell: (item) => interfaceTypeLabel(item.type, t),
      sortingComparator: (a, b) => interfaceTypeLabel(a.type, t).localeCompare(interfaceTypeLabel(b.type, t)),
      width: 150, minWidth: 120,
    },
    {
      id: "active",
      header: t("network.active"),
      cell: (item) => <ResourceStatus kind="storage" status={item.active === 1 ? "active" : "inactive"} label={item.active === 1 ? t("common.yes") : t("common.no")} />,
      sortingComparator: (a, b) => (a.active ?? 0) - (b.active ?? 0),
      width: 100, minWidth: 90,
    },
    {
      id: "autostart",
      header: t("network.autostart"),
      cell: (item) => (item.autostart === 1 ? t("common.yes") : t("common.no")),
      sortingComparator: (a, b) => (a.autostart ?? 0) - (b.autostart ?? 0),
      width: 130, minWidth: 110,
    },
    { id: "ports", header: t("network.columns.ports"), cell: (item) => valueOrDash(interfacePorts(item)), width: 120, minWidth: 100 },
    { id: "cidr", header: t("network.columns.cidr"), cell: (item) => valueOrDash(ipv4Cidr(item)), sortingComparator: (a, b) => ipv4Cidr(a).localeCompare(ipv4Cidr(b)), width: 135, minWidth: 120 },
    { id: "gateway", header: t("network.gateway"), cell: (item) => valueOrDash(item.gateway), width: 100, minWidth: 90 },
    { id: "vlan", header: t("network.vlanTag"), cell: (item) => valueOrDash(vlanTag(item)), width: 100, minWidth: 80 },
    { id: "cidr6", header: t("network.columns.cidr6"), cell: (item) => valueOrDash(ipv6Cidr(item)), width: 180, minWidth: 140 },
    { id: "comments", header: t("network.columns.comment"), cell: (item) => valueOrDash(item.comments?.trim()), width: 160, minWidth: 120 },
  ], [t]);

  const visibleInterfaces = useMemo(
    () => (nodeFilter === ALL_NODES ? interfaces : interfaces.filter((item) => item.node === nodeFilter)),
    [interfaces, nodeFilter],
  );

  const { actions, items, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(visibleInterfaces, {
    filtering: {
      filteringFunction: (item, filteringText) => {
        const query = filteringText.trim().toLowerCase();
        if (!query) return true;
        return [
          item.iface,
          item.node,
          item.type,
          interfaceTypeLabel(item.type, t),
          interfacePorts(item),
          ipv4Cidr(item),
          ipv6Cidr(item),
          item.gateway ?? "",
          vlanTag(item),
          item.comments ?? "",
        ].some((value) => value.toLowerCase().includes(query));
      },
      empty: (
        <EmptyState
          title={t("network.noInterfaces")}
          description={t("network.emptyDescription")}
          action={<Button onClick={() => openCreate("bridge")}>{t("network.createInterface")}</Button>}
        />
      ),
      noMatch: (
        <NoMatchState
          onClearFilter={() => {
            actions.setFiltering("");
            setNodeFilter(ALL_NODES);
          }}
        />
      ),
    },
    sorting: { defaultState: { sortingColumn: columnDefinitions[0] } },
    pagination: { pageSize: preferences.pageSize },
    selection: { trackBy: (item) => `${item.node}:${item.iface}` },
  });

  useSearchParamFilter(actions.setFiltering);

  const selected = collectionProps.selectedItems?.[0];

  function openCreate(type: string) {
    setFormTarget({
      mode: "create",
      initial: { ...EMPTY_FORM, type, node: nodeFilter !== ALL_NODES ? nodeFilter : String(nodeOptions[0]?.value ?? "") },
      key: Date.now(),
    });
  }

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await requestResource<string>(`/api/proxmox/nodes/${deleteTarget.node}/network/${deleteTarget.iface}`, { method: "DELETE" });
      addSuccess(formatMessage(t("network.deleteSuccess"), { iface: deleteTarget.iface, node: deleteTarget.node }));
      setDeleteTarget(null);
      actions.setSelectedItems([]);
      await loadInterfaces();
    } catch (deleteError) {
      addError(deleteError instanceof Error ? deleteError.message : t("network.deleteFailed"));
    } finally {
      setDeleting(false);
    }
  };

  const nodeFilterOptions: SelectProps.Option[] = [{ label: t("network.allNodes"), value: ALL_NODES }, ...nodeOptions];
  const pendingNodeNames = pending.map((entry) => entry.node).join(", ");

  return (
    <SpaceBetween size="m">
      {error ? (
        <Alert type="error" header={t("network.failedToLoad")} action={<Button onClick={() => void loadInterfaces()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      {pending.length > 0 ? (
        <Alert
          type="info"
          header={t("network.pending.header")}
          action={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setNodeAction("revert")}>{t("network.pending.revert")}</Button>
              <Button onClick={() => setNodeAction("apply")}>{t("network.applyConfiguration")}</Button>
            </SpaceBetween>
          }
        >
          <SpaceBetween size="xs">
            <Box variant="span">{formatMessage(t("network.pending.description"), { nodes: pendingNodeNames })}</Box>
            <ExpandableSection headerText={t("network.pending.showChanges")}>
              <SpaceBetween size="s">
                {pending.map((entry) => (
                  <div key={entry.node}>
                    <Box variant="awsui-key-label">{entry.node}</Box>
                    <Box variant="pre" fontSize="body-s">{entry.changes.trim()}</Box>
                  </div>
                ))}
              </SpaceBetween>
            </ExpandableSection>
          </SpaceBetween>
        </Alert>
      ) : null}

      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions}
        columnDisplay={preferences.contentDisplay}
        variant="full-page"
        stickyHeader
        resizableColumns
        enableKeyboardNavigation
        selectionType="single"
        trackBy={(item) => `${item.node}:${item.iface}`}
        loading={loading && interfaces.length === 0}
        loadingText={t("network.loadingInterfaces")}
        wrapLines={preferences.wrapLines}
        stripedRows={preferences.stripedRows}
        contentDensity={preferences.contentDensity}
        ariaLabels={{
          selectionGroupLabel: t("network.selectionGroupLabel"),
          itemSelectionLabel: (_, item) => `${item.iface} (${item.node})`,
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={collectionCounter(collectionProps.selectedItems?.length ?? 0, visibleInterfaces.length)}
            description={t("network.listDescription")}
            info={<InfoLink helpId="network.list" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("network.refreshAriaLabel")} loading={loading && interfaces.length > 0} onClick={() => void loadInterfaces()} />
                <Button onClick={() => setNodeAction("apply")}>{t("network.applyConfiguration")}</Button>
                <ButtonDropdown
                  disabled={!selected}
                  items={[
                    { id: "edit", text: t("common.edit") },
                    { id: "delete", text: t("common.delete") },
                  ]}
                  onItemClick={({ detail }) => {
                    if (!selected) return;
                    if (detail.id === "edit") setFormTarget({ mode: "edit", initial: buildFormState(selected), key: Date.now() });
                    if (detail.id === "delete") setDeleteTarget(selected);
                  }}
                >
                  {t("common.actions")}
                </ButtonDropdown>
                <ButtonDropdown
                  variant="primary"
                  items={CREATE_TYPES.map((type) => ({ id: type, text: interfaceTypeLabel(type, t) }))}
                  onItemClick={({ detail }) => openCreate(detail.id)}
                >
                  {t("network.createInterface")}
                </ButtonDropdown>
              </SpaceBetween>
            }
          >
            {t("nav.network")}
          </Header>
        }
        filter={
          <div style={{ display: "flex", flexWrap: "wrap", gap: spaceScaledXs }}>
            <div style={{ flex: "1 1 320px", maxWidth: 640 }}>
              <TextFilter
                {...filterProps}
                filteringPlaceholder={t("network.findInterfaces")}
                filteringAriaLabel={t("network.findInterfaces")}
                countText={matchCountText(t, "network", filteredItemsCount ?? 0)}
              />
            </div>
            <div style={{ flex: "0 0 220px" }}>
              <Select
                selectedOption={nodeFilterOptions.find((option) => option.value === nodeFilter) ?? nodeFilterOptions[0]}
                options={nodeFilterOptions}
                onChange={({ detail }) => setNodeFilter(String(detail.selectedOption.value ?? ALL_NODES))}
                ariaLabel={t("network.filterByNode")}
                inlineLabelText={t("network.node")}
              />
            </div>
          </div>
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferencesModal
            preferences={preferences}
            onConfirm={setPreferences}
            pageSizeOptions={[
              { value: 10, label: t("network.interfacesCount10") },
              { value: 20, label: t("network.interfacesCount20") },
              { value: 50, label: t("network.interfacesCount50") },
            ]}
            columnOptions={[
              { id: "iface", label: t("common.name"), alwaysVisible: true },
              { id: "node", label: t("network.node") },
              { id: "type", label: t("network.type") },
              { id: "active", label: t("network.active") },
              { id: "autostart", label: t("network.autostart") },
              { id: "ports", label: t("network.columns.ports") },
              { id: "cidr", label: t("network.columns.cidr") },
              { id: "gateway", label: t("network.gateway") },
              { id: "vlan", label: t("network.vlanTag") },
              { id: "cidr6", label: t("network.columns.cidr6") },
              { id: "comments", label: t("network.columns.comment") },
            ]}
          />
        }
      />

      {formTarget ? (
        <NetworkFormModal
          key={formTarget.key}
          mode={formTarget.mode}
          initial={formTarget.initial}
          nodeOptions={nodeOptions}
          onDismiss={() => setFormTarget(null)}
          onSaved={(form) => {
            addSuccess(formatMessage(t(formTarget.mode === "create" ? "network.createSuccess" : "network.updateSuccess"), { iface: form.iface.trim(), node: form.node }));
            setFormTarget(null);
            void loadInterfaces();
          }}
        />
      ) : null}

      <DeleteModal
        visible={deleteTarget !== null}
        header={t("network.deleteModalTitle")}
        resourceNames={deleteTarget ? [deleteTarget.iface] : []}
        consequences={deleteTarget ? formatMessage(t("network.deleteConsequences"), { node: deleteTarget.node }) : undefined}
        loading={deleting}
        onDismiss={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />

      {nodeAction ? (
        <NodeConfigModal
          action={nodeAction}
          nodeOptions={nodeOptions}
          pendingNodes={pendingNodes}
          defaultNode={nodeFilter !== ALL_NODES ? nodeFilter : pending[0]?.node ?? String(nodeOptions[0]?.value ?? "")}
          onDismiss={() => setNodeAction(null)}
          onDone={(node) => {
            addSuccess(formatMessage(t(nodeAction === "apply" ? "network.applySuccess" : "network.pending.revertSuccess"), { node }));
            setNodeAction(null);
            void loadInterfaces();
          }}
        />
      ) : null}
    </SpaceBetween>
  );
}
