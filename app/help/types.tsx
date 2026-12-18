import type { ReactNode } from "react";
import HelpPanel from "@cloudscape-design/components/help-panel";
import Link from "@cloudscape-design/components/link";
import type { Language } from "@/app/lib/translations";

export interface HelpContext {
  language: Language;
  t: (key: string) => string;
}

/** A help topic renders the full help panel for one page, section, or field. */
export type HelpTopics = Record<string, (context: HelpContext) => ReactNode>;

export interface LearnMoreLink { href: string; text: string }

/**
 * Standard help panel layout: a header that matches the page, section, or field it explains,
 * body content (use plain <p>, <h3>, <ul>, <dl> elements; HelpPanel styles them), and an
 * optional "Learn more" footer of external documentation links that open in a new tab.
 */
export function HelpTopic({ context, header, children, learnMore }: { context: HelpContext; header: ReactNode; children: ReactNode; learnMore?: LearnMoreLink[] }) {
  return (
    <HelpPanel
      header={<h2>{header}</h2>}
      footer={learnMore?.length ? (
        <div>
          <h3>{context.t("help.learnMore")}</h3>
          <ul>
            {learnMore.map((link) => (
              <li key={link.href}>
                <Link href={link.href} external externalIconAriaLabel={context.t("common.opensInNewTab")}>{link.text}</Link>
              </li>
            ))}
          </ul>
        </div>
      ) : undefined}
    >
      {children}
    </HelpPanel>
  );
}

/** Proxmox VE reference documentation, used for "Learn more" links. */
export const PVE_DOCS = {
  admin: "https://pve.proxmox.com/pve-docs/pve-admin-guide.html",
  qm: "https://pve.proxmox.com/pve-docs/chapter-qm.html",
  pct: "https://pve.proxmox.com/pve-docs/chapter-pct.html",
  storage: "https://pve.proxmox.com/pve-docs/chapter-pvesm.html",
  network: "https://pve.proxmox.com/pve-docs/chapter-sysadmin.html#sysadmin_network_configuration",
  backup: "https://pve.proxmox.com/pve-docs/chapter-vzdump.html",
  firewall: "https://pve.proxmox.com/pve-docs/chapter-pve-firewall.html",
  ha: "https://pve.proxmox.com/pve-docs/chapter-ha-manager.html",
  replication: "https://pve.proxmox.com/pve-docs/chapter-pvesr.html",
  cluster: "https://pve.proxmox.com/pve-docs/chapter-pvecm.html",
  userManagement: "https://pve.proxmox.com/pve-docs/chapter-pveum.html",
  api: "https://pve.proxmox.com/pve-docs/api-viewer/index.html",
  sysadmin: "https://pve.proxmox.com/pve-docs/chapter-sysadmin.html",
  pools: "https://pve.proxmox.com/pve-docs/chapter-pveum.html#pveum_pools",
} as const;
