import { isIntegerInRange, isValidVmid } from "@/app/lib/resource-api";

/**
 * Form model for the create VM wizard. Select values are stored as their API values; options carry
 * either a fixed technical label or a translation key.
 */
export interface VmCreateForm {
  name: string;
  node: string;
  vmid: string;
  osType: string;
  iso: string;
  bios: string;
  machine: string;
  scsihw: string;
  efiDisk: boolean;
  tpm: boolean;
  vga: string;
  cores: string;
  sockets: string;
  cpuType: string;
  numa: boolean;
  cpuFlags: Record<CpuFlag, boolean>;
  memory: string;
  balloon: boolean;
  minMemory: string;
  hugepages: string;
  diskSize: string;
  storage: string;
  diskFormat: string;
  diskCache: string;
  ioThread: boolean;
  discard: boolean;
  ssd: boolean;
  bridge: string;
  netModel: string;
  vlanTag: string;
  macAddress: string;
  firewall: boolean;
  mtu: string;
  multiqueue: string;
  startOnBoot: boolean;
  bootOrder: string;
  agent: boolean;
  agentFstrim: boolean;
  agentType: string;
  hotplug: string;
  tablet: boolean;
  localTime: boolean;
  protection: boolean;
  tags: string;
  description: string;
}

export interface FormOption {
  value: string;
  /** Fixed label for technical names that aren't translated. */
  label?: string;
  /** Translation key for labels that are translated. */
  labelKey?: string;
}

export const OS_TYPE_OPTIONS: FormOption[] = [
  { value: "l26", labelKey: "vms.create.options.osLinux" },
  { value: "win11", labelKey: "vms.create.options.osWin11" },
  { value: "win10", labelKey: "vms.create.options.osWin10" },
  { value: "other", labelKey: "vms.create.options.osOther" },
];

export const BIOS_OPTIONS: FormOption[] = [
  { value: "ovmf", label: "OVMF (UEFI)" },
  { value: "seabios", label: "SeaBIOS" },
];

export const MACHINE_TYPE_OPTIONS: FormOption[] = [
  { value: "q35", labelKey: "vms.create.options.machineQ35" },
  { value: "i440fx", label: "i440fx" },
];

export const SCSI_CONTROLLER_OPTIONS: FormOption[] = [
  { value: "virtio-scsi-single", label: "VirtIO SCSI single" },
  { value: "virtio-scsi-pci", label: "VirtIO SCSI" },
  { value: "lsi", label: "LSI 53C895A" },
];

export const VGA_TYPE_OPTIONS: FormOption[] = [
  { value: "virtio", labelKey: "vms.create.options.vgaVirtio" },
  { value: "std", labelKey: "vms.create.options.vgaStd" },
  { value: "vmware", labelKey: "vms.create.options.vgaVmware" },
  { value: "qxl", label: "SPICE (QXL)" },
  { value: "serial0", labelKey: "vms.create.options.vgaSerial" },
  { value: "none", labelKey: "vms.create.options.none" },
];

export const CPU_TYPE_OPTIONS: FormOption[] = [
  { value: "host", labelKey: "vms.create.options.cpuHost" },
  { value: "x86-64-v2-AES", label: "x86-64-v2-AES" },
  { value: "x86-64-v3", label: "x86-64-v3" },
  { value: "kvm64", labelKey: "vms.create.options.cpuKvm64" },
];

export const CPU_FLAGS = [
  { id: "aes", flag: "+aes", label: "AES" },
  { id: "pcid", flag: "+pcid", label: "PCID" },
  { id: "specCtrl", flag: "+spec-ctrl", label: "SPEC-CTRL" },
  { id: "ibpb", flag: "+ibpb", label: "IBPB" },
  { id: "ssbd", flag: "+ssbd", label: "SSBD" },
  { id: "mdClear", flag: "+md-clear", label: "MD-CLEAR" },
] as const;

export type CpuFlag = (typeof CPU_FLAGS)[number]["id"];

export const HUGEPAGES_OPTIONS: FormOption[] = [
  { value: "", labelKey: "vms.create.options.none" },
  { value: "2", label: "2 MiB" },
  { value: "1024", label: "1 GiB" },
  { value: "any", labelKey: "vms.create.options.hugepagesAny" },
];

