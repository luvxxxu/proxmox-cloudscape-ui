"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useResourceTaskRefresh } from "@/app/lib/resource-request";
import { isValidVmid } from "@/app/lib/resource-api";
import { formatMessage } from "@/app/components/collection-states";
import { useTranslation } from "@/app/lib/use-translation";
import type { ClusterVmResource, RrdTimeframe, VmConfig, VmDetailData, VmRrdPoint, VmSnapshot, VmStatus, VmTask } from "./types";
import { errorText, fetchProxmox, guestPath } from "./utils";

/**
 * Loads the VM summary (status, RRD metrics, configuration, snapshots, recent tasks) from the node that
 * currently hosts the VM. A newer request aborts an older one so a late response can't replace fresh data.
 */
export function useVmDetail(vmid: string) {
  const { t } = useTranslation();
  const numericVmid = Number(vmid);
  const valid = isValidVmid(vmid);
  const [data, setData] = useState<VmDetailData | null>(null);
  const [loading, setLoading] = useState(valid);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<RrdTimeframe>("hour");
  const [rrdLoading, setRrdLoading] = useState(false);
  const [rrdError, setRrdError] = useState<string | null>(null);
  const detailRequest = useRef<AbortController | null>(null);
  const rrdRequest = useRef<AbortController | null>(null);
  const timeframeRef = useRef<RrdTimeframe>("hour");
  const nodeRef = useRef<string | null>(null);

  const loadVm = useCallback(async () => {
    if (!valid) return;
    detailRequest.current?.abort();
    const controller = new AbortController();
    detailRequest.current = controller;
    const requestedTimeframe = timeframeRef.current;
    try {
      setLoading(true);
      const resources = await fetchProxmox<ClusterVmResource[]>("/api/proxmox/cluster/resources?type=vm", { signal: controller.signal });
      const resource = (resources ?? []).find((item) => item.type === "qemu" && item.vmid === numericVmid && item.node);
      if (!resource?.node) throw new Error(formatMessage(t("vmDetail.notFound"), { vmid: numericVmid }));

      const node = resource.node;
      const [status, rrd, config, snapshots, tasks] = await Promise.all([
        fetchProxmox<VmStatus>(guestPath(node, numericVmid, "/status/current"), { signal: controller.signal }),
        fetchProxmox<VmRrdPoint[]>(guestPath(node, numericVmid, `/rrddata?timeframe=${requestedTimeframe}&cf=AVERAGE`), { signal: controller.signal }),
        fetchProxmox<VmConfig>(guestPath(node, numericVmid, "/config"), { signal: controller.signal }),
        fetchProxmox<VmSnapshot[]>(guestPath(node, numericVmid, "/snapshot"), { signal: controller.signal }),
        fetchProxmox<VmTask[]>(`/api/proxmox/nodes/${encodeURIComponent(node)}/tasks?vmid=${numericVmid}&limit=20`, { signal: controller.signal }),
      ]);

      if (controller.signal.aborted) return;
      nodeRef.current = node;
      setData((current) => ({
        node,
        status: { ...status, name: status.name ?? resource.name },
        // Keep metrics for a timeframe the user selected while this request was in flight.
        rrd: requestedTimeframe === timeframeRef.current || !current ? rrd ?? [] : current.rrd,
        config: config ?? {},
        snapshots: snapshots ?? [],
        tasks: tasks ?? [],
      }));
      setLoadError(null);
    } catch (fetchError) {
      if (controller.signal.aborted) return;
      setLoadError(errorText(fetchError, t("vmDetail.loadErrorTitle")));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [numericVmid, t, valid]);

  useResourceTaskRefresh(loadVm);

  useEffect(() => {
    // Start the external request; its loading state belongs to the request lifecycle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadVm();
    return () => {
      detailRequest.current?.abort();
      rrdRequest.current?.abort();
    };
  }, [loadVm]);

  const changeTimeframe = useCallback(async (next: RrdTimeframe) => {
    timeframeRef.current = next;
    setTimeframe(next);
    const node = nodeRef.current;
    if (!node) return;
    rrdRequest.current?.abort();
    const controller = new AbortController();
    rrdRequest.current = controller;
    try {
      setRrdLoading(true);
      const rrd = await fetchProxmox<VmRrdPoint[]>(guestPath(node, numericVmid, `/rrddata?timeframe=${next}&cf=AVERAGE`), { signal: controller.signal });
      if (controller.signal.aborted) return;
      setData((current) => (current ? { ...current, rrd: rrd ?? [] } : current));
      setRrdError(null);
    } catch (fetchError) {
      if (controller.signal.aborted) return;
      setRrdError(errorText(fetchError, t("vmDetail.monitoring.loadError")));
    } finally {
      if (!controller.signal.aborted) setRrdLoading(false);
    }
  }, [numericVmid, t]);

  return { valid, numericVmid, data, loading, loadError, loadVm, timeframe, changeTimeframe, rrdLoading, rrdError };
}
