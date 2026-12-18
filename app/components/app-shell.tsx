"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import Box from "@cloudscape-design/components/box";
import Spinner from "@cloudscape-design/components/spinner";
import TopNavigation, { type TopNavigationProps } from "@cloudscape-design/components/top-navigation";
import AppLayoutToolbar, { type AppLayoutToolbarProps } from "@cloudscape-design/components/app-layout-toolbar";
import SideNavigation, { type SideNavigationProps } from "@cloudscape-design/components/side-navigation";
import BreadcrumbGroup, { type BreadcrumbGroupProps } from "@cloudscape-design/components/breadcrumb-group";
import Flashbar from "@cloudscape-design/components/flashbar";
import { I18nProvider } from "@cloudscape-design/components/i18n";
import enMessages from "@cloudscape-design/components/i18n/messages/all.en.json";
import koMessages from "@cloudscape-design/components/i18n/messages/all.ko.json";
import { AuthProvider, useAuth } from "./auth-context";
import { NotificationProvider, useNotifications } from "./notifications";
import { SettingsProvider, useSettings } from "./settings-context";
import { PageMetaProvider, usePageMeta } from "./page-meta";
import GlobalSearch, { type SearchPage } from "./global-search";
import dynamic from "next/dynamic";
import { useTranslation } from "@/app/lib/use-translation";
import { apiFetch } from "@/app/lib/api-client";

import "@cloudscape-design/global-styles/dark-mode-utils.css";

// Help content is large and is read only when the help panel opens, so it loads in its own chunk.
// Every help ID a page uses has a topic (tests/help-topics.test.ts), so the panel can be offered
// before the content has loaded.
const HelpTopicContent = dynamic(() => import("@/app/help").then((module) => module.HelpTopicContent), {
  loading: () => <Box padding="l" textAlign="center"><Spinner size="large" /></Box>,
});

type Translate = (key: string) => string;
type ContentType = NonNullable<AppLayoutToolbarProps["contentType"]>;

const PVE_DOCS_URL = "https://pve.proxmox.com/pve-docs/";
const PVE_API_URL = "https://pve.proxmox.com/pve-docs/api-viewer/index.html";
const PVE_FORUM_URL = "https://forum.proxmox.com/";

/** Labels for pages with a fixed path. `parent` builds the breadcrumb trail. */
function staticPages(t: Translate): Record<string, { label: string; parent?: string }> {
  return {
    "/vms": { label: t("nav.virtualMachines") },
    "/vms/create": { label: t("shell.createVm"), parent: "/vms" },
    "/containers": { label: t("nav.containers") },
    "/containers/create": { label: t("shell.createContainer"), parent: "/containers" },
    "/nodes": { label: t("nav.nodes") },
    "/storage": { label: t("nav.storage") },
    "/storage/upload": { label: t("nav.uploadIsoTemplate"), parent: "/storage" },
    "/network": { label: t("nav.network") },
    "/backups": { label: t("nav.backups") },
    "/pools": { label: t("nav.pools") },
    "/cluster/options": { label: t("shell.clusterOptions") },
    "/cluster/replication": { label: t("nav.replication") },
    "/cluster/ha": { label: t("shell.haResources") },
    "/cluster/ha/groups": { label: t("shell.haGroups") },
    "/firewall": { label: t("shell.firewallRules") },
    "/firewall/security-groups": { label: t("shell.securityGroups") },
    "/firewall/ip-sets": { label: t("shell.ipSets") },
    "/firewall/aliases": { label: t("shell.aliases") },
    "/firewall/options": { label: t("shell.firewallOptions") },
    "/permissions/users": { label: t("shell.users") },
    "/permissions/groups": { label: t("shell.groups") },
    "/permissions/roles": { label: t("shell.roles") },
    "/permissions/acl": { label: t("shell.permissions") },
    "/permissions/realms": { label: t("shell.realms") },
    "/logs/tasks": { label: t("shell.taskHistory") },
    "/logs/syslog": { label: t("shell.systemLog") },
    "/settings": { label: t("shell.preferences") },
    "/api-explorer": { label: t("shell.apiExplorer") },
  };
}

