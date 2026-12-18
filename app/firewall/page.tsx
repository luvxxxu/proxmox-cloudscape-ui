"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@cloudscape-design/components/alert";
import Button from "@cloudscape-design/components/button";
import SpaceBetween from "@cloudscape-design/components/space-between";
import { InfoLink, usePageHelp } from "@/app/components/page-meta";
import { useTranslation } from "@/app/lib/use-translation";
import { apiGet, isFlagSet } from "@/app/cluster/_shared/api";
import { FIREWALL_PATHS, type FirewallOptions } from "./_components/firewall-model";
import { RulesTable } from "./_components/rules-table";

export default function FirewallRulesPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const [firewallEnabled, setFirewallEnabled] = useState<boolean | null>(null);
  usePageHelp("firewall.rules");

  const loadOptions = useCallback(async () => {
    try {
      const options = await apiGet<FirewallOptions>(FIREWALL_PATHS.options);
      setFirewallEnabled(isFlagSet(options?.enable));
    } catch {
      // The notice is optional; the rules table reports its own errors.
      setFirewallEnabled(null);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Load from the Proxmox VE API; state updates when the request settles.
    void loadOptions();
  }, [loadOptions]);

  return (
    <SpaceBetween size="m">
      {firewallEnabled === false ? (
        <Alert type="info" header={t("firewall.rules.firewallDisabledHeader")} action={<Button onClick={() => router.push("/firewall/options")}>{t("firewall.rules.openOptions")}</Button>}>
          {t("firewall.rules.firewallDisabled")}
        </Alert>
      ) : null}
      <RulesTable
        basePath={FIREWALL_PATHS.rules}
        variant="full-page"
        title={t("firewall.rules.pageTitle")}
        description={t("firewall.rules.pageDescription")}
        info={<InfoLink helpId="firewall.rules" />}
        preferencesKey="firewall-rules"
        allowGroupType
      />
    </SpaceBetween>
  );
}
