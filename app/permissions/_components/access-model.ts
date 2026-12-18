import { accessList, formatExpireInput } from "../access-data";

/** Proxmox VE access control objects as returned by /access/* and normalized for the console. */
export interface PveToken {
  tokenid?: string;
  comment?: string;
  expire?: number;
  privsep?: number | boolean;
}

export interface PveUser {
  userid: string;
  firstname?: string;
  lastname?: string;
  email?: string;
  realm?: string;
  "realm-type"?: string;
  enable?: number | boolean;
  enabled?: boolean;
  expire?: number;
  comment?: string;
  groups?: string[] | string;
  tokens?: PveToken[] | Record<string, PveToken>;
  "tfa-locked-until"?: number;
  "totp-locked"?: number | boolean;
}

export interface PveGroupListItem {
  groupid: string;
  comment?: string;
  users?: string;
}

export interface GroupRow {
  groupid: string;
  comment?: string;
  users: string[];
}

export interface PveRoleListItem {
  roleid: string;
  privs?: string[] | string;
  special?: number | boolean;
}

export interface RoleRow {
  roleid: string;
  privs: string[];
  special: boolean;
}

export type AclSubjectType = "user" | "group" | "token";

export interface PveAcl {
  path: string;
  ugid: string;
  type?: string;
  ugid_type?: string;
  roleid: string;
  propagate?: number | boolean;
}

export interface AclRow {
  path: string;
  ugid: string;
  type: AclSubjectType;
  roleid: string;
  propagate: boolean;
}

export type RealmType = "pam" | "pve" | "ldap" | "ad" | "openid";

export interface PveRealm {
  realm: string;
  type: string;
  comment?: string;
  default?: number | boolean;
  tfa?: string;
  server1?: string;
  server2?: string;
  base_dn?: string;
  user_attr?: string;
  port?: number;
  secure?: number | boolean;
  mode?: "ldap" | "ldaps" | "ldap+starttls";
  verify?: number | boolean;
  digest?: string;
  bind_dn?: string;
  domain?: string;
  "issuer-url"?: string;
  "client-id"?: string;
  "client-key"?: string;
  autocreate?: number | boolean;
  "username-claim"?: string;
}

export interface TfaEntry {
  id: string;
  type: string;
  description?: string;
  enable?: number | boolean;
  created?: number;
}

/** One user's entry in GET /access/tfa. */
export interface UserTfaSummary {
  userid: string;
  entries?: TfaEntry[];
  "tfa-locked-until"?: number;
  "totp-locked"?: number | boolean;
}

export const ROOT_USER = "root@pam";

export function isFlagSet(value?: number | boolean) {
  return value === true || value === 1;
}

export function getRealm(user: PveUser) {
  if (user.realm) return user.realm;
  const separator = user.userid.lastIndexOf("@");
  return separator >= 0 ? user.userid.slice(separator + 1) : "";
}

export function isUserEnabled(user: PveUser) {
  if (typeof user.enabled === "boolean") return user.enabled;
  if (typeof user.enable === "boolean") return user.enable;
  return user.enable !== 0;
}

export type AccountState = "enabled" | "disabled" | "expired";

/** A disabled account can't sign in; an enabled account past its expiration date can't either. */
export function accountState(user: PveUser, nowMs = Date.now()): AccountState {
  if (!isUserEnabled(user)) return "disabled";
  if (user.expire && user.expire * 1000 < nowMs) return "expired";
  return "enabled";
}

export function userDisplayName(user: PveUser) {
  return [user.firstname, user.lastname].map((part) => part?.trim()).filter(Boolean).join(" ");
}

export function userGroups(user: PveUser) {
  return accessList(user.groups);
}

/** The users list returns tokens as an array; a single user's configuration returns a map keyed by token ID. */
export function userTokenIds(user: PveUser): string[] {
  const tokens = user.tokens;
  if (!tokens) return [];
  if (Array.isArray(tokens)) return tokens.map((token) => token.tokenid ?? "").filter(Boolean);
  return Object.keys(tokens);
}

export function isTfaLocked(info: { "tfa-locked-until"?: number; "totp-locked"?: number | boolean } | undefined, nowMs = Date.now()) {
  if (!info) return false;
  return isFlagSet(info["totp-locked"]) || Boolean(info["tfa-locked-until"] && info["tfa-locked-until"] * 1000 > nowMs);
}

export function isRoleSpecial(role: { special?: number | boolean }) {
  return isFlagSet(role.special);
}

export function isRealmType(value: string): value is RealmType {
  return value === "pam" || value === "pve" || value === "ldap" || value === "ad" || value === "openid";
}

export function isBuiltInRealm(realm: PveRealm) {
  return realm.type === "pam" || realm.type === "pve";
}

export function getAclType(entry: PveAcl): AclSubjectType {
  const type = (entry.type ?? entry.ugid_type ?? "").toLowerCase();
  if (type === "group") return "group";
  if (type === "token" || entry.ugid.includes("!")) return "token";
  return "user";
}

export function aclKey(entry: AclRow) {
  return `${entry.path}:${entry.type}:${entry.ugid}:${entry.roleid}`;
}

/** User details route for a user ID (IDs contain "@" and may contain other reserved characters). */
export function userHref(userid: string) {
  return `/permissions/users/${encodeURIComponent(userid)}`;
}

/** Owning user of an API token ID such as "admin@pve!automation". */
export function tokenOwner(tokenId: string) {
  const separator = tokenId.indexOf("!");
  return separator > 0 ? tokenId.slice(0, separator) : tokenId;
}

/** Absolute local date, YYYY-MM-DD. */
export function formatDate(epochSeconds?: number) {
  return formatExpireInput(epochSeconds);
}

/** Absolute local timestamp, YYYY-MM-DD HH:mm:ss (24-hour). */
export function formatTimestamp(epochSeconds?: number) {
  if (!epochSeconds) return "";
  const date = new Date(epochSeconds * 1000);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${formatExpireInput(epochSeconds)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function normalizeGroups(list: PveGroupListItem[] | null | undefined): GroupRow[] {
  return (list ?? []).map((group) => ({ ...group, users: accessList(group.users) })).sort((a, b) => a.groupid.localeCompare(b.groupid));
}

export function normalizeRoles(list: PveRoleListItem[] | null | undefined): RoleRow[] {
  return (list ?? []).map((role) => ({ roleid: role.roleid, privs: accessList(role.privs), special: isRoleSpecial(role) })).sort((a, b) => a.roleid.localeCompare(b.roleid));
}

export function normalizeAcls(list: PveAcl[] | null | undefined): AclRow[] {
  return (list ?? [])
    .map((entry) => ({ path: entry.path, ugid: entry.ugid, roleid: entry.roleid, type: getAclType(entry), propagate: entry.propagate !== false && entry.propagate !== 0 }))
    .sort((a, b) => `${a.path}:${a.ugid}:${a.roleid}`.localeCompare(`${b.path}:${b.ugid}:${b.roleid}`));
}

/** Case-insensitive text filter over a row's displayed values. */
export function matchesFilter(values: (string | undefined)[], filteringText: string) {
  const query = filteringText.trim().toLowerCase();
  if (!query) return true;
  return values.some((value) => (value ?? "").toLowerCase().includes(query));
}

/** Table header counter: "(n)", or "(selected/n)" when rows are selected. */
export function headerCounter(selected: number, total: number) {
  return selected > 0 ? `(${selected}/${total})` : `(${total})`;
}
