/**
 * Reachability of cluster nodes, learned from responses that pass through the API proxy.
 *
 * Proxmox forwards /nodes/{node}/... requests to that node. When the node is down, each request
 * holds a Proxmox API worker for about 30 seconds before failing with 595/596, and other requests
 * queue behind it. The proxy uses this module to answer GET requests for unreachable nodes at once.
 *
 * Sources, newest wins:
 * - /cluster/status and /nodes responses (online flags for every node);
 * - 595/596 responses or timeouts for a node path (the node is unreachable);
 * - any other response for a node path (the node answered, so it is reachable).
 *
 * Marks expire, so a node that comes back is retried even when no status list is fetched.
 */

const OFFLINE_TTL_MS = 60_000;
const UNREACHABLE_TTL_MS = 30_000;
const NODE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9.-]{0,62}$/;

const NODE_LIST_MAX_AGE_MS = 15_000;

const unreachableUntil = new Map<string, number>();
let nodeListCheckedAt = 0;

function now() {
  return Date.now();
}

/** The node a proxied API path targets: ["nodes", "pve1", "qemu"] -> "pve1". */
export function nodeFromPath(path: readonly string[]): string | null {
  if (path[0] !== "nodes" || path.length < 2) return null;
  const node = path[1];
  return NODE_NAME.test(node) ? node : null;
}

export function isNodeUnreachable(node: string): boolean {
  const until = unreachableUntil.get(node);
  if (until === undefined) return false;
  if (until > now()) return true;
  unreachableUntil.delete(node);
  return false;
}

export function markNodeUnreachable(node: string, ttl = UNREACHABLE_TTL_MS) {
  unreachableUntil.set(node, now() + ttl);
}

export function markNodeReachable(node: string) {
  unreachableUntil.delete(node);
}

/** True when node states came from a node list recently enough to trust without asking again. */
export function nodeStatesFresh(): boolean {
  return now() - nodeListCheckedAt < NODE_LIST_MAX_AGE_MS;
}

/** Record a node list check, including a failed one, so a down API isn't asked again at once. */
export function markNodeStatesChecked() {
  nodeListCheckedAt = now();
}

/** Update node marks from a /cluster/status or /nodes response body. Unknown shapes are ignored. */
export function learnNodeStates(path: readonly string[], payload: unknown) {
  const data = payload && typeof payload === "object" ? (payload as { data?: unknown }).data : undefined;
  if (!Array.isArray(data)) return;
  const statusList = path.length === 2 && path[0] === "cluster" && path[1] === "status";
  const nodeList = path.length === 1 && path[0] === "nodes";
  if (!statusList && !nodeList) return;
  for (const entry of data) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as { type?: unknown; name?: unknown; node?: unknown; online?: unknown; status?: unknown };
    const name = statusList ? (item.type === "node" ? item.name : undefined) : item.node;
    if (typeof name !== "string" || !NODE_NAME.test(name)) continue;
    // /nodes reports "unknown" while the cluster file system has no data yet: leave those alone.
    const online = statusList ? item.online === 1 || item.online === true : item.status === "online";
    const offline = statusList ? !online : item.status === "offline";
    if (online) markNodeReachable(name);
    else if (offline) markNodeUnreachable(name, OFFLINE_TTL_MS);
  }
  markNodeStatesChecked();
}

/** Forget every mark (tests). */
export function resetNodeHealth() {
  unreachableUntil.clear();
  nodeListCheckedAt = 0;
}