export const DISK_FORMAT_OPTIONS: FormOption[] = [
  { value: "raw", labelKey: "vms.create.options.formatRaw" },
  { value: "qcow2", label: "QEMU image (qcow2)" },
  { value: "vmdk", label: "VMware image (vmdk)" },
];

export const DISK_CACHE_OPTIONS: FormOption[] = [
  { value: "none", labelKey: "vms.create.options.cacheNone" },
  { value: "writeback", labelKey: "vms.create.options.cacheWriteback" },
  { value: "writethrough", labelKey: "vms.create.options.cacheWritethrough" },
  { value: "directsync", labelKey: "vms.create.options.cacheDirectsync" },
  { value: "unsafe", labelKey: "vms.create.options.cacheUnsafe" },
];

export const NETWORK_MODEL_OPTIONS: FormOption[] = [
  { value: "virtio", label: "VirtIO (paravirtualized)" },
  { value: "e1000", label: "Intel E1000" },
  { value: "rtl8139", label: "Realtek RTL8139" },
];

export const HOTPLUG_OPTIONS: FormOption[] = [
  { value: "disk,network,usb,memory,cpu", labelKey: "vms.create.options.hotplugAll" },
  { value: "disk,network", labelKey: "vms.create.options.hotplugDiskNetwork" },
  { value: "0", labelKey: "vms.create.options.none" },
];

export const AGENT_TYPE_OPTIONS: FormOption[] = [
  { value: "virtio", label: "VirtIO" },
  { value: "isa", label: "ISA" },
];

export const DEFAULT_BOOT_ORDER = "order=scsi0;ide2;net0";

export const INITIAL_FORM: VmCreateForm = {
  name: "",
  node: "",
  vmid: "",
  osType: "l26",
  iso: "",
  bios: "ovmf",
  machine: "q35",
  scsihw: "virtio-scsi-single",
  efiDisk: true,
  tpm: false,
  vga: "virtio",
  cores: "2",
  sockets: "1",
  cpuType: "host",
  numa: true,
  cpuFlags: { aes: false, pcid: false, specCtrl: false, ibpb: false, ssbd: false, mdClear: false },
  memory: "4096",
  balloon: true,
  minMemory: "512",
  hugepages: "",
  diskSize: "32",
  storage: "",
  diskFormat: "raw",
  diskCache: "none",
  ioThread: true,
  discard: true,
  ssd: true,
  bridge: "",
  netModel: "virtio",
  vlanTag: "",
  macAddress: "",
  firewall: true,
  mtu: "",
  multiqueue: "",
  startOnBoot: false,
  bootOrder: DEFAULT_BOOT_ORDER,
  agent: true,
  agentFstrim: true,
  agentType: "virtio",
  hotplug: "disk,network,usb,memory,cpu",
  tablet: true,
  localTime: false,
  protection: false,
  tags: "",
  description: "",
};

/** Wizard step indexes. */
export const STEP = { name: 0, os: 1, hardware: 2, storage: 3, additional: 4, review: 5 } as const;

export type FieldKey = "name" | "node" | "vmid" | "cores" | "sockets" | "memory" | "minMemory" | "storage" | "diskSize" | "bridge";

const FIELD_STEP: Record<FieldKey, number> = {
  name: STEP.name,
  node: STEP.name,
  vmid: STEP.name,
  cores: STEP.hardware,
  sockets: STEP.hardware,
  memory: STEP.hardware,
  minMemory: STEP.hardware,
  storage: STEP.storage,
  diskSize: STEP.storage,
  bridge: STEP.storage,
};

export type FormErrors = Partial<Record<FieldKey, string>>;

