"use client";

import { requestResource } from "@/app/lib/resource-request";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import ExpandableSection from "@cloudscape-design/components/expandable-section";
import FileUpload from "@cloudscape-design/components/file-upload";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Input from "@cloudscape-design/components/input";
import ProgressBar from "@cloudscape-design/components/progress-bar";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { formatMessage } from "@/app/components/collection-states";
import { useNotifications } from "@/app/components/notifications";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { createStorageUploadForm, formatResourceBytes, isStorageActive, resourceErrorMessage } from "@/app/lib/resource-api";

interface NodeSummary {
  node: string;
  status: string;
}

interface StorageSummary {
  storage: string;
  content?: string;
  active?: number;
  enabled?: number;
}

type FieldErrors = Partial<Record<"node" | "contentType" | "storage" | "file" | "checksum", string>>;

/** Proxmox VE upload checksum algorithms and the length of their hexadecimal digests. */
const CHECKSUM_ALGORITHMS: Record<string, number> = { md5: 32, sha1: 40, sha224: 56, sha256: 64, sha384: 96, sha512: 128 };

function optionValue(option: SelectProps.Option | null) {
  return typeof option?.value === "string" ? option.value : "";
}

async function fetchProxmox<T>(path: string): Promise<T> {
  return requestResource<T>(path);
}

function parseUploadError(status: number, responseText: string) {
  try {
    return resourceErrorMessage(JSON.parse(responseText), `HTTP ${status}`);
  } catch {
    return `HTTP ${status}`;
  }
}

/**
 * Add the optional checksum fields before the file part, in the order the Proxmox VE upload
 * handler expects (fields first, then the file). Without a checksum the form is sent unchanged.
 */
function withChecksum(form: FormData, algorithm: string, checksum: string): FormData {
  const next = new FormData();
  for (const [key, value] of form.entries()) {
    if (key === "filename") {
      next.append("checksum-algorithm", algorithm);
      next.append("checksum", checksum);
    }
    if (typeof value === "string") next.append(key, value);
    else next.append(key, value, value.name);
  }
  return next;
}

