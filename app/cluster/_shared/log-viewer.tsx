"use client";

import type { ReactNode } from "react";
import Box from "@cloudscape-design/components/box";
import StatusIndicator from "@cloudscape-design/components/status-indicator";

export interface LogLine {
  n: number;
  text: string;
}

/**
 * Monospace log output with line numbers. Each line is its own element so long logs stay
 * selectable and screen readers can move line by line.
 */
export function LogViewer({ lines, loading, loadingText, empty, ariaLabel, maxHeight }: {
  lines: readonly LogLine[];
  loading?: boolean;
  loadingText: string;
  empty: ReactNode;
  ariaLabel: string;
  /** Scrollable height in pixels; the log grows with its content when omitted. */
  maxHeight?: number;
}) {
  if (loading) return <StatusIndicator type="loading">{loadingText}</StatusIndicator>;
  if (!lines.length) return <Box color="text-body-secondary">{empty}</Box>;
  return (
    <div role="log" aria-label={ariaLabel} tabIndex={0} style={{ maxHeight, overflow: "auto" }}>
      <div style={{ display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: 16 }}>
        {lines.map((line, index) => (
          <LogRow key={`${line.n}-${index}`} line={line} />
        ))}
      </div>
    </div>
  );
}

function LogRow({ line }: { line: LogLine }) {
  return (
    <>
      <Box variant="code" color="text-status-inactive" textAlign="right">{line.n}</Box>
      <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
        <Box variant="code">{line.text}</Box>
      </div>
    </>
  );
}
