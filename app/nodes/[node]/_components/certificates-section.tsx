"use client";

import { useMemo, useState } from "react";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import CopyToClipboard from "@cloudscape-design/components/copy-to-clipboard";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Table, { type TableProps } from "@cloudscape-design/components/table";
import Textarea from "@cloudscape-design/components/textarea";
import { EmptyState, valueOrDash } from "@/app/components/collection-states";
import DeleteModal from "@/app/components/delete-modal";
import { useNotifications } from "@/app/components/notifications";
import { useTranslation } from "@/app/lib/use-translation";
import { formatTimestamp } from "../../_components/format";
import { EditModal, errorMessage, mutate, nodePath, SectionError, useNodeResource } from "./shared";
import type { PveNodeCertificate } from "./types";

/** File name Proxmox VE uses for an uploaded custom certificate. */
const CUSTOM_CERTIFICATE = "pveproxy-ssl.pem";

export default function CertificatesSection({ node, refreshToken }: { node: string; refreshToken: number }) {
  const { t } = useTranslation();
  const { addSuccess } = useNotifications();
  const certificates = useNodeResource<PveNodeCertificate[]>(nodePath(node, "certificates/info"), t("nodeDetail.failedToLoadCertificates"), refreshToken);
  const items = useMemo(() => (Array.isArray(certificates.data) ? certificates.data : []), [certificates.data]);
  const hasCustom = items.some((item) => item.filename === CUSTOM_CERTIFICATE);

  const [upload, setUpload] = useState<{ key: string; chain: string } | null>(null);
  const [uploadErrors, setUploadErrors] = useState<{ key?: string; chain?: string }>({});
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const submitUpload = async () => {
    if (!upload) return;
    const key = upload.key.trim();
    const chain = upload.chain.trim();
    const errors = { key: key ? undefined : t("nodeDetail.certificateKeyRequired"), chain: chain ? undefined : t("nodeDetail.certificateChainRequired") };
    if (errors.key || errors.chain) {
      setUploadErrors(errors);
      return;
    }
    try {
      setUploading(true);
      setUploadError(null);
      await mutate(nodePath(node, "certificates/custom"), "POST", { key, certificates: chain, restart: "1", force: "1" });
      addSuccess(t("nodeDetail.certificateUploaded"));
      setUpload(null);
      await certificates.reload();
    } catch (failure) {
      setUploadError(errorMessage(failure, t("nodeDetail.failedToUploadCertificate")));
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = async () => {
    try {
      setDeleting(true);
      setDeleteError(null);
      await mutate(nodePath(node, "certificates/custom"), "DELETE");
      addSuccess(t("nodeDetail.certificateDeleted"));
      setDeleteVisible(false);
      await certificates.reload();
    } catch (failure) {
      setDeleteError(errorMessage(failure, t("nodeDetail.failedToDeleteCertificate")));
    } finally {
      setDeleting(false);
    }
  };

  const columns: TableProps.ColumnDefinition<PveNodeCertificate>[] = [
    { id: "filename", header: t("nodeDetail.certificateFileName"), cell: ({ filename }) => filename, isRowHeader: true },
    { id: "subject", header: t("nodeDetail.certificateSubject"), cell: ({ subject }) => valueOrDash(subject) },
    { id: "issuer", header: t("nodeDetail.certificateIssuer"), cell: ({ issuer }) => valueOrDash(issuer) },
    { id: "notbefore", header: t("nodeDetail.certificateNotBefore"), cell: ({ notbefore }) => formatTimestamp(notbefore) },
    { id: "notafter", header: t("nodeDetail.certificateNotAfter"), cell: ({ notafter }) => formatTimestamp(notafter) },
    {
      id: "fingerprint",
      header: t("nodeDetail.certificateFingerprint"),
      cell: ({ fingerprint }) => fingerprint ? (
        <CopyToClipboard
          variant="inline"
          textToCopy={fingerprint}
          copyButtonAriaLabel={t("nodeDetail.certificateList.copyFingerprint")}
          copySuccessText={t("nodeDetail.certificateList.fingerprintCopied")}
          copyErrorText={t("nodeDetail.certificateList.copyFailed")}
        />
      ) : valueOrDash(fingerprint),
    },
  ];

  return (
    <SpaceBetween size="s">
      <SectionError header={t("nodeDetail.failedToLoadCertificates")} error={certificates.error} onRetry={() => void certificates.reload()} />
      <Table
        variant="container"
        items={items}
        columnDefinitions={columns}
        trackBy="filename"
        loading={certificates.loading && !certificates.loaded}
        loadingText={t("nodeDetail.certificateList.loading")}
        resizableColumns
        wrapLines
        enableKeyboardNavigation
        empty={<EmptyState title={t("nodeDetail.noCertificates")} />}
        header={
          <Header
            variant="h2"
            counter={`(${items.length})`}
            description={t("nodeDetail.certificateList.description")}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button iconName="refresh" ariaLabel={t("nodeDetail.certificateList.refresh")} loading={certificates.loading && certificates.loaded} onClick={() => void certificates.reload()} />
                <Button
                  disabled={!hasCustom && !certificates.error}
                  disabledReason={t("nodeDetail.certificateList.noCustom")}
                  onClick={() => { setDeleteError(null); setDeleteVisible(true); }}
                >
                  {t("nodeDetail.certificateList.delete")}
                </Button>
                <Button onClick={() => { setUpload({ key: "", chain: "" }); setUploadErrors({}); setUploadError(null); }}>
                  {t("nodeDetail.certificateList.upload")}
                </Button>
              </SpaceBetween>
            }
          >
            {t("nodeDetail.certificateList.title")}
          </Header>
        }
      />
      {upload && (
        <EditModal header={t("nodeDetail.certificateList.uploadTitle")} primaryLabel={t("nodeDetail.certificateList.uploadAction")} size="large" saving={uploading} error={uploadError} onDismiss={() => setUpload(null)} onSave={() => void submitUpload()}>
          <Alert type="info">{t("nodeDetail.certificateList.restartNotice")}</Alert>
          <FormField label={t("nodeDetail.certificateKey")} description={t("nodeDetail.certificateList.keyDescription")} errorText={uploadErrors.key} stretch>
            <Textarea
              value={upload.key}
              rows={6}
              spellcheck={false}
              placeholder={t("nodeDetail.certificateKeyPlaceholder")}
              onChange={({ detail }) => { setUpload((current) => current && { ...current, key: detail.value }); setUploadErrors((current) => ({ ...current, key: undefined })); }}
            />
          </FormField>
          <FormField label={t("nodeDetail.certificateChain")} description={t("nodeDetail.certificateList.chainDescription")} errorText={uploadErrors.chain} stretch>
            <Textarea
              value={upload.chain}
              rows={6}
              spellcheck={false}
              placeholder={t("nodeDetail.certificateChainPlaceholder")}
              onChange={({ detail }) => { setUpload((current) => current && { ...current, chain: detail.value }); setUploadErrors((current) => ({ ...current, chain: undefined })); }}
            />
          </FormField>
        </EditModal>
      )}
      {deleteVisible && (
        <DeleteModal
          visible
          header={t("nodeDetail.certificateList.deleteTitle")}
          resourceNames={[CUSTOM_CERTIFICATE]}
          consequences={t("nodeDetail.certificateList.deleteConsequences")}
          loading={deleting}
          onDismiss={() => setDeleteVisible(false)}
          onConfirm={() => void confirmDelete()}
        >
          {deleteError ? <Alert type="error">{deleteError}</Alert> : null}
        </DeleteModal>
      )}
    </SpaceBetween>
  );
}
