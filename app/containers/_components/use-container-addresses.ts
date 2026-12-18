"use client";

import { useEffect, useState } from "react";
import { requestResource } from "@/app/lib/resource-request";
import { isRunning, type PveContainer } from "./container-table";

interface LxcInterface {
  name?: string;
  inet?: string;
}

/** First IPv4 address (without prefix length) that isn't a loopback address. */
export function firstIpv4(interfaces: readonly LxcInterface[] | null | undefined): string | undefined {
  for (const entry of interfaces ?? []) {
    if (entry.name === "lo" || !entry.inet) continue;
    const address = entry.inet.split("/")[0]?.trim();
    if (address && !address.startsWith("127.")) return address;
  }
  return undefined;
}

/**
 * IPv4 addresses that running containers report through /lxc/{vmid}/interfaces. Requests run only while
 * the IP address column is visible, at most six at a time, and failures leave the cell empty.
 */
export function useContainerAddresses(containers: readonly PveContainer[], enabled: boolean): Readonly<Record<number, string>> {
  const [addresses, setAddresses] = useState<Record<number, string>>({});
  const targetKey = enabled
    ? containers.filter(isRunning).map((container) => `${container.node}/${container.vmid}`).join(",")
    : "";

  useEffect(() => {
    if (!targetKey) return;
    const controller = new AbortController();
    const targets = targetKey.split(",").map((entry) => {
      const [node, vmid] = entry.split("/");
      return { node, vmid: Number(vmid) };
    });
    const run = async () => {
      const result: Record<number, string> = {};
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(6, targets.length) }, async () => {
        while (next < targets.length && !controller.signal.aborted) {
          const target = targets[next++];
          try {
            const interfaces = await requestResource<LxcInterface[]>(
              `/api/proxmox/nodes/${encodeURIComponent(target.node)}/lxc/${target.vmid}/interfaces`,
              { signal: controller.signal },
            );
            const address = firstIpv4(interfaces);
            if (address) result[target.vmid] = address;
          } catch {
            // The container may not report interfaces (no permission, or it just stopped).
          }
        }
      }));
      if (!controller.signal.aborted) setAddresses(result);
    };
    void run();
    return () => controller.abort();
  }, [targetKey]);

  return targetKey ? addresses : {};
}
