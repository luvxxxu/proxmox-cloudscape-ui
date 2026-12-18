import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import createWrapper from "@cloudscape-design/components/test-utils/dom";
import ContainersPage from "@/app/containers/page";
import CreateContainerPage from "@/app/containers/create/page";

const requests = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
vi.mock("@/app/lib/use-translation", () => ({ useTranslation: () => ({ t: translate, language: "en" }) }));
function translate(key: string) { return key; }
vi.mock("@/app/lib/resource-request", () => ({ requestResource: requests, useResourceTaskRefresh: () => {} }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const containers = [
  { type: "lxc", vmid: 200, name: "pihole", status: "running", node: "pve1", cpu: 0.2, mem: 1, maxmem: 2, disk: 1, maxdisk: 2, uptime: 90000, tags: "prod;dns" },
  { type: "lxc", vmid: 204, name: "dev-sandbox", status: "stopped", node: "pve3", maxmem: 2, maxdisk: 2 },
  { type: "qemu", vmid: 100, name: "vm", status: "running", node: "pve1" },
];

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  requests.mockReset();
  push.mockReset();
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("container list", () => {
  it("lists only containers and enables actions that fit the selection", async () => {
    requests.mockImplementation(async (url: string) => {
      if (url.includes("/cluster/resources")) return containers;
      if (url.endsWith("/interfaces")) return [{ name: "lo", inet: "127.0.0.1/8" }, { name: "eth0", inet: "10.0.0.200/24" }];
      throw new Error(`Unexpected request: ${url}`);
    });
    const { container } = render(<ContainersPage />);
    expect(await screen.findByText("pihole")).toBeInTheDocument();
    expect(screen.queryByText("vm")).toBeNull();
    expect(await screen.findByText("10.0.0.200")).toBeInTheDocument();
    const wrapper = createWrapper(container);
    const table = wrapper.findTable()!;
    const connect = screen.getByRole("button", { name: "containers.list.connect" });
    expect(connect).toBeDisabled();

    act(() => table.findRowSelectionArea(1)!.click());
    expect(connect).toBeEnabled();
    fireEvent.click(connect);
    expect(push).toHaveBeenCalledWith("/containers/200/console");

    const [powerActions, resourceActions] = wrapper.findAllButtonDropdowns();
    act(() => powerActions.openDropdown());
    expect(powerActions.findItemById("start", { disabled: true })).not.toBeNull();
    expect(powerActions.findItemById("shutdown", { disabled: false })).not.toBeNull();
    act(() => resourceActions.openDropdown());
    expect(resourceActions.findItemById("delete", { disabled: true })).not.toBeNull();
    expect(resourceActions.findItemById("clone", { disabled: false })).not.toBeNull();
  });

  it("deletes a stopped container after typed confirmation", async () => {
    requests.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes("/cluster/resources")) return containers;
      if (url.endsWith("/interfaces")) return [];
      if (init?.method === "DELETE") return "UPID:pve3:1:2:3:vzdestroy:204:root@pam:";
      throw new Error(`Unexpected request: ${url}`);
    });
    const { container } = render(<ContainersPage />);
    expect(await screen.findByText("dev-sandbox")).toBeInTheDocument();
    const wrapper = createWrapper(container);
    act(() => wrapper.findTable()!.findRowSelectionArea(2)!.click());
    const [, resourceActions] = wrapper.findAllButtonDropdowns();
    act(() => resourceActions.openDropdown());
    act(() => resourceActions.findItemById("delete")!.click());

    const modal = createWrapper().findAllModals().find((item) => item.isVisible())!;
    expect(modal.findHeader().getElement()).toHaveTextContent("containers.list.deleteModal.headerOne");
    const confirm = modal.findFooter()!.findAllButtons().find((button) => button.getElement().textContent === "common.delete")!;
    expect(confirm.getElement()).toBeDisabled();
    act(() => modal.findContent().findInput()!.setInputValue("common.confirmPhrase"));
    expect(confirm.getElement()).toBeEnabled();
    act(() => confirm.click());
    await waitFor(() => expect(requests).toHaveBeenCalledWith("/api/proxmox/nodes/pve3/lxc/204", { method: "DELETE" }));
  });
});

describe("create container wizard", () => {
  it("validates the step on Next without disabling the button", async () => {
    requests.mockImplementation(async (url: string) => {
      if (url.endsWith("/nodes")) return [{ node: "pve1", status: "online" }, { node: "pve2", status: "offline" }];
      if (url.endsWith("/cluster/nextid")) return 210;
      if (url.endsWith("/pools")) return [{ poolid: "infrastructure" }];
      throw new Error(`Unexpected request: ${url}`);
    });
    const { container } = render(<CreateContainerPage />);
    const wizard = createWrapper(container).findWizard()!;
    await waitFor(() => expect(container.querySelector<HTMLInputElement>('input[type="number"]')?.value).toBe("210"));
    const next = wizard.findPrimaryButton();
    expect(next.getElement()).toBeEnabled();
    act(() => next.click());
    expect(await screen.findByText("containers.wizard.errors.hostnameRequired")).toBeInTheDocument();
    expect(screen.getByText("containers.wizard.errors.nodeRequired")).toBeInTheDocument();
    expect(screen.getByText("containers.wizard.errors.passwordRequired")).toBeInTheDocument();
    expect(wizard.findHeader()!.getElement()).toHaveTextContent("containers.wizard.steps.general");
  });
});
