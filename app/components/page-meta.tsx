"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { BreadcrumbGroupProps } from "@cloudscape-design/components/breadcrumb-group";
import Link from "@cloudscape-design/components/link";
import { useTranslation } from "@/app/lib/use-translation";

/**
 * Page-level metadata shared with the app shell:
 * - breadcrumbs: a page can replace the route-derived trail (for example, to show a resource name).
 * - help: the help panel (app layout tools) follows the Cloudscape help system. A page registers its
 *   page-level topic with usePageHelp, and InfoLink opens a more specific topic.
 * Help topics are rendered from the registry in app/help, so state only ever holds topic ids.
 */
interface PageMetaValue {
  breadcrumbs: BreadcrumbGroupProps.Item[] | null;
  setBreadcrumbs: (items: BreadcrumbGroupProps.Item[] | null) => void;
  pageHelpId: string | null;
  setPageHelpId: (id: string | null) => void;
  helpId: string | null;
  toolsOpen: boolean;
  setToolsOpen: (open: boolean) => void;
  openHelp: (id: string) => void;
}

const PageMetaContext = createContext<PageMetaValue>({
  breadcrumbs: null,
  setBreadcrumbs: () => {},
  pageHelpId: null,
  setPageHelpId: () => {},
  helpId: null,
  toolsOpen: false,
  setToolsOpen: () => {},
  openHelp: () => {},
});

export function usePageMeta() {
  return useContext(PageMetaContext);
}

export function PageMetaProvider({ children }: { children: ReactNode }) {
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbGroupProps.Item[] | null>(null);
  const [pageHelpId, setPageHelpIdState] = useState<string | null>(null);
  const [activeHelpId, setActiveHelpId] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);

  const setPageHelpId = useCallback((id: string | null) => {
    setPageHelpIdState(id);
    // A new page shows its own page-level topic. The panel keeps its open state.
    setActiveHelpId(null);
  }, []);
  const openHelp = useCallback((id: string) => {
    setActiveHelpId(id);
    setToolsOpen(true);
  }, []);

  const value = useMemo<PageMetaValue>(() => ({
    breadcrumbs,
    setBreadcrumbs,
    pageHelpId,
    setPageHelpId,
    helpId: activeHelpId ?? pageHelpId,
    toolsOpen,
    setToolsOpen,
    openHelp,
  }), [breadcrumbs, pageHelpId, setPageHelpId, activeHelpId, toolsOpen, openHelp]);

  return <PageMetaContext.Provider value={value}>{children}</PageMetaContext.Provider>;
}

/**
 * Replace the route-derived breadcrumbs while the calling page is mounted.
 * The last item must match the page title exactly.
 */
export function usePageBreadcrumbs(items: BreadcrumbGroupProps.Item[] | null) {
  const { setBreadcrumbs } = usePageMeta();
  const serialized = items ? JSON.stringify(items) : null;
  useEffect(() => {
    if (!serialized) return;
    setBreadcrumbs(JSON.parse(serialized) as BreadcrumbGroupProps.Item[]);
    return () => setBreadcrumbs(null);
  }, [serialized, setBreadcrumbs]);
}

/** Register the page-level help topic shown by default in the help panel. */
export function usePageHelp(id: string | null) {
  const { setPageHelpId } = usePageMeta();
  useEffect(() => {
    setPageHelpId(id);
    return () => setPageHelpId(null);
  }, [id, setPageHelpId]);
}

/** Cloudscape info link that opens a help topic in the help panel. Place it in a Header info slot or FormField info slot. */
export function InfoLink({ helpId, ariaLabel }: { helpId: string; ariaLabel?: string }) {
  const { openHelp } = usePageMeta();
  const { t } = useTranslation();
  return (
    <Link variant="info" ariaLabel={ariaLabel} onFollow={(event) => { event.preventDefault(); openHelp(helpId); }}>
      {t("common.info")}
    </Link>
  );
}
