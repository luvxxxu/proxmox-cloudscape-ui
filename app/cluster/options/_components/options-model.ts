"use client";

import { useMemo } from "react";
import type { SelectProps } from "@cloudscape-design/components/select";
import { useTranslation } from "@/app/lib/use-translation";
import { parsePropertyString } from "@/app/cluster/_shared/api";

export interface ClusterOptions {
  keyboard?: string;
  http_proxy?: string;
  email_from?: string;
  migration?: string;
  migration_type?: string;
  migration_cidr?: string;
  console?: string;
  mac_prefix?: string;
  ha?: string;
  ha_shutdown_policy?: string;
  u2f?: string;
  u2f_appid?: string;
  description?: string;
}

export interface OptionsFormState {
  keyboard: string;
  httpProxy: string;
  emailFrom: string;
  migrationType: string;
  migrationNetwork: string;
  console: string;
  macPrefix: string;
  haShutdownPolicy: string;
  u2fAppId: string;
  description: string;
}

export type OptionsFormErrors = Partial<Record<keyof OptionsFormState, string>>;

export const OPTIONS_PATH = "/api/proxmox/cluster/options";

export const EMPTY_OPTIONS_FORM: OptionsFormState = {
  keyboard: "",
  httpProxy: "",
  emailFrom: "",
  migrationType: "",
  migrationNetwork: "",
  console: "",
  macPrefix: "",
  haShutdownPolicy: "",
  u2fAppId: "",
  description: "",
};

export function buildOptionsForm(options: ClusterOptions): OptionsFormState {
  const migration = parsePropertyString(options.migration);
  const ha = parsePropertyString(options.ha);
  const u2f = parsePropertyString(options.u2f);
  return {
    keyboard: options.keyboard ?? "",
    httpProxy: options.http_proxy ?? "",
    emailFrom: options.email_from ?? "",
    migrationType: options.migration_type ?? migration.type ?? "",
    migrationNetwork: options.migration_cidr ?? migration.network ?? "",
    console: options.console ?? "",
    macPrefix: options.mac_prefix ?? "",
    haShutdownPolicy: options.ha_shutdown_policy ?? ha.shutdown_policy ?? ha["shutdown-policy"] ?? "",
    u2fAppId: options.u2f_appid ?? u2f.appid ?? "",
    description: options.description ?? "",
  };
}

/** Client-side checks that mirror the Proxmox VE formats for these options. */
export function validateOptionsForm(form: OptionsFormState, t: (key: string) => string): OptionsFormErrors {
  const errors: OptionsFormErrors = {};
  const email = form.emailFrom.trim();
  if (email && !/^[^\s@]+@[^\s@]+$/.test(email)) errors.emailFrom = t("cluster.options.emailInvalid");
  const proxy = form.httpProxy.trim();
  if (proxy && !/^http:\/\/\S+$/i.test(proxy)) errors.httpProxy = t("cluster.options.proxyInvalid");
  const mac = form.macPrefix.trim();
  if (mac && !/^[0-9a-f]{2}(?::[0-9a-f]{2}){0,2}:?$/i.test(mac)) errors.macPrefix = t("cluster.options.macPrefixInvalid");
  const network = form.migrationNetwork.trim();
  if (network && !/^[0-9a-f:.]+\/\d{1,3}$/i.test(network)) errors.migrationNetwork = t("cluster.options.cidrInvalid");
  return errors;
}

/** Same request the console has always sent: set values, and delete the options that were cleared. */
export function buildOptionsParams(form: OptionsFormState): URLSearchParams {
  const params = new URLSearchParams();
  const deleteKeys: string[] = [];
  const keyboard = form.keyboard.trim();
  const httpProxy = form.httpProxy.trim();
  const emailFrom = form.emailFrom.trim();
  const migrationType = form.migrationType.trim();
  const migrationNetwork = form.migrationNetwork.trim();
  const consoleValue = form.console.trim();
  const macPrefix = form.macPrefix.trim();
  const haShutdownPolicy = form.haShutdownPolicy.trim();
  const u2fAppId = form.u2fAppId.trim();
  const description = form.description.trim();

  if (keyboard) params.set("keyboard", keyboard); else deleteKeys.push("keyboard");
  if (httpProxy) params.set("http_proxy", httpProxy); else deleteKeys.push("http_proxy");
  if (emailFrom) params.set("email_from", emailFrom); else deleteKeys.push("email_from");
  if (consoleValue) params.set("console", consoleValue); else deleteKeys.push("console");
  if (macPrefix) params.set("mac_prefix", macPrefix); else deleteKeys.push("mac_prefix");
  if (description) params.set("description", description); else deleteKeys.push("description");

  if (migrationType || migrationNetwork) {
    params.set("migration", [migrationType ? `type=${migrationType}` : "", migrationNetwork ? `network=${migrationNetwork}` : ""].filter(Boolean).join(","));
  } else {
    deleteKeys.push("migration");
  }
  if (haShutdownPolicy) params.set("ha", `shutdown_policy=${haShutdownPolicy}`); else deleteKeys.push("ha");
  if (u2fAppId) params.set("u2f", `appid=${u2fAppId}`); else deleteKeys.push("u2f");
  if (deleteKeys.length > 0) params.set("delete", deleteKeys.join(","));
  return params;
}

export function useOptionChoices() {
  const { t } = useTranslation();
  return useMemo(() => {
    const keyboard: SelectProps.Option[] = [
      { label: t("cluster.options.keyboardEnUs"), value: "en-us" },
      { label: t("cluster.options.keyboardDe"), value: "de" },
      { label: t("cluster.options.keyboardEs"), value: "es" },
      { label: t("cluster.options.keyboardFr"), value: "fr" },
      { label: t("cluster.options.keyboardIt"), value: "it" },
      { label: t("cluster.options.keyboardJa"), value: "ja" },
      { label: t("cluster.options.keyboardKo"), value: "ko" },
      { label: t("cluster.options.keyboardNo"), value: "no" },
      { label: t("cluster.options.keyboardPt"), value: "pt" },
      { label: t("cluster.options.keyboardRu"), value: "ru" },
      { label: t("cluster.options.keyboardSv"), value: "sv" },
    ];
    const migrationType: SelectProps.Option[] = [
      { label: t("cluster.options.migrationSecure"), value: "secure", description: t("cluster.options.migrationSecureDescription") },
      { label: t("cluster.options.migrationInsecure"), value: "insecure", description: t("cluster.options.migrationInsecureDescription") },
    ];
    const consoleViewer: SelectProps.Option[] = [
      { label: t("cluster.options.consoleHtml5"), value: "html5" },
      { label: t("cluster.options.consoleXtermjs"), value: "xtermjs" },
      { label: t("cluster.options.consoleSpice"), value: "spice" },
      { label: t("cluster.options.consoleVv"), value: "vv" },
    ];
    const haPolicy: SelectProps.Option[] = [
      { label: t("cluster.options.haPolicyConditional"), value: "conditional" },
      { label: t("cluster.options.haPolicyFreeze"), value: "freeze" },
      { label: t("cluster.options.haPolicyFailover"), value: "failover" },
      { label: t("cluster.options.haPolicyMigrate"), value: "migrate" },
    ];
    return { keyboard, migrationType, consoleViewer, haPolicy };
  }, [t]);
}

export function optionLabel(options: readonly SelectProps.Option[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value;
}
