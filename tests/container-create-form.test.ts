import { describe, expect, it } from "vitest";
import {
  buildCreateContainerBody,
  INITIAL_FORM,
  STEP_IDS,
  stepHasErrors,
  validateForm,
  type ContainerForm,
} from "@/app/containers/create/_components/container-form";

const valid: ContainerForm = {
  ...INITIAL_FORM,
  hostname: "web-01",
  ctid: "210",
  node: { label: "pve1", value: "pve1" },
  password: "secret1",
  confirmPassword: "secret1",
  template: { label: "debian-13-standard_13.1-2_amd64.tar.zst", value: "local:vztmpl/debian-13-standard_13.1-2_amd64.tar.zst" },
  storage: { label: "local-lvm", value: "local-lvm" },
  bridge: { label: "vmbr0", value: "vmbr0" },
};

describe("create container wizard", () => {
  it("keeps the create request parameters and their order", () => {
    const body = buildCreateContainerBody(valid);
    expect([...body.entries()]).toEqual([
      ["vmid", "210"],
      ["hostname", "web-01"],
      ["cores", "1"],
      ["memory", "512"],
      ["swap", "512"],
      ["ostemplate", "local:vztmpl/debian-13-standard_13.1-2_amd64.tar.zst"],
      ["rootfs", "local-lvm:8"],
      ["net0", "name=eth0,bridge=vmbr0,ip=dhcp,firewall=1"],
      ["password", "secret1"],
      ["onboot", "0"],
      ["unprivileged", "1"],
    ]);
  });

  it("sends static addressing, DNS, nesting, SSH keys, and the pool only when set", () => {
    const body = buildCreateContainerBody({
      ...valid,
      ipMode: "static",
      ipAddress: "192.168.1.100/24",
      gateway: "192.168.1.1",
      dnsServer: "1.1.1.1",
      startOnBoot: true,
      unprivileged: false,
      nesting: true,
      sshKeys: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExample user@host\n",
      pool: { label: "infrastructure", value: "infrastructure" },
    });
    expect(Object.fromEntries(body)).toMatchObject({
      net0: "name=eth0,bridge=vmbr0,ip=192.168.1.100/24,firewall=1,gw=192.168.1.1",
      onboot: "1",
      unprivileged: "0",
      nameserver: "1.1.1.1",
      features: "nesting=1",
      "ssh-public-keys": "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExample user@host",
      pool: "infrastructure",
    });
  });

  it("accepts SSH public keys instead of a password", () => {
    const form = { ...valid, password: "", confirmPassword: "", sshKeys: "ssh-rsa AAAAB3NzaC1yc2E= admin" };
    expect(validateForm(form)).toEqual({});
    expect(buildCreateContainerBody(form).has("password")).toBe(false);
  });

  it("reports errors on the step that owns the field", () => {
    const errors = validateForm({ ...INITIAL_FORM, ctid: "12", memory: "8", ipMode: "static", ipAddress: "10.0.0.5" });
    expect(errors).toMatchObject({
      hostname: "hostnameRequired",
      ctid: "ctidInvalid",
      node: "nodeRequired",
      password: "passwordRequired",
      template: "templateRequired",
      memory: "memoryInvalid",
      ipAddress: "ipInvalid",
    });
    expect(STEP_IDS.filter((step) => stepHasErrors(step, errors))).toEqual(["general", "template", "resources", "network"]);
  });

  it("requires matching passwords of at least five characters", () => {
    expect(validateForm({ ...valid, password: "abc", confirmPassword: "abc" }).password).toBe("passwordTooShort");
    expect(validateForm({ ...valid, confirmPassword: "other" }).confirmPassword).toBe("passwordMismatch");
    expect(validateForm({ ...valid, hostname: "-bad-" }).hostname).toBe("hostnameInvalid");
  });
});
