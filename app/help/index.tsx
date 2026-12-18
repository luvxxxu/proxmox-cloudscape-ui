"use client";

import type { ReactNode } from "react";
import { useTranslation } from "@/app/lib/use-translation";
import type { HelpTopics } from "./types";
import shell from "./shell";
import dashboard from "./dashboard";
import vms from "./vms";
import vmDetail from "./vm-detail";
import containers from "./containers";
import containerDetail from "./container-detail";
import nodes from "./nodes";
import datacenter from "./datacenter";
import clusterArea from "./cluster";
import access from "./access";

export const helpTopics: HelpTopics = { ...shell, ...dashboard, ...vms, ...vmDetail, ...containers, ...containerDetail, ...nodes, ...datacenter, ...clusterArea, ...access };

export function hasHelpTopic(id: string | null | undefined): id is string {
  return !!id && id in helpTopics;
}

export function HelpTopicContent({ id }: { id: string }): ReactNode {
  const { t, language } = useTranslation();
  const render = helpTopics[id];
  return render ? render({ t, language }) : null;
}
