"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import UserDetails, { isUserTab } from "../../_components/user-details";

function decodeSegment(value: string | string[] | undefined) {
  const segment = Array.isArray(value) ? value[0] : value ?? "";
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function UserDetailsRoute() {
  const params = useParams<{ userid: string }>();
  const searchParams = useSearchParams();
  const userid = decodeSegment(params.userid);
  const tab = searchParams.get("tab");
  return <UserDetails key={userid} userid={userid} initialTab={isUserTab(tab) ? tab : undefined} />;
}

export default function UserDetailsPage() {
  return (
    <Suspense fallback={null}>
      <UserDetailsRoute />
    </Suspense>
  );
}
