"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "@/app/lib/use-translation";
import { accessRequest } from "../access-api";
import {
  normalizeAcls,
  normalizeGroups,
  normalizeRoles,
  type AclRow,
  type GroupRow,
  type PveAcl,
  type PveGroupListItem,
  type PveRealm,
  type PveRoleListItem,
  type PveUser,
  type RoleRow,
  type UserTfaSummary,
} from "./access-model";

export type AccessResource = "users" | "groups" | "roles" | "acl" | "realms" | "tfa";

const ENDPOINTS: Record<AccessResource, string> = {
  users: "/api/proxmox/access/users?full=1",
  groups: "/api/proxmox/access/groups",
  roles: "/api/proxmox/access/roles",
  acl: "/api/proxmox/access/acl",
  realms: "/api/proxmox/access/domains",
  tfa: "/api/proxmox/access/tfa",
};

/** Resources that only enrich a page. Their failures (for example, missing privileges) are not reported. */
const OPTIONAL_RESOURCES = new Set<AccessResource>(["tfa"]);

export interface AccessData {
  users: PveUser[];
  groups: GroupRow[];
  roles: RoleRow[];
  acls: AclRow[];
  realms: PveRealm[];
  /** Two-factor summary per user ID, or null when it isn't available. */
  tfa: Map<string, UserTfaSummary> | null;
}

export interface AccessLoadError {
  resource: AccessResource;
  message: string;
}

const EMPTY_DATA: AccessData = { users: [], groups: [], roles: [], acls: [], realms: [], tfa: null };

function normalize(resource: AccessResource, value: unknown): Partial<AccessData> {
  switch (resource) {
    case "users":
      return { users: [...((value as PveUser[] | null) ?? [])].sort((a, b) => a.userid.localeCompare(b.userid)) };
    case "groups":
      return { groups: normalizeGroups(value as PveGroupListItem[] | null) };
    case "roles":
      return { roles: normalizeRoles(value as PveRoleListItem[] | null) };
    case "acl":
      return { acls: normalizeAcls(value as PveAcl[] | null) };
    case "realms":
      return { realms: [...((value as PveRealm[] | null) ?? [])].sort((a, b) => a.realm.localeCompare(b.realm)) };
    case "tfa":
      return { tfa: new Map(((value as UserTfaSummary[] | null) ?? []).map((entry) => [entry.userid, entry])) };
  }
}

/**
 * Loads the access control collections a page needs in parallel. A failing collection keeps the data of the
 * others usable and is reported in `errors`, so one forbidden endpoint doesn't hide the rest of the page.
 */
export function useAccessData(resources: readonly AccessResource[]) {
  const { t } = useTranslation();
  const key = resources.join(",");
  const [data, setData] = useState<AccessData>(EMPTY_DATA);
  const [errors, setErrors] = useState<AccessLoadError[]>([]);
  const [loading, setLoading] = useState(true);
  const sequence = useRef(0);

  const fetchAll = useCallback(async (run: number) => {
    const list = key.split(",").filter(Boolean) as AccessResource[];
    const results = await Promise.allSettled(list.map((resource) => accessRequest<unknown>(ENDPOINTS[resource])));
    if (run !== sequence.current) return;
    setData((current) => results.reduce<AccessData>((next, result, index) => {
      if (result.status === "fulfilled") return { ...next, ...normalize(list[index], result.value) };
      return list[index] === "tfa" ? { ...next, tfa: null } : next;
    }, current));
    setErrors(results.flatMap((result, index) => (
      result.status === "rejected" && !OPTIONAL_RESOURCES.has(list[index])
        ? [{ resource: list[index], message: result.reason instanceof Error ? result.reason.message : String(result.reason) }]
        : []
    )));
    setLoading(false);
  }, [key]);

  useEffect(() => {
    const run = ++sequence.current;
    void fetchAll(run);
    return () => { sequence.current += 1; };
  }, [fetchAll]);

  const reload = useCallback(async () => {
    const run = ++sequence.current;
    setLoading(true);
    await fetchAll(run);
  }, [fetchAll]);

  const error = errors.length
    ? errors.map((entry) => `${t(`permissions.resources.${entry.resource}`)}: ${entry.message}`).join("; ")
    : null;

  return { ...data, loading, errors, error, reload };
}

/**
 * Loads one access control resource and reloads it when `path` changes or `reload` is called.
 * In-flight requests are aborted when they are superseded or the component unmounts.
 */
export function useAccessResource<T>(path: string | null) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ key: string | null; data: T | null; error: string }>({ key: null, data: null, error: "" });
  const requestKey = path ? `${version}:${path}` : null;

  useEffect(() => {
    if (!path || !requestKey) return;
    const controller = new AbortController();
    accessRequest<T>(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setState({ key: requestKey, data, error: "" }); },
      (cause: unknown) => {
        if (!controller.signal.aborted) setState((current) => ({ key: requestKey, data: current.data, error: cause instanceof Error ? cause.message : String(cause) }));
      },
    );
    return () => controller.abort();
  }, [path, requestKey]);

  const reload = useCallback(() => setVersion((current) => current + 1), []);
  const settled = state.key === requestKey;
  return { data: state.data, loading: Boolean(requestKey) && !settled, error: settled ? state.error : "", reload };
}
