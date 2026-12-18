import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { translations } from "@/app/lib/translations";
import createWrapper from "@cloudscape-design/components/test-utils/dom";
import PermissionsIndexPage from "@/app/permissions/page";
import UsersPage from "@/app/permissions/users/page";
import RolesPage from "@/app/permissions/roles/page";
import AclPage from "@/app/permissions/acl/page";
import RealmsPage from "@/app/permissions/realms/page";

vi.mock("@/app/lib/use-translation", () => ({ useTranslation: () => ({ language: "en", t: translate }) }));
function translate(key: string): string {
  let value: unknown = translations.en;
  for (const part of key.split(".")) value = value && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined;
  return typeof value === "string" ? value : key;
}
const { redirectMock, pushMock, addSuccess, addError } = vi.hoisted(() => ({ redirectMock: vi.fn(), pushMock: vi.fn(), addSuccess: vi.fn(), addError: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  useRouter: () => ({ push: pushMock, replace: pushMock, back: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/permissions/users",
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/components/notifications", () => ({ useNotifications: () => ({ notifications: [], addSuccess, addError, addInfo: vi.fn(), trackTask: vi.fn() }) }));

const fetchMock = vi.fn();
const users = [
  { userid: "operator@pve", groups: "operators", email: "operator@example.com", tokens: [{ tokenid: "backup", privsep: 1 }], enable: 1 },
  { userid: "root@pam", enable: 1, comment: "Built-in superuser" },
];
const realms = [{ realm: "pve", type: "pve" }, { realm: "company", type: "ldap" }];
const replies: Record<string, unknown> = {
  "/api/proxmox/access/users?full=1": users,
  "/api/proxmox/access/groups": [{ groupid: "operators", users: "operator@pve" }],
  "/api/proxmox/access/roles": [{ roleid: "Administrator", privs: "VM.Audit VM.Console Sys.Audit", special: 1 }, { roleid: "Reader", privs: "VM.Audit" }],
  "/api/proxmox/access/acl": [],
  "/api/proxmox/access/domains": realms,
  "/api/proxmox/access/domains/company": { realm: "company", type: "ldap", server1: "ldap.example.com", base_dn: "dc=example,dc=com", user_attr: "uid", mode: "ldap+starttls", verify: 1, tfa: "type=oath,digits=8,step=60", digest: "digest-before" },
};

let consoleError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  consoleError = vi.spyOn(console, "error");
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  window.localStorage.clear();
  fetchMock.mockReset();
  redirectMock.mockReset();
  addSuccess.mockReset();
  addError.mockReset();
  fetchMock.mockImplementation(async (url: string, init?: RequestInit) => new Response(JSON.stringify({ data: init?.method && init.method !== "GET" ? null : replies[url] ?? [] })));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  try {
    // Empty string conditional children create unkeyed Cloudscape spacing wrappers.
    expect(consoleError.mock.calls.filter(([message]: unknown[]) => String(message).includes('unique "key"'))).toEqual([]);
  } finally {
    consoleError.mockRestore();
  }
});

/** The open modal. Closed Cloudscape modals stay in the DOM, so pick the visible one. */
function modal(): HTMLElement {
  const visible = createWrapper().findAllModals().filter((wrapper) => wrapper.isVisible());
  expect(visible).toHaveLength(1);
  return visible[0].getElement();
}
function mutation(method: string) { return fetchMock.mock.calls.find((call) => call[1]?.method === method); }
function selectRow(name: string) {
  const table = createWrapper().findTable()!;
  const rows = table.findRows();
  const index = rows.findIndex((row) => row.getElement().textContent?.includes(name));
  expect(index).toBeGreaterThanOrEqual(0);
  fireEvent.click(table.findRowSelectionArea(index + 1)!.getElement());
}
function openActions() {
  const dropdown = createWrapper().findButtonDropdown()!;
  if (!dropdown.findOpenDropdown()) dropdown.openDropdown();
  return dropdown;
}
function actionItem(id: string) { return openActions().findItemById(id)!; }
function isActionDisabled(id: string) { return openActions().findItemById(id, { disabled: true }) !== null; }

describe("access management routes", () => {
  it("redirects the access control root to the users list", () => {
    PermissionsIndexPage();
    expect(redirectMock).toHaveBeenCalledWith("/permissions/users");
  });
});

describe("access management workflows", () => {
  it("preserves group membership when editing a profile and does not send a password to users PUT", async () => {
    render(<UsersPage />);
    await screen.findByText("operator@pve");
    selectRow("operator@pve");
    actionItem("edit").click();
    const dialog = modal();
    fireEvent.change(within(dialog).getByLabelText(/^Email/), { target: { value: "new@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mutation("PUT")).toBeDefined());
    const [url, options] = mutation("PUT")!;
    expect(url).toBe("/api/proxmox/access/users/operator%40pve");
    const body = new URLSearchParams(options.body);
    expect(body.get("groups")).toBe("operators");
    expect(body.get("email")).toBe("new@example.com");
    expect(body.has("password")).toBe(false);
    expect(body.has("userid")).toBe(false);
    await waitFor(() => expect(addSuccess).toHaveBeenCalled());
  });

  it("creates an external-realm user without requiring an initial password", async () => {
    render(<UsersPage />);
    await screen.findByText("operator@pve");
    fireEvent.click(screen.getByRole("button", { name: "Create user" }));
    const dialog = modal();
    fireEvent.change(within(dialog).getByLabelText("User ID"), { target: { value: "alice@company" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create user" }));
    await waitFor(() => expect(mutation("POST")).toBeDefined());
    const [url, options] = mutation("POST")!;
    expect(url).toBe("/api/proxmox/access/users");
    expect(new URLSearchParams(options.body).get("userid")).toBe("alice@company");
    expect(new URLSearchParams(options.body).has("password")).toBe(false);
  });

  it("rejects an initial password for an external-realm user before calling the API", async () => {
    render(<UsersPage />);
    await screen.findByText("operator@pve");
    fireEvent.click(screen.getByRole("button", { name: "Create user" }));
    const dialog = modal();
    fireEvent.change(within(dialog).getByLabelText("User ID"), { target: { value: "alice@company" } });
    fireEvent.change(within(dialog).getByLabelText(/^Password/), { target: { value: "long-enough-password" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create user" }));
    expect(await within(dialog).findByText(/identity provider manages passwords/)).toBeInTheDocument();
    expect(mutation("POST")).toBeUndefined();
  });

  it("never offers deletion of the root@pam superuser and requires typed confirmation for other users", async () => {
    render(<UsersPage />);
    await screen.findByText("root@pam");
    selectRow("root@pam");
    expect(isActionDisabled("delete")).toBe(true);
    actionItem("delete").click();
    expect(createWrapper().findAllModals().filter((wrapper) => wrapper.isVisible())).toHaveLength(0);

    selectRow("operator@pve");
    actionItem("delete").click();
    const dialog = modal();
    const confirm = within(dialog).getByRole("button", { name: "Delete" });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByPlaceholderText("confirm"), { target: { value: "confirm" } });
    fireEvent.click(confirm);
    await waitFor(() => expect(mutation("DELETE")).toBeDefined());
    expect(mutation("DELETE")![0]).toBe("/api/proxmox/access/users/operator%40pve");
  });

  it("creates a role using server-reported privilege choices", async () => {
    render(<RolesPage />);
    await screen.findByText("Administrator");
    fireEvent.click(screen.getByRole("button", { name: "Create role" }));
    const dialog = modal();
    fireEvent.change(within(dialog).getByLabelText("Role ID"), { target: { value: "GuestReader" } });
    const privileges = createWrapper(dialog).findMultiselect()!;
    privileges.openDropdown();
    privileges.selectOptionByValue("VM.Audit");
    fireEvent.click(within(dialog).getByRole("button", { name: "Create role" }));
    await waitFor(() => expect(mutation("POST")).toBeDefined());
    const [url, options] = mutation("POST")!;
    expect(url).toBe("/api/proxmox/access/roles");
    const params = new URLSearchParams(options.body);
    expect(params.get("roleid")).toBe("GuestReader");
    expect(params.get("privs")).toBe("VM.Audit");
  });

  it("keeps built-in roles read-only", async () => {
    render(<RolesPage />);
    await screen.findByText("Administrator");
    selectRow("Administrator");
    expect(isActionDisabled("edit")).toBe(true);
    expect(isActionDisabled("delete")).toBe(true);
  });

  it("keeps usable user data when ACL listing is forbidden", async () => {
    fetchMock.mockImplementation(async (url: string) => url.endsWith("/acl") ? new Response('{"message":"Permission check failed"}', { status: 403 }) : new Response(JSON.stringify({ data: replies[url] ?? [] })));
    render(<AclPage />);
    expect(await screen.findByText(/Permissions: Permission check failed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add permission" }));
    const subject = createWrapper(modal()).findAllSelects()[0];
    subject.openDropdown();
    expect(subject.findDropdown().findOptionByValue("operator@pve")).not.toBeNull();
    expect(fetchMock.mock.calls.filter(([url]) => /roles\//.test(url))).toHaveLength(0);
  });

  it("loads complete realm settings and retains security parameters while omitting an empty port", async () => {
    render(<RealmsPage />);
    await screen.findByText("company");
    selectRow("company");
    actionItem("edit").click();
    await waitFor(() => expect(screen.getByDisplayValue("ldap.example.com")).toBeInTheDocument());
    fireEvent.click(within(modal()).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mutation("PUT")).toBeDefined());
    const [url, options] = mutation("PUT")!;
    expect(url).toBe("/api/proxmox/access/domains/company");
    const params = new URLSearchParams(options.body);
    expect(params.get("tfa")).toBe("type=oath,digits=8,step=60");
    expect(params.get("mode")).toBe("ldap+starttls");
    expect(params.get("verify")).toBe("1");
    expect(params.get("digest")).toBe("digest-before");
    expect(params.has("port")).toBe(false);
    expect(params.has("secure")).toBe(false);
  });

  it("never deletes the built-in authentication realms", async () => {
    render(<RealmsPage />);
    await screen.findByText("company");
    selectRow("pve");
    expect(isActionDisabled("delete")).toBe(true);
    selectRow("company");
    expect(isActionDisabled("delete")).toBe(false);
  });
});
