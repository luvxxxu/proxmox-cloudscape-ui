"use client";

import { use } from "react";
import VmDetails from "./_components/vm-details";

export default function VirtualMachineDetailPage(props: { params: Promise<{ vmid: string }> }) {
  const { vmid } = use(props.params);
  return <VmDetails key={vmid} vmid={vmid} />;
}
