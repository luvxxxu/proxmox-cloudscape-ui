import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { helpTopics } from "@/app/help";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === "help" ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("help topics", () => {
  // The shell shows the help panel for any page help ID without loading the help content first,
  // so every ID a page passes must name a real topic.
  it("has a topic for every help ID used by a page", () => {
    const pattern = /(?:usePageHelp\(\s*|openHelp\(\s*|helpId=)["']([^"']+)["']/g;
    const used = new Set<string>();
    for (const file of sourceFiles(join(process.cwd(), "app"))) {
      for (const match of readFileSync(file, "utf8").matchAll(pattern)) used.add(match[1]);
    }
    expect(used.size).toBeGreaterThan(10);
    expect([...used].filter((id) => !(id in helpTopics))).toEqual([]);
  });
});
