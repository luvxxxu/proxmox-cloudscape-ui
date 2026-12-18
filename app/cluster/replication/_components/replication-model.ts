"use client";

import { isFlagSet } from "@/app/cluster/_shared/api";

export interface ReplicationJob {
  id: string;
  guest?: number | string;
  type?: string;
  vmtype?: string;
  source?: string;
  target?: string;
  schedule?: string;
  rate?: number | string;
  comment?: string;
  disable?: number | boolean;
  duration?: number;
  last_sync?: number;
  next_sync?: number;
  fail_count?: number;
  error?: string;
  status?: string;
  state?: string;
  pid?: number;
}

export interface ReplicationFormState {
  guest: string;
  target: string;
  schedule: string;
  rate: string;
  comment: string;
  type: string;
}

export const EMPTY_REPLICATION_FORM: ReplicationFormState = {
  guest: "",
  target: "",
  schedule: "*/15",
  rate: "",
  comment: "",
  type: "local",
};

export function buildReplicationForm(job: ReplicationJob): ReplicationFormState {
  return {
    guest: String(job.guest ?? job.id.split("-")[0]),
    target: job.target ?? "",
    schedule: job.schedule ?? "*/15",
    rate: job.rate !== undefined ? String(job.rate) : "",
    comment: job.comment ?? "",
    type: job.type ?? "local",
  };
}

export function isJobDisabled(job: ReplicationJob) {
  return isFlagSet(job.disable);
}

export type ReplicationState = "disabled" | "syncing" | "failed" | "ok" | "pending";

/** One state per job, in order of what needs attention: disabled, running, failing, healthy, never synced. */
export function replicationState(job: ReplicationJob): ReplicationState {
  if (isJobDisabled(job)) return "disabled";
  if (job.pid || (job.status ?? job.state ?? "").toLowerCase().includes("sync")) return "syncing";
  if (job.error || (job.fail_count ?? 0) > 0) return "failed";
  if (job.last_sync) return "ok";
  return "pending";
}
