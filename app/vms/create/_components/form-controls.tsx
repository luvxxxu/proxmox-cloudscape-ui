"use client";

import type { ReactNode } from "react";
import Select, { type SelectProps } from "@cloudscape-design/components/select";
import type { FormOption } from "./vm-form";

export type Translate = (key: string) => string;

export function optionLabel(option: FormOption, t: Translate): string {
  return option.labelKey ? t(option.labelKey) : option.label ?? option.value;
}

export function toSelectOptions(options: readonly FormOption[], t: Translate): SelectProps.Option[] {
  return options.map((option) => ({ value: option.value, label: optionLabel(option, t) }));
}

/** Label of the option with the given value, for the review page. */
export function labelFor(options: readonly FormOption[], value: string, t: Translate): string {
  const match = options.find((option) => option.value === value);
  return match ? optionLabel(match, t) : value;
}

/** Field label with the Cloudscape "- optional" suffix. */
export function OptionalLabel({ children, t }: { children: ReactNode; t: Translate }) {
  return <span>{children} <i>{t("vms.create.optional")}</i></span>;
}

/** Select bound to a string value from a fixed option list. */
export function OptionSelect({ options, value, onChange, t, disabled, ariaLabel }: {
  options: readonly FormOption[];
  value: string;
  onChange: (value: string) => void;
  t: Translate;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const selectOptions = toSelectOptions(options, t);
  return (
    <Select
      selectedOption={selectOptions.find((option) => option.value === value) ?? null}
      onChange={({ detail }) => onChange(String(detail.selectedOption.value ?? ""))}
      options={selectOptions}
      disabled={disabled}
      ariaLabel={ariaLabel}
    />
  );
}
