"use client";

import { ResourceStatus } from "@/app/components/resource-status";
import { EMPTY_VALUE } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";
import { accountState, isTfaLocked, type PveUser, type UserTfaSummary } from "./access-model";

/**
 * Access states mapped onto the console's status vocabulary:
 * success = active, stopped = inactive, warning = needs attention, error = can't be used.
 */
const STATUS_FOR = { success: "active", stopped: "inactive", warning: "paused", error: "unavailable" } as const;

function AccessStatus({ type, label }: { type: keyof typeof STATUS_FOR; label: string }) {
  return <ResourceStatus kind="generic" status={STATUS_FOR[type]} label={label} />;
}

/** Account status: enabled, disabled, or expired (enabled, but past its expiration date). */
export function AccountStatus({ user }: { user: PveUser }) {
  const { t } = useTranslation();
  const state = accountState(user);
  if (state === "disabled") return <AccessStatus type="stopped" label={t("permissions.common.disabled")} />;
  if (state === "expired") return <AccessStatus type="error" label={t("permissions.common.expired")} />;
  return <AccessStatus type="success" label={t("permissions.common.enabled")} />;
}

/** Two-factor authentication status of a user. Shows "-" when the factor list isn't available. */
export function TfaStatus({ user, summary, known }: { user: PveUser; summary?: UserTfaSummary; known: boolean }) {
  const { t } = useTranslation();
  if (isTfaLocked(user) || isTfaLocked(summary)) return <AccessStatus type="warning" label={t("permissions.common.tfaLocked")} />;
  if (!known) return <>{EMPTY_VALUE}</>;
  const count = summary?.entries?.length ?? 0;
  return count > 0
    ? <AccessStatus type="success" label={t("permissions.common.tfaConfigured")} />
    : <AccessStatus type="stopped" label={t("permissions.common.tfaNotConfigured")} />;
}

export function BooleanStatus({ value, trueLabel, falseLabel }: { value: boolean; trueLabel: string; falseLabel: string }) {
  return value ? <AccessStatus type="success" label={trueLabel} /> : <AccessStatus type="stopped" label={falseLabel} />;
}