function resolvePage(path: string, t: Translate): { label: string; parent?: string } | null {
  const page = staticPages(t)[path];
  if (page) return page;
  let match = path.match(/^\/(vms|containers)\/([^/]+)$/);
  if (match) return { label: decodeURIComponent(match[2]), parent: `/${match[1]}` };
  match = path.match(/^\/(vms|containers)\/([^/]+)\/console$/);
  if (match) return { label: t("shell.console"), parent: `/${match[1]}/${match[2]}` };
  match = path.match(/^\/nodes\/([^/]+)$/);
  if (match) return { label: decodeURIComponent(match[1]), parent: "/nodes" };
  match = path.match(/^\/nodes\/([^/]+)\/shell$/);
  if (match) return { label: t("shell.shell"), parent: `/nodes/${match[1]}` };
  // Details routes below a known page (for example /permissions/users/root@pam) use the decoded ID.
  // The page replaces it with the resource name through usePageBreadcrumbs once it has loaded.
  const slash = path.lastIndexOf("/");
  if (slash > 0) {
    const parent = path.slice(0, slash);
    if (staticPages(t)[parent]) return { label: decodeURIComponent(path.slice(slash + 1)), parent };
  }
  return null;
}

function routeBreadcrumbs(pathname: string, t: Translate): BreadcrumbGroupProps.Item[] {
  const root = { text: "Proxmox VE", href: "/" };
  const trail: BreadcrumbGroupProps.Item[] = [];
  const seen = new Set<string>();
  const add = (path: string) => {
    if (seen.has(path)) return;
    seen.add(path);
    const page = resolvePage(path, t);
    if (!page) return;
    if (page.parent) add(page.parent);
    trail.push({ text: page.label, href: path });
  };
  add(pathname);
  return [root, ...trail];
}

const COLLECTION_ROUTES = new Set(["/vms", "/containers", "/nodes", "/storage", "/network", "/backups", "/pools", "/cluster/replication", "/cluster/ha", "/cluster/ha/groups", "/firewall", "/firewall/security-groups", "/firewall/ip-sets", "/firewall/aliases", "/permissions/users", "/permissions/groups", "/permissions/roles", "/permissions/acl", "/permissions/realms", "/logs/tasks", "/logs/syslog", "/api-explorer"]);

function isFullWidthRoute(pathname: string) {
  return /\/(console|shell)$/.test(pathname);
}

/** Cloudscape page types: the app layout applies the matching max width and default panel states. */
function routeContentType(pathname: string): ContentType {
  if (pathname === "/") return "dashboard";
  if (pathname === "/vms/create" || pathname === "/containers/create") return "wizard";
  if (pathname === "/storage/upload") return "form";
  if (COLLECTION_ROUTES.has(pathname)) return "table";
  return "default";
}

/** Navigation is open by default on view and details pages and closed on create flows and consoles. */
function defaultNavigationOpen(pathname: string) {
  const type = routeContentType(pathname);
  return type !== "wizard" && type !== "form" && !isFullWidthRoute(pathname);
}

function useClusterIdentity(enabled: boolean) {
  const [cluster, setCluster] = useState<{ name: string | null; nodes: { name: string; online: boolean }[] } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await apiFetch("/api/proxmox/cluster/status", { signal: controller.signal, maxRetries: 0 });
        if (!response.ok) return;
        const json = await response.json();
        const entries: { type?: string; name?: string; online?: number }[] = Array.isArray(json?.data) ? json.data : [];
        const name = entries.find((entry) => entry.type === "cluster")?.name ?? null;
        const nodes = entries.filter((entry) => entry.type === "node" && entry.name).map((entry) => ({ name: entry.name!, online: entry.online === 1 })).sort((a, b) => a.name.localeCompare(b.name));
        if (!controller.signal.aborted) setCluster({ name, nodes });
      } catch { /* The cluster menu is optional. */ }
    })();
    return () => controller.abort();
  }, [enabled]);
  return cluster;
}

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <AuthProvider>
      <SettingsProvider>
        <LocalizedShell>{pathname === "/login" ? children : <PageMetaProvider><AppShellInner>{children}</AppShellInner></PageMetaProvider>}</LocalizedShell>
      </SettingsProvider>
    </AuthProvider>
  );
}

