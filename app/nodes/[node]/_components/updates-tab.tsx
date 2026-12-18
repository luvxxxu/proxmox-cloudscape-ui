"use client";

import { useMemo, useState } from "react";
import { useCollection } from "@cloudscape-design/collection-hooks";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import Pagination from "@cloudscape-design/components/pagination";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import TextFilter from "@cloudscape-design/components/text-filter";
import { EmptyState, formatMessage, NoMatchState, valueOrDash } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import ConfirmActionModal, { BoldName } from "../../_components/confirm-action-modal";
import { formatTimestamp, subscriptionLevelLabel } from "../../_components/format";
import { EditModal, errorMessage, mutate, nodePath, type NodeResource, SectionError, useNodeResource } from "./shared";
import { SubscriptionStatus } from "./subscription-status";
import type { PveNodePackage, PveNodeSubscription } from "./types";

function PackagesSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const { addSuccess, addError } = useNotifications();
  const packages = useNodeResource<PveNodePackage[]>(nodePath(node, "apt/versions"), t("nodeDetail.failedToLoadPackages"), refreshToken);
  const [updating, setUpdating] = useState(false);
  const data = useMemo(() => (Array.isArray(packages.data) ? packages.data : []), [packages.data]);
  const columns: TableProps.ColumnDefinition<PveNodePackage>[] = [
    { id: "Package", header: t("nodeDetail.packageName"), cell: ({ Package: name }) => name, isRowHeader: true, sortingField: "Package" },
    { id: "OldVersion", header: t("nodeDetail.currentVersion"), cell: ({ OldVersion }) => valueOrDash(OldVersion) },
    { id: "Version", header: t("nodeDetail.availableVersion"), cell: ({ Version }) => valueOrDash(Version) },
    { id: "Section", header: t("nodeDetail.packageSection"), cell: ({ Section }) => valueOrDash(Section) },
    { id: "Arch", header: t("nodeDetail.packageArch"), cell: ({ Arch }) => valueOrDash(Arch) },
    { id: "Origin", header: t("nodeDetail.packageOrigin"), cell: ({ Origin }) => valueOrDash(Origin) },
  ];
  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } = useCollection(data, {
    filtering: {
      fields: ["Package", "OldVersion", "Version", "Section", "Origin"],
      empty: <EmptyState title={t("nodeDetail.noPackageUpdates")} />,
      // eslint-disable-next-line react-hooks/immutability -- Cloudscape calls this handler only after useCollection has returned its actions.
      noMatch: <NoMatchState onClearFilter={() => actions.setFiltering("")} />,
    },
    sorting: { defaultState: { sortingColumn: columns[0] } },
    pagination: { pageSize: 20 },
  });

  const refreshDatabase = async () => {
    try {
      setUpdating(true);
      await mutate(nodePath(node, "apt/update"), "POST");
      addSuccess(t("nodeDetail.packageListUpdated"));
      await packages.reload();
    } catch (failure) {
      addError(errorMessage(failure, t("nodeDetail.failedToUpdatePackageLists")));
    } finally {
      setUpdating(false);
    }
  };

  return (
    <SpaceBetween size="s">
      <SectionError header={t("nodeDetail.failedToLoadPackages")} error={packages.error} onRetry={() => void packages.reload()} />
      <Table
        {...collectionProps}
        variant="container"
        items={items}
        columnDefinitions={columns}
        trackBy={(item) => `${item.Package}-${item.Version ?? item.OldVersion ?? ""}`}
        loading={packages.loading && !packages.loaded}
        loadingText={t("nodeDetail.packageList.loading")}
        resizableColumns
        enableKeyboardNavigation
        header={
          <Header
            variant="h2"
            counter={filterProps.filteringText ? `(${filteredItemsCount ?? 0}/${data.length})` : `(${data.length})`}
            description={t("nodeDetail.packageList.description")}
            info={<InfoLink helpId="nodeDetail.updates" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("nodeDetail.packageList.refresh")} loading={packages.loading && packages.loaded} onClick={() => void packages.reload()} />
                <Button loading={updating} onClick={() => void refreshDatabase()}>{t("nodeDetail.packageList.refreshDatabase")}</Button>
              </SpaceBetween>
            }
          >
            {t("nodeDetail.packageList.title")}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={t("nodeDetail.packageList.findPlaceholder")}
            filteringAriaLabel={t("nodeDetail.packageList.findPlaceholder")}
            countText={formatMessage(t("nodes.list.matches"), { count: filteredItemsCount ?? 0 })}
          />
        }
        pagination={<Pagination {...paginationProps} />}
      />
    </SpaceBetween>
  );
}

