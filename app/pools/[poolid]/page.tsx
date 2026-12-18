"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Spinner from "@cloudscape-design/components/spinner";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import AppLink from "@/app/components/app-link";
import { EMPTY_VALUE, EmptyState, NoMatchState, formatMessage, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageBreadcrumbs, usePageHelp } from "@/app/components/page-meta";
import { ResourceStatus } from "@/app/components/resource-status";
import { isStorageActive, poolMemberVmid } from "@/app/lib/resource-api";
import { requestResource, useResourceTaskRefresh } from "@/app/lib/resource-request";
import { useTranslation } from "@/app/lib/use-translation";
import { matchCountText } from "../../storage/_components/collection-utils";
import AddMemberModal, { type ClusterResource } from "../_components/add-member-modal";
import { usePoolActions } from "../_components/pool-actions";
import { countMembers, loadPool, memberKey, memberName, memberTypeKey, poolPath, type PoolMember, type PoolRecord } from "../_components/pool-data";

interface PveNode {
  node: string;
  status: "online" | "offline" | "unknown";
}

interface PveStorage {
  storage: string;
  node: string;
  active?: number;
  enabled?: number;
  status?: string;
}

function decodeParam(value: string | undefined) {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function PoolDetailsPage() {
  const params = useParams<{ poolid: string }>();
  const poolid = decodeParam(params.poolid);
  const router = useRouter();
  const { t } = useTranslation();
  const { addError, addSuccess } = useNotifications();
  usePageHelp("pools.detail");
  usePageBreadcrumbs(poolid ? [
    { text: "Proxmox VE", href: "/" },
    { text: t("nav.pools"), href: "/pools" },
    { text: poolid, href: `/pools/${encodeURIComponent(poolid)}` },
  ] : null);

  const [pool, setPool] = useState<PoolRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resources, setResources] = useState<ClusterResource[]>([]);
  const [storages, setStorages] = useState<PveStorage[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [addVisible, setAddVisible] = useState(false);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    if (!poolid) return;
    try {
      setLoading(true);
      setPool(await loadPool(poolid));
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : t("pools.failedToLoad"));
    } finally {
      setLoading(false);
    }
  }, [poolid, t]);

  // Guests and storage that can be added. Loaded when the add member modal opens.
  const loadOptions = useCallback(async () => {
    try {
      setOptionsLoading(true);
      const [clusterResources, nodes] = await Promise.all([
        requestResource<ClusterResource[]>("/api/proxmox/cluster/resources?type=vm"),
        requestResource<PveNode[]>("/api/proxmox/nodes"),
      ]);
      const onlineNodes = (nodes ?? []).filter((node) => node.status === "online");
      const nodeStorages = await Promise.all(onlineNodes.map(async ({ node }) => {
        const entries = await requestResource<Omit<PveStorage, "node">[]>(`/api/proxmox/nodes/${node}/storage`);
        return (entries ?? []).map((entry) => ({ ...entry, node }));
      }));
      setResources(
        (clusterResources ?? [])
          .filter((resource) => resource.vmid !== undefined && resource.node && resource.type && resource.template !== 1)
          .sort((a, b) => (a.vmid ?? 0) - (b.vmid ?? 0)),
      );
      setStorages(nodeStorages.flat().filter((storage) => isStorageActive(storage)));
    } catch (loadError) {
      addError(loadError instanceof Error ? loadError.message : t("pools.failedToLoad"));
    } finally {
      setOptionsLoading(false);
    }
  }, [addError, t]);

  useResourceTaskRefresh(load);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void load();
  }, [load]);

  const { openEdit, openDelete, modals } = usePoolActions({ onChanged: load, onDeleted: () => router.push("/pools") });

  const columns = useMemo<TableProps.ColumnDefinition<PoolMember>[]>(() => [
    {
      id: "name",
      header: t("pools.memberList.member"),
      cell: (member) => {
        const id = memberName(member);
        const label = member.name ? `${id} (${member.name})` : id;
        if (member.type === "qemu") return <AppLink href={`/vms/${id}`}>{label}</AppLink>;
        if (member.type === "lxc") return <AppLink href={`/containers/${id}`}>{label}</AppLink>;
        if (member.type === "storage") return <AppLink href={`/storage/${encodeURIComponent(id)}`}>{label}</AppLink>;
        return label;
      },
      sortingComparator: (a, b) => memberName(a).localeCompare(memberName(b), undefined, { numeric: true }),
      isRowHeader: true,
      minWidth: 200,
    },
    { id: "type", header: t("pools.type"), cell: (member) => t(memberTypeKey(member.type)), sortingField: "type" },
    { id: "node", header: t("pools.node"), cell: (member) => valueOrDash(member.node), sortingField: "node" },
    {
      id: "status",
      header: t("common.status"),
      cell: (member) => (member.status ? <ResourceStatus kind={member.type === "storage" ? "storage" : "guest"} status={member.status} /> : EMPTY_VALUE),
      sortingField: "status",
    },
  ], [t]);

  const members = useCollection(pool?.members ?? [], {
    filtering: {
      filteringFunction: (member, text) => {
        const query = text.trim().toLowerCase();
        if (!query) return true;
        return [member.id, member.name ?? "", member.node ?? "", member.storage ?? "", t(memberTypeKey(member.type))].some((value) => value.toLowerCase().includes(query));
      },
      empty: (
        <EmptyState
          title={t("pools.noMembers")}
          description={t("pools.memberList.emptyDescription")}
          action={<Button onClick={() => { setAddVisible(true); void loadOptions(); }}>{t("pools.addMember")}</Button>}
        />
      ),
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this event handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => members.actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
    pagination: { pageSize: 20 },
    selection: { trackBy: memberKey },
  });

  const selectedMembers = members.collectionProps.selectedItems ?? [];

  const removeSelected = async () => {
    if (!pool || selectedMembers.length === 0) return;
    setRemoving(true);
    let removed = 0;
    try {
      for (const member of selectedMembers) {
        const body = new URLSearchParams();
        if (member.type === "storage") body.set("storage", member.storage ?? member.id);
        else body.set("vms", poolMemberVmid(member));
        body.set("delete", "1");
        await requestResource<string>(poolPath(pool.poolid), {
          method: "PUT",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body,
        });
        removed += 1;
      }
      addSuccess(formatMessage(t("pools.removeMemberSuccess"), { poolid: pool.poolid }));
    } catch (removeError) {
      addError(removeError instanceof Error ? removeError.message : t("pools.removeMemberFailed"));
    } finally {
      setRemoving(false);
      if (removed > 0) {
        members.actions.setSelectedItems([]);
        await load();
      }
    }
  };

  if (loading && !pool) return <Spinner size="large" />;

  if (!pool) {
    return (
      <SpaceBetween size="l">
        <Header variant="h1">{poolid}</Header>
        <Alert type="error" header={t("pools.failedToLoad")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error ?? formatMessage(t("pools.details.notFound"), { name: poolid })}
        </Alert>
      </SpaceBetween>
    );
  }

  const counts = countMembers(pool);

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={pool.comment || undefined}
        info={<InfoLink helpId="pools.detail" />}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("pools.refreshAriaLabel")} loading={loading} onClick={() => void load()} />
            <Button onClick={() => openEdit(pool)}>{t("common.edit")}</Button>
            <Button
              disabled={pool.members.length > 0}
              disabledReason={t("pools.deleteDisabledReason")}
              onClick={() => openDelete(pool)}
            >
              {t("common.delete")}
            </Button>
          </SpaceBetween>
        }
      >
        {pool.poolid}
      </Header>

      {error ? (
        <Alert type="error" header={t("pools.failedToLoad")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      <Container header={<Header variant="h2">{t("pools.details.title")}</Header>}>
        <KeyValuePairs
          columns={4}
          items={[
            { label: t("pools.columns.name"), value: pool.poolid },
            { label: t("pools.comment"), value: valueOrDash(pool.comment.trim()) },
            { label: t("pools.columns.guests"), value: counts.guests },
            { label: t("pools.storage"), value: counts.storage },
          ]}
        />
      </Container>

      <Table
        {...members.collectionProps}
        variant="container"
        items={members.items}
        columnDefinitions={columns}
        selectionType="multi"
        trackBy={memberKey}
        loading={loading && pool.members.length === 0}
        loadingText={t("pools.loadingMembers")}
        ariaLabels={{
          selectionGroupLabel: t("pools.memberList.selectionGroupLabel"),
          allItemsSelectionLabel: () => t("pools.memberList.selectAll"),
          itemSelectionLabel: (_, member) => memberName(member),
        }}
        header={
          <Header
            variant="h2"
            counter={selectedMembers.length ? `(${selectedMembers.length}/${pool.members.length})` : `(${pool.members.length})`}
            description={t("pools.memberList.description")}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={selectedMembers.length === 0} loading={removing} onClick={() => void removeSelected()}>{t("pools.removeMember")}</Button>
                <Button variant="primary" onClick={() => { setAddVisible(true); void loadOptions(); }}>{t("pools.addMember")}</Button>
              </SpaceBetween>
            }
          >
            {t("pools.members")}
          </Header>
        }
        filter={
          <TextFilter
            {...members.filterProps}
            filteringPlaceholder={t("pools.memberList.findMembers")}
            filteringAriaLabel={t("pools.memberList.findMembers")}
            countText={matchCountText(t, "pools", members.filteredItemsCount ?? 0)}
          />
        }
        pagination={<Pagination {...members.paginationProps} />}
      />

      {addVisible ? (
        <AddMemberModal
          pool={pool}
          resources={resources}
          storages={storages}
          loading={optionsLoading}
          onDismiss={() => setAddVisible(false)}
          onAdded={() => {
            addSuccess(formatMessage(t("pools.addMemberSuccess"), { poolid: pool.poolid }));
            setAddVisible(false);
            void load();
          }}
        />
      ) : null}
      {modals}
    </SpaceBetween>
  );
}