export default function StorageUploadPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { addSuccess } = useNotifications();
  usePageHelp("storage.upload");

  const [loadingNodes, setLoadingNodes] = useState(true);
  const [loadingStorages, setLoadingStorages] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [progress, setProgress] = useState(0);
  const [nodeOptions, setNodeOptions] = useState<ReadonlyArray<SelectProps.Option>>([]);
  const [storageOptions, setStorageOptions] = useState<StorageSummary[]>([]);
  const [selectedNode, setSelectedNode] = useState<SelectProps.Option | null>(null);
  const [storageSelection, setSelectedStorage] = useState<SelectProps.Option | null>(null);
  const [selectedContentType, setSelectedContentType] = useState<SelectProps.Option | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [checksumAlgorithm, setChecksumAlgorithm] = useState<SelectProps.Option | null>(null);
  const [checksum, setChecksum] = useState("");

  const contentTypeOptions = useMemo(
    () => [
      { label: t("storage.isoImage"), value: "iso", description: t("storage.uploadPage.isoDescription") },
      { label: t("storage.containerTemplate"), value: "vztmpl", description: t("storage.uploadPage.templateDescription") },
    ],
    [t],
  );

  const checksumOptions = useMemo<SelectProps.Option[]>(
    () => [
      { label: t("storage.uploadPage.noChecksum"), value: "" },
      ...Object.keys(CHECKSUM_ALGORITHMS).map((algorithm) => ({ label: algorithm.toUpperCase().replace("SHA", "SHA-"), value: algorithm })),
    ],
    [t],
  );

  const clearError = (key: keyof FieldErrors) => setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));

  const loadNodes = useCallback(async () => {
    try {
      setLoadingNodes(true);
      const nodes = await fetchProxmox<NodeSummary[]>("/api/proxmox/nodes");
      const options = (nodes ?? [])
        .filter((node) => node.status === "online")
        .map((node) => ({ label: node.node, value: node.node }));

      setNodeOptions(options);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : t("storage.uploadFailed"));
    } finally {
      setLoadingNodes(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Start the external API request and its loading indicator when this view mounts.
    void loadNodes();
  }, [loadNodes]);

  useEffect(() => {
    const node = optionValue(selectedNode);

    if (!node) return;

    let cancelled = false;

    const loadStorages = async () => {
      try {
        setLoadingStorages(true);
        const storages = await fetchProxmox<StorageSummary[]>(`/api/proxmox/nodes/${node}/storage`);

        if (cancelled) {
          return;
        }

        const supportedStorages = (storages ?? []).filter((storage) => {
          const content = storage.content?.split(",").map((entry) => entry.trim()) ?? [];
          return isStorageActive(storage) && (content.includes("iso") || content.includes("vztmpl"));
        });

        setStorageOptions(supportedStorages);
        setSelectedStorage((current) => {
          if (!current) {
            return null;
          }

          return supportedStorages.some((storage) => storage.storage === current.value) ? current : null;
        });
        setLoadError(null);
      } catch (error) {
        if (!cancelled) {
          setStorageOptions([]);
          setSelectedStorage(null);
          setLoadError(error instanceof Error ? error.message : t("storage.uploadFailed"));
        }
      } finally {
        if (!cancelled) {
          setLoadingStorages(false);
        }
      }
    };

    void loadStorages();

    return () => {
      cancelled = true;
    };
  }, [selectedNode, t]);

  const filteredStorageOptions = useMemo<ReadonlyArray<SelectProps.Option>>(() => {
    const contentType = optionValue(selectedContentType);

    return storageOptions
      .filter((storage) => {
        if (!contentType) {
          return true;
        }

        const content = storage.content?.split(",").map((entry) => entry.trim()) ?? [];
        return content.includes(contentType);
      })
      .map((storage) => ({ label: storage.storage, value: storage.storage }));
  }, [selectedContentType, storageOptions]);

  const selectedStorage = filteredStorageOptions.find((option) => option.value === storageSelection?.value) ?? null;
  const algorithm = optionValue(checksumAlgorithm);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (!optionValue(selectedNode)) next.node = t("storage.uploadPage.nodeRequired");
    if (!optionValue(selectedContentType)) next.contentType = t("storage.uploadPage.contentTypeRequired");
    if (!optionValue(selectedStorage)) next.storage = t("storage.uploadPage.storageRequired");
    if (!selectedFile) next.file = t("storage.uploadPage.fileRequired");
    else if (!selectedFile.size) next.file = t("storage.uploadPage.fileEmpty");
    if (algorithm) {
      const value = checksum.trim();
      if (!value) next.checksum = t("storage.uploadPage.checksumRequired");
      else if (!/^[0-9a-f]+$/i.test(value) || value.length !== CHECKSUM_ALGORITHMS[algorithm]) {
        next.checksum = formatMessage(t("storage.uploadPage.checksumInvalid"), { length: CHECKSUM_ALGORITHMS[algorithm] ?? 0 });
      }
    }
    return next;
  };

  const handleUpload = async () => {
    if (uploading) return;
    const nextErrors = validate();
    setErrors(nextErrors);
    setUploadError(null);
    if (Object.values(nextErrors).some(Boolean) || !selectedFile) {
      return;
    }

    const node = optionValue(selectedNode);
    const storage = optionValue(selectedStorage);
    const contentType = optionValue(selectedContentType);

    try {
      const baseForm = createStorageUploadForm(selectedFile, contentType);
      const formData = algorithm ? withChecksum(baseForm, algorithm, checksum.trim().toLowerCase()) : baseForm;
      setUploading(true);
      setProgress(0);

      await new Promise<void>((resolve, reject) => {
        const request = new XMLHttpRequest();

        request.upload.addEventListener("progress", (event) => {
          if (event.lengthComputable && event.total > 0) {
            setProgress(Math.round((event.loaded / event.total) * 100));
          }
        });

        request.addEventListener("load", () => {
          if (request.status >= 200 && request.status < 300) {
            setProgress(100);
            resolve();
            return;
          }

          try {
            reject(new Error(parseUploadError(request.status, request.responseText)));
          } catch {
            reject(new Error(t("storage.uploadFailed")));
          }
        });

        request.addEventListener("error", () => {
          reject(new Error(t("storage.uploadFailed")));
        });

        request.addEventListener("abort", () => {
          reject(new Error(t("storage.uploadFailed")));
        });

        request.timeout = 2 * 60 * 60 * 1000;
        request.addEventListener("timeout", () => reject(new Error(t("storage.uploadFailed"))));
        request.open("POST", `/api/proxmox/nodes/${node}/storage/${storage}/upload`);
        request.send(formData);
      });

      addSuccess(formatMessage(t("storage.uploadedSuccessfully"), { name: selectedFile.name, storage }));
      setSelectedFile(null);
      setProgress(0);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : t("storage.uploadFailed"));
    } finally {
      setUploading(false);
    }
  };

  const fileAccept = optionValue(selectedContentType) === "iso" ? ".iso,.img" : ".tar.gz,.tar.xz,.tar.zst,.tar.lzo";

  return (
    <form onSubmit={(event) => { event.preventDefault(); void handleUpload(); }}>
      <Form
        header={
          <Header variant="h1" description={t("storage.uploadPage.description")} info={<InfoLink helpId="storage.upload" />}>
            {t("nav.uploadIsoTemplate")}
          </Header>
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button formAction="none" variant="link" disabled={uploading} onClick={() => router.push("/storage")}>{t("common.cancel")}</Button>
            <Button variant="primary" loading={uploading}>{t("storage.uploadPage.submit")}</Button>
          </SpaceBetween>
        }
        errorText={uploadError ? `${t("storage.uploadFailed")}: ${uploadError}` : undefined}
        errorIconAriaLabel={t("common.error")}
      >
        <SpaceBetween size="l">
          {loadError ? (
            <Alert
              type="error"
              header={t("storage.uploadPage.loadFailed")}
              action={<Button formAction="none" onClick={() => void loadNodes()}>{t("common.retry")}</Button>}
            >
              {loadError}
            </Alert>
          ) : null}

          <Container header={<Header variant="h2" description={t("storage.uploadPage.destinationDescription")}>{t("storage.uploadPage.destination")}</Header>}>
            <SpaceBetween size="l">
              <FormField label={t("storage.node")} errorText={errors.node}>
                <Select
                  selectedOption={selectedNode}
                  onChange={({ detail }) => { setSelectedNode(detail.selectedOption); setStorageOptions([]); setSelectedStorage(null); clearError("node"); }}
                  options={nodeOptions}
                  placeholder={t("storage.selectNode")}
                  statusType={loadingNodes ? "loading" : "finished"}
                  loadingText={t("storage.loadingNodes")}
                  disabled={uploading}
                  empty={t("storage.noOnlineNodes")}
                />
              </FormField>

              <FormField label={t("storage.contentType")} errorText={errors.contentType}>
                <Select
                  selectedOption={selectedContentType}
                  onChange={({ detail }) => { setSelectedContentType(detail.selectedOption); clearError("contentType"); }}
                  options={contentTypeOptions}
                  placeholder={t("storage.selectContentType")}
                  disabled={uploading}
                />
              </FormField>

              <FormField label={t("storage.storage")} description={t("storage.uploadPage.storageDescription")} errorText={errors.storage}>
                <Select
                  selectedOption={selectedStorage}
                  onChange={({ detail }) => { setSelectedStorage(detail.selectedOption); clearError("storage"); }}
                  options={filteredStorageOptions}
                  placeholder={optionValue(selectedNode) ? t("storage.selectStorage") : t("storage.selectNodeFirst")}
                  statusType={loadingStorages ? "loading" : "finished"}
                  loadingText={t("storage.loadingStorageSelect")}
                  disabled={!optionValue(selectedNode) || uploading}
                  empty={t("storage.noMatchingStorage")}
                />
              </FormField>
            </SpaceBetween>
          </Container>

          <Container header={<Header variant="h2">{t("storage.file")}</Header>}>
            <FormField
              label={t("storage.uploadPage.fileLabel")}
              description={t("storage.uploadPage.fileDescription")}
              errorText={errors.file}
            >
              {uploading ? <Box>{selectedFile?.name}</Box> : (
                <FileUpload
                  value={selectedFile ? [selectedFile] : []}
                  onChange={({ detail }) => { setSelectedFile(detail.value[0] ?? null); clearError("file"); }}
                  accept={fileAccept}
                  showFileSize
                  showFileLastModified
                  constraintText={optionValue(selectedContentType) === "iso" ? t("storage.uploadPage.isoConstraint") : optionValue(selectedContentType) === "vztmpl" ? t("storage.uploadPage.templateConstraint") : t("storage.uploadPage.anyConstraint")}
                  i18nStrings={{
                    uploadButtonText: () => t("storage.uploadPage.chooseFile"),
                    dropzoneText: () => t("storage.uploadPage.dropFile"),
                    removeFileAriaLabel: (_, fileName) => formatMessage(t("storage.uploadPage.removeFile"), { name: fileName }),
                    errorIconAriaLabel: t("common.error"),
                    warningIconAriaLabel: t("storage.uploadPage.warning"),
                    formatFileSize: (bytes) => formatResourceBytes(bytes),
                    formatFileLastModified: (date) => date.toLocaleString(),
                  }}
                />
              )}
            </FormField>
          </Container>

          <ExpandableSection variant="container" headerText={t("storage.uploadPage.additionalSettings")} headerDescription={t("storage.uploadPage.additionalSettingsDescription")}>
            <SpaceBetween size="l">
              <FormField
                label={t("storage.uploadPage.checksumAlgorithm")}
                info={<InfoLink helpId="storage.upload.checksum" />}
                description={t("storage.uploadPage.checksumAlgorithmDescription")}
              >
                <Select
                  selectedOption={checksumAlgorithm ?? checksumOptions[0]}
                  options={checksumOptions}
                  disabled={uploading}
                  onChange={({ detail }) => { setChecksumAlgorithm(detail.selectedOption); clearError("checksum"); }}
                />
              </FormField>
              {algorithm ? (
                <FormField label={t("storage.uploadPage.checksum")} description={t("storage.uploadPage.checksumDescription")} errorText={errors.checksum}>
                  <Input
                    value={checksum}
                    disabled={uploading}
                    placeholder={t("storage.uploadPage.checksumPlaceholder")}
                    onChange={({ detail }) => { setChecksum(detail.value); clearError("checksum"); }}
                  />
                </FormField>
              ) : null}
            </SpaceBetween>
          </ExpandableSection>

          {uploading ? (
            <Container header={<Header variant="h2">{t("storage.uploadProgress")}</Header>}>
              <ProgressBar
                value={progress}
                label={selectedFile?.name}
                description={formatMessage(t("storage.uploadPage.progressDescription"), { storage: optionValue(selectedStorage), node: optionValue(selectedNode) })}
                additionalInfo={selectedFile ? formatMessage(t("storage.usageOf"), { used: formatResourceBytes(Math.round(selectedFile.size * progress / 100)), total: formatResourceBytes(selectedFile.size) }) : undefined}
              />
            </Container>
          ) : null}
        </SpaceBetween>
      </Form>
    </form>
  );
}
