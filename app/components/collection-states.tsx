"use client";

import type { ReactNode } from "react";
import Box from "@cloudscape-design/components/box";
import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { useTranslation } from "@/app/lib/use-translation";

/**
 * Cloudscape empty state for tables and cards: a bold title, an optional description, and
 * an optional secondary action (for example "Create VM"). Pass it to the `empty` slot when the
 * collection has no items at all.
 */
export function EmptyState({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <Box margin={{ vertical: "xs" }} textAlign="center" color="inherit">
      <SpaceBetween size="m">
        <div>
          <Box variant="strong" color="inherit">{title}</Box>
          {description && <Box variant="p" color="inherit">{description}</Box>}
        </div>
        {action}
      </SpaceBetween>
    </Box>
  );
}

/** Zero results state: "No matches" with a "Clear filter" button. Use when filtering hides every item. */
export function NoMatchState({ onClearFilter, description }: { onClearFilter: () => void; description?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t("common.noMatches")}
      description={description ?? t("common.noMatchesDescription")}
      action={<Button onClick={onClearFilter}>{t("common.clearFilter")}</Button>}
    />
  );
}

/** Empty value placeholder for tables and key-value pairs. */
export const EMPTY_VALUE = "-";

/** Render a value or the Cloudscape empty value placeholder ("-") when it is missing. */
export function valueOrDash(value: ReactNode): ReactNode {
  return value === null || value === undefined || value === "" ? EMPTY_VALUE : value;
}

/** Replace {name} placeholders in a translated string. */
export function formatMessage(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
