import type { SelectProps } from "@cloudscape-design/components/select";
import { isIntegerInRange, isValidVmid } from "@/app/lib/resource-api";

/** Everything the create container wizard collects. */
export interface ContainerForm {
  hostname: string;
  ctid: string;
  unprivileged: boolean;
  node: SelectProps.Option | null;
  pool: SelectProps.Option | null;
  password: string;
  confirmPassword: string;
  sshKeys: string;
  template: SelectProps.Option | null;
  storage: SelectProps.Option | null;
  diskSize: string;
  cores: string;
  memory: string;
  swap: string;
  bridge: SelectProps.Option | null;
  ipMode: "dhcp" | "static";
  ipAddress: string;
  gateway: string;
  dnsServer: string;
  startOnBoot: boolean;
  nesting: boolean;
}

export const INITIAL_FORM: ContainerForm = {
  hostname: "",
  ctid: "",
  unprivileged: true,
  node: null,
  pool: null,
  password: "",
  confirmPassword: "",
  sshKeys: "",
  template: null,
  storage: null,
  diskSize: "8",
  cores: "1",
  memory: "512",
  swap: "512",
  bridge: null,
  ipMode: "dhcp",
  ipAddress: "",
  gateway: "",
  dnsServer: "",
  startOnBoot: false,
  nesting: false,
};

/** Wizard steps in order. The review step is last and has no fields. */
export const STEP_IDS = ["general", "template", "resources", "network", "additional", "review"] as const;
export type StepId = (typeof STEP_IDS)[number];

export type FieldName = keyof ContainerForm;
/** Field errors as translation keys (containers.wizard.errors.*). */
export type FormErrors = Partial<Record<FieldName, string>>;

export const STEP_FIELDS: Record<StepId, readonly FieldName[]> = {
  general: ["hostname", "ctid", "unprivileged", "node", "pool", "password", "confirmPassword", "sshKeys"],
  template: ["template"],
  resources: ["storage", "diskSize", "cores", "memory", "swap"],
  network: ["bridge", "ipMode", "ipAddress", "gateway"],
  additional: ["dnsServer", "startOnBoot", "nesting"],
  review: [],
};

const HOSTNAME = /^(?=.{1,255}$)[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)*$/;
const SSH_KEY = /(^|\s)(ssh-(rsa|dss|ed25519)|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-nistp256@openssh\.com)\s+[A-Za-z0-9+/]+={0,3}(\s|$)/;

function isIpv4(value: string) {
  const parts = value.split(".");
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

export function isIpv4Cidr(value: string) {
  const [address, prefix, ...rest] = value.trim().split("/");
  return rest.length === 0 && isIpv4(address ?? "") && /^\d{1,2}$/.test(prefix ?? "") && Number(prefix) <= 32;
}

export function sshKeyLines(value: string) {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

/** Validate every field. Returns translation keys for the fields that need attention. */
export function validateForm(form: ContainerForm): FormErrors {
  const errors: FormErrors = {};
  const hostname = form.hostname.trim();
  if (!hostname) errors.hostname = "hostnameRequired";
  else if (!HOSTNAME.test(hostname)) errors.hostname = "hostnameInvalid";
  if (!isValidVmid(form.ctid)) errors.ctid = "ctidInvalid";
  if (!form.node?.value) errors.node = "nodeRequired";
  const keys = sshKeyLines(form.sshKeys);
  if (keys.some((line) => !SSH_KEY.test(line))) errors.sshKeys = "sshKeysInvalid";
  if (!form.password && !keys.length) errors.password = "passwordRequired";
  else if (form.password && form.password.length < 5) errors.password = "passwordTooShort";
  if (form.password && form.confirmPassword !== form.password) errors.confirmPassword = "passwordMismatch";
  if (!form.template?.value) errors.template = "templateRequired";
  if (!form.storage?.value) errors.storage = "storageRequired";
  if (!form.diskSize.trim() || !Number.isFinite(Number(form.diskSize)) || Number(form.diskSize) <= 0) errors.diskSize = "diskSizeInvalid";
  if (!isIntegerInRange(form.cores, 1)) errors.cores = "coresInvalid";
  if (!isIntegerInRange(form.memory, 16)) errors.memory = "memoryInvalid";
  if (!isIntegerInRange(form.swap, 0)) errors.swap = "swapInvalid";
  if (!form.bridge?.value) errors.bridge = "bridgeRequired";
  if (form.ipMode === "static") {
    if (!form.ipAddress.trim()) errors.ipAddress = "ipRequired";
    else if (!isIpv4Cidr(form.ipAddress)) errors.ipAddress = "ipInvalid";
    if (form.gateway.trim() && !isIpv4(form.gateway.trim())) errors.gateway = "gatewayInvalid";
  }
  return errors;
}

export function stepHasErrors(step: StepId, errors: FormErrors) {
  return STEP_FIELDS[step].some((field) => errors[field]);
}

/**
 * The POST /nodes/{node}/lxc body. Parameters and their order match the previous form; the password is
 * left out only when SSH public keys replace it, and the pool and SSH keys are sent only when set.
 */
export function buildCreateContainerBody(form: ContainerForm): URLSearchParams {
  const ipValue = form.ipMode === "static" ? form.ipAddress.trim() : "dhcp";
  const net0Parts = ["name=eth0", `bridge=${form.bridge?.value ?? ""}`, `ip=${ipValue}`, "firewall=1"];
  if (form.ipMode === "static" && form.gateway.trim()) net0Parts.push(`gw=${form.gateway.trim()}`);

  const body = new URLSearchParams({
    vmid: form.ctid.trim(),
    hostname: form.hostname.trim(),
    cores: form.cores.trim(),
    memory: form.memory.trim(),
    swap: form.swap.trim(),
    ostemplate: form.template?.value ?? "",
    rootfs: `${form.storage?.value ?? ""}:${form.diskSize.trim()}`,
    net0: net0Parts.join(","),
  });
  if (form.password) body.set("password", form.password);
  body.set("onboot", form.startOnBoot ? "1" : "0");
  body.set("unprivileged", form.unprivileged ? "1" : "0");
  if (form.dnsServer.trim()) body.set("nameserver", form.dnsServer.trim());
  if (form.nesting) body.set("features", "nesting=1");
  const keys = sshKeyLines(form.sshKeys);
  if (keys.length) body.set("ssh-public-keys", keys.join("\n"));
  if (form.pool?.value) body.set("pool", form.pool.value);
  return body;
}
