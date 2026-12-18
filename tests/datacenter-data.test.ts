import { describe, expect, it } from "vitest";
import { mergeBackups } from "@/app/backups/_components/backup-data";
import { summarizeStorage, type NodeStorage } from "@/app/storage/_components/storage-data";

const backup = (volid: string, ctime: number) => ({ volid, content: "backup", vmid: 100, size: 1024, ctime, format: "vma.zst" });

describe("mergeBackups", () => {
  it("lists a backup on shared storage once and records every node that sees it", () => {
    const volid = "nas:backup/vzdump-qemu-100-2026_01_01-00_00_00.vma.zst";
    const rows = mergeBackups([
      { node: "pve2", storage: "nas", shared: true, entries: [backup(volid, 10)] },
      { node: "pve1", storage: "nas", shared: true, entries: [backup(volid, 10)] },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ volid, storage: "nas", shared: true, node: "pve1", nodes: ["pve1", "pve2"], guestType: "qemu" });
  });

  it("keeps backups with the same volume ID on local storage of different nodes apart", () => {
    const volid = "local:backup/vzdump-lxc-101-2026_01_01-00_00_00.tar.zst";
    const rows = mergeBackups([
      { node: "pve1", storage: "local", shared: false, entries: [backup(volid, 10)] },
      { node: "pve2", storage: "local", shared: false, entries: [backup(volid, 20)] },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.node)).toEqual(["pve2", "pve1"]);
    expect(new Set(rows.map((row) => row.id)).size).toBe(2);
  });

  it("ignores content that isn't a backup", () => {
    const rows = mergeBackups([
      { node: "pve1", storage: "local", shared: false, entries: [{ volid: "local:iso/debian.iso", content: "iso" }] },
    ]);
    expect(rows).toEqual([]);
  });
});

describe("summarizeStorage", () => {
  const entry = (node: string, overrides: Partial<NodeStorage>): NodeStorage => ({
    storage: "data",
    node,
    type: "dir",
    content: "images,iso",
    active: 1,
    enabled: 1,
    total: 100,
    used: 40,
    avail: 60,
    ...overrides,
  });

  it("counts shared storage capacity once", () => {
    const [summary] = summarizeStorage([entry("pve1", { shared: 1 }), entry("pve2", { shared: 1 })]);
    expect(summary).toMatchObject({ shared: true, total: 100, used: 40, state: "available", activeNodes: 2 });
  });

  it("sums local storage capacity and reports partial availability", () => {
    const [summary] = summarizeStorage([entry("pve1", {}), entry("pve2", {}), entry("pve3", { active: 0, total: undefined, used: undefined })]);
    expect(summary).toMatchObject({ shared: false, total: 200, used: 80, state: "partial", activeNodes: 2 });
    expect(summary.content).toEqual(["images", "iso"]);
  });

  it("reports disabled storage", () => {
    const [summary] = summarizeStorage([entry("pve1", { enabled: 0, active: 0 })]);
    expect(summary.state).toBe("disabled");
  });
});