function LocalizedShell({ children }: { children: ReactNode }) {
  const { language } = useSettings();
  const { user } = useAuth();
  return <I18nProvider locale={language} messages={[enMessages, koMessages]}>
    <NotificationProvider key={user ?? "anonymous"}>{children}</NotificationProvider>
  </I18nProvider>;
}

function AppShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();
  const { notifications } = useNotifications();
  const { authenticated, loading, logout, logoutError, sessionError, reloadSession, user } = useAuth();
  const { breadcrumbs: pageBreadcrumbs, helpId, toolsOpen, setToolsOpen } = usePageMeta();
  const [navOpen, setNavOpen] = useState(() => defaultNavigationOpen(pathname));
  const [navRoute, setNavRoute] = useState(pathname);
  const cluster = useClusterIdentity(authenticated);

  // Reset the navigation panel to the page type's default when the route changes (render-time state sync).
  if (navRoute !== pathname) {
    setNavRoute(pathname);
    const desktop = typeof window === "undefined" || window.matchMedia("(min-width: 688px)").matches;
    setNavOpen(desktop && defaultNavigationOpen(pathname));
  }

  const breadcrumbs = pageBreadcrumbs ?? routeBreadcrumbs(pathname, t);
  const pageTitle = breadcrumbs.length > 1 ? breadcrumbs[breadcrumbs.length - 1].text : null;

  // Browser tab title: "<page> | Proxmox VE", following the breadcrumb's last item. Next re-applies the
  // root metadata title after client navigations, so keep the page title in place when <head> changes.
  useEffect(() => {
    const desired = pageTitle ? `${pageTitle} | Proxmox VE` : "Proxmox VE";
    const apply = () => { if (document.title !== desired) document.title = desired; };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [pageTitle]);

  const navItems = useMemo<SideNavigationProps["items"]>(() => [
    { type: "link", text: t("nav.dashboard"), href: "/" },
    { type: "divider" },
    {
      type: "section",
      text: t("nav.compute"),
      items: [
        { type: "link", text: t("nav.virtualMachines"), href: "/vms" },
        { type: "link", text: t("nav.containers"), href: "/containers" },
      ],
    },
    {
      type: "section",
      text: t("shell.datacenter"),
      items: [
        { type: "link", text: t("nav.nodes"), href: "/nodes" },
        { type: "link", text: t("nav.storage"), href: "/storage" },
        { type: "link", text: t("nav.network"), href: "/network" },
        { type: "link", text: t("nav.backups"), href: "/backups" },
        { type: "link", text: t("nav.pools"), href: "/pools" },
      ],
    },
    {
      type: "section",
      text: t("nav.cluster"),
      items: [
        { type: "link", text: t("shell.clusterOptions"), href: "/cluster/options" },
        { type: "link", text: t("nav.replication"), href: "/cluster/replication" },
        { type: "link", text: t("shell.haResources"), href: "/cluster/ha" },
        { type: "link", text: t("shell.haGroups"), href: "/cluster/ha/groups" },
      ],
    },
    {
      type: "section",
      text: t("nav.firewall"),
      items: [
        { type: "link", text: t("shell.firewallRules"), href: "/firewall" },
        { type: "link", text: t("shell.securityGroups"), href: "/firewall/security-groups" },
        { type: "link", text: t("shell.ipSets"), href: "/firewall/ip-sets" },
        { type: "link", text: t("shell.aliases"), href: "/firewall/aliases" },
        { type: "link", text: t("shell.firewallOptions"), href: "/firewall/options" },
      ],
    },
    {
      type: "section",
      text: t("shell.accessControl"),
      items: [
        { type: "link", text: t("shell.users"), href: "/permissions/users" },
        { type: "link", text: t("shell.groups"), href: "/permissions/groups" },
        { type: "link", text: t("shell.roles"), href: "/permissions/roles" },
        { type: "link", text: t("shell.permissions"), href: "/permissions/acl" },
        { type: "link", text: t("shell.realms"), href: "/permissions/realms" },
      ],
    },
    {
      type: "section",
      text: t("shell.monitoring"),
      items: [
        { type: "link", text: t("shell.taskHistory"), href: "/logs/tasks" },
        { type: "link", text: t("shell.systemLog"), href: "/logs/syslog" },
      ],
    },
    { type: "divider" },
    { type: "link", text: t("shell.apiExplorer"), href: "/api-explorer" },
    {
      type: "link",
      text: t("nav.proxmoxDocumentation"),
      href: PVE_DOCS_URL,
      external: true,
      externalIconAriaLabel: t("common.opensInNewTab"),
    },
  ], [t]);

  const searchPages = useMemo<SearchPage[]>(() => {
    const pages: SearchPage[] = [];
    const walk = (items: SideNavigationProps["items"] = []) => {
      for (const item of items) {
        if (item.type === "link" && !item.external) pages.push({ text: item.text, href: item.href });
        if (item.type === "section") walk(item.items);
      }
    };
    walk(navItems);
    pages.push({ text: t("shell.preferences"), href: "/settings" }, { text: t("nav.uploadIsoTemplate"), href: "/storage/upload" }, { text: t("shell.createVm"), href: "/vms/create" }, { text: t("shell.createContainer"), href: "/containers/create" });
    return pages;
  }, [navItems, t]);

  // The side navigation highlights the closest page in its structure, including for nested pages.
  const activeHref = useMemo(() => {
    const hrefs: string[] = [];
    const walk = (items: SideNavigationProps["items"] = []) => {
      for (const item of items) {
        if (item.type === "link" && !item.external) hrefs.push(item.href);
        if (item.type === "section") walk(item.items);
      }
    };
    walk(navItems);
    return hrefs.filter((href) => href === pathname || (href !== "/" && pathname.startsWith(`${href}/`)))
      .sort((a, b) => b.length - a.length)[0] ?? pathname;
  }, [navItems, pathname]);

  const onNavFollow: SideNavigationProps["onFollow"] = (event) => {
    if (event.detail.external) return;
    event.preventDefault();
    router.push(event.detail.href);
  };

  const onBreadcrumbFollow: BreadcrumbGroupProps["onFollow"] = (event) => {
    event.preventDefault();
    router.push(event.detail.href);
  };

  if (loading) {
    return (
      <Box textAlign="center" padding="xxxl">
        <Spinner size="large" />
      </Box>
    );
  }

  if (!authenticated) {
    return sessionError ? <Box padding="xxl"><Alert type="error" action={<Button onClick={reloadSession}>{t("common.retry")}</Button>}>{sessionError}</Alert></Box> : null;
  }

  const realm = user?.includes("@") ? user.slice(user.lastIndexOf("@") + 1) : undefined;
  const utilities: TopNavigationProps.Utility[] = [];
  if (cluster) {
    utilities.push({
      type: "menu-dropdown",
      text: cluster.name ?? t("shell.standaloneNode"),
      title: cluster.name ? t("shell.cluster") : t("shell.standaloneNode"),
      description: `${cluster.nodes.filter((node) => node.online).length}/${cluster.nodes.length} ${t("shell.nodesOnline")}`,
      ariaLabel: t("shell.clusterMenu"),
      items: [
        ...cluster.nodes.map((node) => ({
          id: `node:${node.name}`,
          text: node.name,
          href: `/nodes/${encodeURIComponent(node.name)}`,
          iconName: node.online ? ("status-positive" as const) : ("status-stopped" as const),
          secondaryText: node.online ? t("shell.online") : t("shell.offline"),
        })),
        { id: "cluster-options", text: t("shell.clusterOptions"), href: "/cluster/options" },
      ],
      onItemFollow: (event) => {
        if (!event.detail.href) return;
        event.preventDefault();
        router.push(event.detail.href);
      },
    });
  }
  utilities.push(
    {
      type: "menu-dropdown",
      iconName: "support",
      ariaLabel: t("shell.help"),
      title: t("shell.help"),
      items: [
        { id: "docs", text: t("shell.documentation"), href: PVE_DOCS_URL, external: true, externalIconAriaLabel: t("common.opensInNewTab") },
        { id: "api-reference", text: t("shell.apiReference"), href: PVE_API_URL, external: true, externalIconAriaLabel: t("common.opensInNewTab") },
        { id: "forum", text: t("shell.forum"), href: PVE_FORUM_URL, external: true, externalIconAriaLabel: t("common.opensInNewTab") },
        { id: "api-explorer", text: t("shell.apiExplorer"), href: "/api-explorer" },
      ],
      onItemFollow: (event) => {
        if (event.detail.external || !event.detail.href) return;
        event.preventDefault();
        router.push(event.detail.href);
      },
    },
    {
      type: "menu-dropdown",
      iconName: "notification",
      ariaLabel: t("nav.notifications"),
      badge: notifications.length > 0,
      disableUtilityCollapse: true,
      title: `${t("nav.notifications")} (${notifications.length})`,
      items: notifications.length > 0
        ? notifications.slice(0, 10).map((n, i) => ({
            id: n.id ?? `n-${i}`,
            text: typeof n.content === "string" ? n.content : t("nav.notifications"),
            iconName: n.type === "success" ? "status-positive" as const
              : n.type === "error" ? "status-negative" as const
              : n.type === "in-progress" ? "status-in-progress" as const
              : "status-info" as const,
          }))
        : [{ id: "empty", text: t("nav.noNotifications"), disabled: true }],
      onItemClick: ({ detail }) => {
        const notif = notifications.find((n) => n.id === detail.id);
        if (notif?.id?.startsWith("task-")) router.push("/logs/tasks");
      },
    },
    {
      type: "button",
      iconName: "settings",
      ariaLabel: t("shell.preferences"),
      title: t("shell.preferences"),
      href: "/settings",
      onFollow: (event) => {
        event.preventDefault();
        router.push("/settings");
      },
    },
    {
      type: "menu-dropdown",
      text: user ?? t("nav.user"),
      description: realm ? `${t("shell.realm")}: ${realm}` : undefined,
      iconName: "user-profile",
      items: [
        { id: "preferences", text: t("shell.preferences"), href: "/settings" },
        { id: "signout", text: t("common.signOut") },
      ],
      onItemFollow: (event) => {
        if (!event.detail.href) return;
        event.preventDefault();
        router.push(event.detail.href);
      },
      onItemClick: ({ detail }) => {
        if (detail.id === "signout") logout();
      },
    },
  );

  const contentType = routeContentType(pathname);
  const showTools = Boolean(helpId);

  return (
    <>
      <div id="top-nav" style={{ position: "sticky", top: 0, zIndex: 1002 }}>
        <TopNavigation
          identity={{
            href: "/",
            title: "Proxmox VE",
            logo: { src: "/logo.svg", alt: "Proxmox VE" },
            onFollow: (event) => {
              event.preventDefault();
              router.push("/");
            },
          }}
          search={<GlobalSearch pages={searchPages} />}
          utilities={utilities}
          i18nStrings={{
            searchIconAriaLabel: t("search.ariaLabel"),
            searchDismissIconAriaLabel: t("search.close"),
            overflowMenuTriggerText: t("shell.more"),
            overflowMenuTitleText: t("shell.allMenus"),
            overflowMenuBackIconAriaLabel: t("shell.back"),
            overflowMenuDismissIconAriaLabel: t("shell.closeMenu"),
          }}
        />
      </div>
      <AppLayoutToolbar
        headerSelector="#top-nav"
        contentType={contentType}
        maxContentWidth={isFullWidthRoute(pathname) ? Number.MAX_VALUE : undefined}
        navigation={
          <SideNavigation
            header={{ text: "Proxmox VE", href: "/" }}
            activeHref={activeHref}
            items={navItems}
            onFollow={onNavFollow}
          />
        }
        navigationOpen={navOpen}
        onNavigationChange={({ detail }) => setNavOpen(detail.open)}
        breadcrumbs={<BreadcrumbGroup items={breadcrumbs} onFollow={onBreadcrumbFollow} ariaLabel={t("shell.breadcrumbs")} />}
        notifications={notifications.length ? <Flashbar items={notifications} stackItems={notifications.length > 2} /> : undefined}
        tools={helpId ? <HelpTopicContent id={helpId} /> : undefined}
        toolsHide={!showTools}
        toolsOpen={showTools && toolsOpen}
        onToolsChange={({ detail }) => setToolsOpen(detail.open)}
        content={<>{logoutError && <Box margin={{ bottom: "m" }}><Alert type="error">{logoutError}</Alert></Box>}{children}</>}
      />
    </>
  );
}
