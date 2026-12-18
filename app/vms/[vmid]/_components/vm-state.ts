import type { VmDetailData } from "./types";
import { isEnabled } from "./utils";

export interface GuestState {
  /** The QEMU process exists (running or paused). */
  active: boolean;
  running: boolean;
  paused: boolean;
  stopped: boolean;
  template: boolean;
  protected: boolean;
  /** Status value for ResourceStatus: paused guests report status "running" with qmpstatus "paused". */
  displayStatus: string;
}

export function guestState(data: VmDetailData): GuestState {
  const status = data.status.status;
  const qmp = data.status.qmpstatus ?? status;
  const active = status === "running" || status === "paused";
  const paused = active && (status === "paused" || qmp === "paused" || qmp === "suspended");
  return {
    active,
    running: active && !paused,
    paused,
    stopped: status === "stopped",
    template: isEnabled(data.config.template) || isEnabled(data.status.template),
    protected: isEnabled(data.config.protection),
    displayStatus: paused ? "paused" : status,
  };
}