function SubscriptionSection({ node, subscription }: { node: string; subscription: NodeResource<PveNodeSubscription> }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const data = subscription.data && !Array.isArray(subscription.data) ? subscription.data : undefined;
  const [key, setKey] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [removeVisible, setRemoveVisible] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const activate = async () => {
    const value = key?.trim() ?? "";
    if (!value) {
      setKeyError(t("nodeDetail.subscriptionSection.keyRequired"));
      return;
    }
    try {
      setSaving(true);
      setSaveError(null);
      await mutate(nodePath(node, "subscription"), "PUT", { key: value });
      addSuccess(t("nodeDetail.subscriptionActivated"));
      setKey(null);
      await subscription.reload();
    } catch (failure) {
      setSaveError(errorMessage(failure, t("nodeDetail.failedToActivateSubscription")));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      setRemoving(true);
      setRemoveError(null);
      await mutate(nodePath(node, "subscription"), "DELETE");
      addSuccess(t("nodeDetail.subscriptionRemoved"));
      setRemoveVisible(false);
      await subscription.reload();
    } catch (failure) {
      setRemoveError(errorMessage(failure, t("nodeDetail.failedToRemoveSubscription")));
    } finally {
      setRemoving(false);
    }
  };

  const nextDue = data?.nextduedate ?? data?.next;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description={t("nodeDetail.subscriptionSection.description")}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button iconName="refresh" ariaLabel={t("nodeDetail.subscriptionSection.refresh")} loading={subscription.loading && subscription.loaded} onClick={() => void subscription.reload()} />
              <Button
                disabled={!data?.key}
                disabledReason={t("nodeDetail.subscriptionSection.noKey")}
                onClick={() => { setRemoveError(null); setRemoveVisible(true); }}
              >
                {t("nodeDetail.subscriptionSection.remove")}
              </Button>
              <Button onClick={() => { setKey(""); setKeyError(null); setSaveError(null); }}>{t("nodeDetail.subscriptionSection.upload")}</Button>
            </SpaceBetween>
          }
        >
          {t("nodeDetail.subscription")}
        </Header>
      }
    >
      <SpaceBetween size="m">
        <SectionError header={t("nodeDetail.failedToLoadSubscription")} error={subscription.error} onRetry={() => void subscription.reload()} />
        {subscription.loading && !subscription.loaded ? (
          <StatusIndicator type="loading">{t("common.loading")}</StatusIndicator>
        ) : !subscription.error ? (
          <KeyValuePairs
            columns={3}
            items={[
              { label: t("common.status"), value: <SubscriptionStatus status={data?.status} /> },
              { label: t("nodeDetail.subscriptionProduct"), value: valueOrDash(data?.productname) },
              { label: t("nodeDetail.subscriptionLevel"), value: data?.level ? subscriptionLevelLabel(data.level, t) : valueOrDash(undefined) },
              { label: t("nodeDetail.subscriptionKey"), value: valueOrDash(data?.key) },
              {
                label: t("nodeDetail.subscriptionSection.serverId"),
                value: data?.serverid ? (
                  <CopyToClipboard
                    variant="inline"
                    textToCopy={data.serverid}
                    copyButtonAriaLabel={t("nodeDetail.subscriptionSection.copyServerId")}
                    copySuccessText={t("nodeDetail.subscriptionSection.serverIdCopied")}
                    copyErrorText={t("nodeDetail.certificateList.copyFailed")}
                  />
                ) : valueOrDash(undefined),
              },
              { label: t("nodeDetail.subscriptionSocket"), value: valueOrDash(data?.sockets === undefined ? undefined : String(data.sockets)) },
              { label: t("nodeDetail.subscriptionSection.nextDueDate"), value: valueOrDash(nextDue) },
              { label: t("nodeDetail.subscriptionSection.registrationDate"), value: valueOrDash(data?.regdate) },
              { label: t("nodeDetail.subscriptionSection.lastChecked"), value: formatTimestamp(data?.checktime) },
              ...(data?.message ? [{ label: t("nodeDetail.subscriptionMessage"), value: data.message }] : []),
            ]}
          />
        ) : null}
      </SpaceBetween>
      {key !== null && (
        <EditModal
          header={t("nodeDetail.subscriptionSection.uploadTitle")}
          primaryLabel={t("nodeDetail.subscriptionSection.activate")}
          saving={saving}
          error={saveError}
          onDismiss={() => setKey(null)}
          onSave={() => void activate()}
        >
          <FormField label={t("nodeDetail.subscriptionKey")} description={t("nodeDetail.subscriptionSection.keyDescription")} errorText={keyError}>
            <Input value={key} placeholder={t("nodeDetail.subscriptionKeyPlaceholder")} onChange={({ detail }) => { setKey(detail.value); setKeyError(null); }} autoFocus />
          </FormField>
        </EditModal>
      )}
      {removeVisible && (
        <ConfirmActionModal
          visible
          header={t("nodeDetail.subscriptionSection.removeTitle")}
          actionLabel={t("nodeDetail.subscriptionSection.removeAction")}
          consequences={t("nodeDetail.subscriptionSection.removeConsequences")}
          loading={removing}
          error={removeError}
          onDismiss={() => setRemoveVisible(false)}
          onConfirm={() => void remove()}
        >
          <BoldName template={t("nodeDetail.subscriptionSection.removeConfirm")} name={node} />
        </ConfirmActionModal>
      )}
    </Container>
  );
}

/** Updates tab: Proxmox package versions, package database refresh, and the node subscription. */
export default function UpdatesTab({ node, refreshToken, subscription }: { node: string; refreshToken: number; subscription: NodeResource<PveNodeSubscription> }) {
  return (
    <SpaceBetween size="l">
      <SubscriptionSection node={node} subscription={subscription} />
      <PackagesSection node={node} refreshToken={refreshToken} />
    </SpaceBetween>
  );
}
