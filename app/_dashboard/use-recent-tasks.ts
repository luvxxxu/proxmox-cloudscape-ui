"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/app/lib/api-client";

export interface RecentTask {
  upid: string;
  node: string;
  type: string;
  id: string;
  user: string;
  status?: string;
  starttime?: number;
  endtime?: number;
}

interface RecentTasksState {
  tasks: RecentTask[];
  loading: boolean;
  error: string | null;
  /** When the list was loaded (milliseconds). Used as "now" for relative timestamps. */
  loadedAt: number;
}

const LIMIT = 5;

function normalize(value: unknown): RecentTask[] {
  if (!Array.isArray(value)) throw new Error("Invalid task list");
  return value
    .filter((task): task is Record<string, unknown> => !!task && typeof task === "object" && typeof (task as { upid?: unknown }).upid === "string")
    .map((task) => ({
      upid: String(task.upid),
      node: typeof task.node === "string" ? task.node : "",
      type: typeof task.type === "string" ? task.type : "",
      id: task.id === undefined || task.id === null ? "" : String(task.id),
      user: typeof task.user === "string" ? task.user : "",
      status: typeof task.status === "string" ? task.status : undefined,
      starttime: typeof task.starttime === "number" ? task.starttime : undefined,
      endtime: typeof task.endtime === "number" ? task.endtime : undefined,
    }))
    .sort((a, b) => (b.starttime ?? 0) - (a.starttime ?? 0))
    .slice(0, LIMIT);
}

/**
 * Latest cluster-wide tasks for the dashboard. Reloads whenever `trigger` changes, so it follows the
 * dashboard's own refresh cycle (manual refresh, polling interval, and finished tasks).
 */
export function useRecentTasks(trigger: unknown): RecentTasksState {
  const [state, setState] = useState<RecentTasksState>({ tasks: [], loading: true, error: null, loadedAt: 0 });
  useEffect(() => {
    if (!trigger) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await apiFetch("/api/proxmox/cluster/tasks", { signal: controller.signal, maxRetries: 1 });
        if (!response.ok) {
          await response.body?.cancel();
          throw new Error(`HTTP ${response.status}`);
        }
        const json = await response.json();
        const tasks = normalize(json?.data);
        if (!controller.signal.aborted) setState({ tasks, loading: false, error: null, loadedAt: Date.now() });
      } catch (failure) {
        if (controller.signal.aborted) return;
        const message = failure instanceof Error ? failure.message : String(failure);
        setState((current) => ({ ...current, loading: false, error: message, loadedAt: Date.now() }));
      }
    })();
    return () => controller.abort();
  }, [trigger]);
  return state;
}
