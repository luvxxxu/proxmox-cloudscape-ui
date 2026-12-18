"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import Container from "@cloudscape-design/components/container";
import Header from "@cloudscape-design/components/header";
import KeyValuePairs from "@cloudscape-design/components/key-value-pairs";
import SpaceBetween from "@cloudscape-design/components/space-between";
import StatusIndicator from "@cloudscape-design/components/status-indicator";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { valueOrDash } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, errorMessage } from "@/app/cluster/_shared/api";
import { OPTIONS_PATH, buildOptionsForm, optionLabel, useOptionChoices, type ClusterOptions } from "./_components/options-model";

export default function ClusterOptionsPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const choices = useOptionChoices();
  const [options, setOptions] = useState<ClusterOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  usePageHelp("cluster.options");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setOptions((await apiGet<ClusterOptions>(OPTIONS_PATH)) ?? {});
      setError(null);
    } catch (loadError) {
      setError(errorMessage(loadError, t("cluster.options.failedToLoad")));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void load();
  }, [load]);

  const values = options ? buildOptionsForm(options) : null;
  const choice = (list: Parameters<typeof optionLabel>[0], value: string) => (value ? optionLabel(list, value) : t("cluster.options.defaultValue"));
  const pending = <StatusIndicator type="loading">{t("cluster.options.loading")}</StatusIndicator>;

  return (
    <SpaceBetween size="l">
      <Header
        variant="h1"
        description={t("cluster.options.pageDescription")}
        info={<InfoLink helpId="cluster.options" />}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel={t("cluster.options.refreshLabel")} loading={loading && !!options} onClick={() => void load()} />
            <Button disabled={!options} onClick={() => router.push("/cluster/options/edit")}>{t("common.edit")}</Button>
          </SpaceBetween>
        }
      >
        {t("cluster.options.pageTitle")}
      </Header>

      {error ? (
        <Alert type="error" header={t("cluster.options.failedToLoad")} action={<Button onClick={() => void load()}>{t("common.retry")}</Button>}>
          {error}
        </Alert>
      ) : null}

      <Container header={<Header variant="h2" description={t("cluster.options.generalDescription")}>{t("cluster.options.general")}</Header>}>
        {!values ? (loading ? pending : <Box color="text-body-secondary">-</Box>) : (
          <KeyValuePairs
            columns={3}
            items={[
              { label: t("cluster.options.keyboard"), value: choice(choices.keyboard, values.keyboard) },
              { label: t("cluster.options.consoleViewer"), value: choice(choices.consoleViewer, values.console) },
              { label: t("cluster.options.emailFrom"), value: valueOrDash(values.emailFrom) },
              { label: t("cluster.options.httpProxy"), value: valueOrDash(values.httpProxy) },
              { label: t("cluster.options.macPrefix"), value: valueOrDash(values.macPrefix) },
              { label: t("cluster.options.u2fAppId"), value: valueOrDash(values.u2fAppId) },
            ]}
          />
        )}
      </Container>

      <Container header={<Header variant="h2" description={t("cluster.options.migrationDescription")}>{t("cluster.options.migrationAndHa")}</Header>}>
        {!values ? (loading ? pending : <Box color="text-body-secondary">-</Box>) : (
          <KeyValuePairs
            columns={3}
            items={[
              { label: t("cluster.options.migrationType"), value: choice(choices.migrationType, values.migrationType) },
              { label: t("cluster.options.migrationNetwork"), value: valueOrDash(values.migrationNetwork) },
              { label: t("cluster.options.haShutdownPolicy"), value: choice(choices.haPolicy, values.haShutdownPolicy) },
            ]}
          />
        )}
      </Container>

      <Container header={<Header variant="h2" description={t("cluster.options.notesDescription")}>{t("cluster.options.notes")}</Header>}>
        {!values ? (loading ? pending : <Box color="text-body-secondary">-</Box>) : (
          values.description
            ? <Box variant="p"><span style={{ whiteSpace: "pre-wrap" }}>{values.description}</span></Box>
            : <Box color="text-body-secondary">{t("cluster.options.noNotes")}</Box>
        )}
      </Container>
    </SpaceBetween>
  );
}