/** Client-side validation. Values are translation keys. The rules match the previous create form. */
export function validateForm(form: VmCreateForm): FormErrors {
  const errors: FormErrors = {};
  if (!form.name.trim()) errors.name = "vms.create.errors.nameRequired";
  if (!form.node) errors.node = "vms.create.errors.nodeRequired";
  if (!isValidVmid(form.vmid)) errors.vmid = "vms.create.errors.vmidInvalid";
  if (!isIntegerInRange(form.sockets, 1)) errors.sockets = "vms.create.errors.socketsInvalid";
  if (!isIntegerInRange(form.cores, 1)) errors.cores = "vms.create.errors.coresInvalid";
  if (!isIntegerInRange(form.memory, 16)) errors.memory = "vms.create.errors.memoryInvalid";
  if (form.balloon && !isIntegerInRange(form.minMemory, 16, Number(form.memory))) errors.minMemory = "vms.create.errors.minMemoryInvalid";
  if (!form.storage) errors.storage = "vms.create.errors.storageRequired";
  if (!Number.isFinite(Number(form.diskSize)) || Number(form.diskSize) <= 0) errors.diskSize = "vms.create.errors.diskSizeInvalid";
  if (!form.bridge) errors.bridge = "vms.create.errors.bridgeRequired";
  return errors;
}

export function stepsWithErrors(errors: FormErrors): number[] {
  return [...new Set((Object.keys(errors) as FieldKey[]).map((field) => FIELD_STEP[field]))].sort((a, b) => a - b);
}

export function fieldStep(field: FieldKey) {
  return FIELD_STEP[field];
}

function flag(value: boolean) {
  return value ? "1" : "0";
}

export function cpuFlagList(form: VmCreateForm): string[] {
  return CPU_FLAGS.filter((entry) => form.cpuFlags[entry.id]).map((entry) => entry.flag);
}

/** Build the POST /nodes/{node}/qemu body. This is the same payload the previous create form sent. */
export function buildCreateVmBody(form: VmCreateForm): URLSearchParams {
  const flags = cpuFlagList(form);
  const cpuValue = flags.length > 0 ? `${form.cpuType},flags=${flags.join(";")}` : form.cpuType;

  const scsi0Segments = [
    `${form.storage}:${form.diskSize}`,
    `format=${form.diskFormat}`,
    `cache=${form.diskCache}`,
    `iothread=${flag(form.ioThread)}`,
    `discard=${form.discard ? "on" : "ignore"}`,
    `ssd=${flag(form.ssd)}`,
  ];

  const net0Segments = [`model=${form.netModel}`, `bridge=${form.bridge}`, `firewall=${flag(form.firewall)}`];
  if (form.vlanTag.trim()) net0Segments.push(`tag=${form.vlanTag.trim()}`);
  if (form.macAddress.trim()) net0Segments.push(`macaddr=${form.macAddress.trim()}`);
  if (form.mtu.trim()) net0Segments.push(`mtu=${form.mtu.trim()}`);
  if (form.multiqueue.trim()) net0Segments.push(`queues=${form.multiqueue.trim()}`);

  const body = new URLSearchParams({
    vmid: form.vmid,
    name: form.name.trim(),
    memory: form.memory,
    cores: form.cores,
    sockets: form.sockets,
    cpu: cpuValue,
    ostype: form.osType,
    scsihw: form.scsihw,
    bios: form.bios,
    machine: form.machine,
    scsi0: scsi0Segments.join(","),
    net0: net0Segments.join(","),
    vga: form.vga,
    agent: `${flag(form.agent)},fstrim_cloned_disks=${flag(form.agentFstrim)},type=${form.agentType}`,
    boot: form.bootOrder.trim() || DEFAULT_BOOT_ORDER,
    numa: flag(form.numa),
    balloon: form.balloon ? form.minMemory : "0",
    hotplug: form.hotplug,
    tablet: flag(form.tablet),
    onboot: flag(form.startOnBoot),
    protection: flag(form.protection),
    localtime: flag(form.localTime),
  });

  body.set("ide2", form.iso ? `${form.iso},media=cdrom` : "none,media=cdrom");
  if (form.vga === "serial0") body.set("serial0", "socket");
  if (form.efiDisk) body.set("efidisk0", `${form.storage}:1,format=${form.diskFormat},efitype=4m,pre-enrolled-keys=1`);
  if (form.tpm) body.set("tpmstate0", `${form.storage}:1,version=v2.0`);
  if (form.hugepages) body.set("hugepages", form.hugepages);
  if (form.tags.trim()) body.set("tags", form.tags.trim());
  if (form.description.trim()) body.set("description", form.description.trim());
  return body;
}
