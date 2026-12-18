"use client";

import StatusIndicator, { type StatusIndicatorProps } from "@cloudscape-design/components/status-indicator";
import { EMPTY_VALUE } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";

const STATES: Record<string, [StatusIndicatorProps.Type, string]> = {
  active: ["success", "nodeDetail.subscriptionState.active"],
  new: ["pending", "nodeDetail.subscriptionState.new"],
  notfound: ["stopped", "nodeDetail.subscriptionState.notfound"],
  expired: ["warning", "nodeDetail.subscriptionState.expired"],
  invalid: ["error", "nodeDetail.subscriptionState.invalid"],
  suspended: ["warning", "nodeDetail.subscriptionState.suspended"],
};

/** Proxmox VE subscription status (active, notfound, expired, invalid, ...). */
export function SubscriptionStatus({ status }: { status?: string }) {
  const { t } = useTranslation();
  if (!status) return <>{EMPTY_VALUE}</>;
  const match = STATES[status.toLowerCase()];
  return <StatusIndicator type={match?.[0] ?? "info"}>{match ? t(match[1]) : status}</StatusIndicator>;
}
