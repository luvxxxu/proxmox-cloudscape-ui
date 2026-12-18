"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@cloudscape-design/components/button";
import ColumnLayout from "@cloudscape-design/components/column-layout";
import Container from "@cloudscape-design/components/container";
import Form from "@cloudscape-design/components/form";
import FormField from "@cloudscape-design/components/form-field";
import Header from "@cloudscape-design/components/header";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import SpaceBetween from "@cloudscape-design/components/space-between";
import Tiles from "@cloudscape-design/components/tiles";
import Toggle from "@cloudscape-design/components/toggle";
import { useSettings, type DateFormat, type TableDensity, type ThemeMode } from "@/app/components/settings-context";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useNotifications } from "@/app/components/notifications";
import { formatMessage } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";
import type { Language } from "@/app/lib/translations";

interface Preferences {
  theme: ThemeMode;
  language: Language;
  tableDensity: TableDensity;
  dateFormat: DateFormat;
  refreshInterval: number;
  pageSize: number;
  confirmPowerActions: boolean;
  showVmTags: boolean;
}

/** Values accepted by the settings store (see parseSettings in settings-context). */
const REFRESH_INTERVALS = [5, 10, 15, 30, 60, 120, 300, 0];
const PAGE_SIZES = [10, 20, 50, 100];

/**
 * Preferences (single-page edit). Changes are kept as a draft and written to the settings store
 * when the user saves; Cancel discards them.
 */
export default function PreferencesPage() {
  usePageHelp("settings.preferences");
  const settings = useSettings();
  const { t } = useTranslation();
  const router = useRouter();
  const { addSuccess } = useNotifications();
  const [draft, setDraft] = useState<Partial<Preferences>>({});

  const value = <K extends keyof Preferences>(key: K): Preferences[K] => (key in draft ? draft[key] : settings[key]) as Preferences[K];
  const change = <K extends keyof Preferences>(key: K, next: Preferences[K]) => setDraft((current) => ({ ...current, [key]: next }));

  const save = () => {
    for (const [key, next] of Object.entries(draft) as [keyof Preferences, Preferences[keyof Preferences]][]) {
      if (settings[key] !== next) settings.update(key, next as never);
    }
    setDraft({});
    addSuccess(t("settings.saved"));
  };

  const cancel = () => {
    setDraft({});
    if (window.history.length > 1) router.back();
    else router.push("/");
  };

  const resetToDefaults = () => {
    settings.reset();
    setDraft({});
    addSuccess(t("settings.resetDone"));
  };

  const languageOptions: SelectProps.Option[] = [
    { label: t("settings.english"), value: "en", lang: "en" },
    { label: t("settings.korean"), value: "ko", lang: "ko" },
  ];
  const dateFormatOptions: SelectProps.Option[] = [
    { label: t("settings.relative"), value: "relative", description: t("settings.relativeDescription") },
    { label: t("settings.absolute"), value: "absolute", description: t("settings.absoluteDescription") },
    { label: t("settings.iso8601"), value: "iso", description: t("settings.isoDescription") },
  ];
  const intervalLabel = (seconds: number) => {
    if (seconds === 0) return t("settings.refreshOff");
    if (seconds < 60) return formatMessage(t("settings.seconds"), { count: seconds });
    if (seconds === 60) return t("settings.oneMinute");
    return formatMessage(t("settings.minutes"), { count: seconds / 60 });
  };
  const intervalOptions: SelectProps.Option[] = REFRESH_INTERVALS.map((seconds) => ({ label: intervalLabel(seconds), value: String(seconds) }));
  const pageSizeOptions: SelectProps.Option[] = PAGE_SIZES.map((size) => ({ label: formatMessage(t("settings.rows"), { count: size }), value: String(size) }));

  const find = (options: SelectProps.Option[], selected: string) => options.find((option) => option.value === selected) ?? null;

  return (
    <form onSubmit={(event) => { event.preventDefault(); save(); }}>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink helpId="settings.preferences" />}
            description={t("settings.preferencesDescription")}
            actions={<Button formAction="none" onClick={resetToDefaults}>{t("settings.resetToDefaults")}</Button>}
          >
            {t("settings.preferences")}
          </Header>
        }
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button formAction="none" variant="link" onClick={cancel}>{t("settings.cancel")}</Button>
            <Button variant="primary">{t("settings.saveChanges")}</Button>
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2" description={t("settings.displayDescription")}>{t("settings.display")}</Header>}>
            <SpaceBetween size="l">
              <FormField label={t("settings.theme")} description={t("settings.themeDescription")} stretch>
                <Tiles
                  columns={3}
                  value={value("theme")}
                  onChange={({ detail }) => change("theme", detail.value as ThemeMode)}
                  items={[
                    { value: "light", label: t("settings.light"), description: t("settings.lightDescription") },
                    { value: "dark", label: t("settings.dark"), description: t("settings.darkDescription") },
                    { value: "system", label: t("settings.system"), description: t("settings.systemDescription") },
                  ]}
                />
              </FormField>
              <FormField label={t("settings.density")} description={t("settings.densityDescription")} stretch>
                <Tiles
                  columns={3}
                  value={value("tableDensity")}
                  onChange={({ detail }) => change("tableDensity", detail.value as TableDensity)}
                  items={[
                    { value: "comfortable", label: t("settings.comfortable"), description: t("settings.comfortableDescription") },
                    { value: "compact", label: t("settings.compact"), description: t("settings.compactDescription") },
                  ]}
                />
              </FormField>
              <ColumnLayout columns={2}>
                <FormField label={t("settings.language")} description={t("settings.languageDescription")}>
                  <Select
                    selectedOption={find(languageOptions, value("language"))}
                    options={languageOptions}
                    onChange={({ detail }) => change("language", detail.selectedOption.value as Language)}
                  />
                </FormField>
                <FormField label={t("settings.timestampFormat")} description={t("settings.timestampFormatDescription")}>
                  <Select
                    selectedOption={find(dateFormatOptions, value("dateFormat"))}
                    options={dateFormatOptions}
                    onChange={({ detail }) => change("dateFormat", detail.selectedOption.value as DateFormat)}
                  />
                </FormField>
              </ColumnLayout>
            </SpaceBetween>
          </Container>

          <Container header={<Header variant="h2" description={t("settings.behaviorSectionDescription")}>{t("settings.behaviorSection")}</Header>}>
            <SpaceBetween size="l">
              <ColumnLayout columns={2}>
                <FormField label={t("settings.refreshInterval")} description={t("settings.refreshIntervalDescription")}>
                  <Select
                    selectedOption={find(intervalOptions, String(value("refreshInterval")))}
                    options={intervalOptions}
                    onChange={({ detail }) => change("refreshInterval", Number(detail.selectedOption.value))}
                  />
                </FormField>
                <FormField label={t("settings.pageSize")} description={t("settings.pageSizeDescription")}>
                  <Select
                    selectedOption={find(pageSizeOptions, String(value("pageSize")))}
                    options={pageSizeOptions}
                    onChange={({ detail }) => change("pageSize", Number(detail.selectedOption.value))}
                  />
                </FormField>
              </ColumnLayout>
              <Toggle
                checked={value("confirmPowerActions")}
                description={t("settings.confirmPowerActionsDescription")}
                onChange={({ detail }) => change("confirmPowerActions", detail.checked)}
              >
                {t("settings.confirmPowerActions")}
              </Toggle>
              <Toggle
                checked={value("showVmTags")}
                description={t("settings.showTagsDescription")}
                onChange={({ detail }) => change("showVmTags", detail.checked)}
              >
                {t("settings.showTags")}
              </Toggle>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
