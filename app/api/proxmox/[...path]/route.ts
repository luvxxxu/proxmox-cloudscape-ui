import { type NextRequest } from 'next/server';
import { PVE_SESSION_COOKIE, parsePveSession, type PveSession } from '@/app/lib/pve-session';
import { proxmoxUrl, requestTimeout, requireSameOrigin, upstreamError, upstreamHeaders } from '@/app/lib/proxmox-server';
import { proxmoxRequestBody } from '@/app/lib/proxmox-request-body';
import { isNodeUnreachable, learnNodeStates, markNodeReachable, markNodeStatesChecked, markNodeUnreachable, nodeFromPath, nodeStatesFresh } from '@/app/lib/proxmox-node-health';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Context = { params: Promise<{ path: string[] }> };

const FORWARDED_RESPONSE_HEADERS = ['content-type', 'content-disposition', 'content-range', 'accept-ranges', 'retry-after'];
// Proxmox answers 595/596 when it can't reach the node a request was forwarded to.
const NODE_UNREACHABLE_STATUSES = new Set([595, 596]);
// Shared JSON responses are buffered; larger or non-JSON bodies are streamed to one caller.
const MAX_SHARED_BODY_BYTES = 4 * 1024 * 1024;
// The node list is read from the cluster file system and answers fast even when nodes are down.
const NODE_LIST_TIMEOUT_MS = 3000;

interface BufferedResponse { kind: 'buffered'; status: number; headers: [string, string][]; body: Uint8Array }
interface StreamedResponse { kind: 'streamed'; response: Response }
type UpstreamResult = BufferedResponse | StreamedResponse;

/**
 * Identical GET requests from the same session that are in flight at the same time share one
 * upstream request. Pages, the shell, and polling often ask for the same list at once, and every
 * duplicate would otherwise occupy a Proxmox API worker. Entries live only while the request runs.
 */
const inFlight = new Map<string, Promise<UpstreamResult>>();

let nodeListRefresh: Promise<void> | null = null;

/**
 * Before a request is forwarded to a node, make sure the node's state is known. A request to a
 * node that is down would otherwise hold a Proxmox worker for 30 seconds before it fails.
 */
async function ensureNodeStates(session: PveSession): Promise<void> {
  if (nodeStatesFresh()) return;
  nodeListRefresh ??= (async () => {
    try {
      const response = await fetch(proxmoxUrl('nodes'), {
        method: 'GET', headers: upstreamHeaders(session, 'GET'), cache: 'no-store', redirect: 'manual',
        signal: AbortSignal.timeout(NODE_LIST_TIMEOUT_MS),
      });
      if (response.ok) learnNodeStates(['nodes'], await response.json());
      else await response.body?.cancel();
    } catch { /* States stay unknown: requests are forwarded as usual. */ } finally {
      markNodeStatesChecked();
      nodeListRefresh = null;
    }
  })();
  await nodeListRefresh;
}

function responseHeaders(source: Headers): Headers {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = source.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}

function nodeUnreachable(node: string): Response {
  return Response.json(
    { error: `Node ${node} is offline or unreachable. Requests to it are paused for a short time.` },
    { status: 595, headers: { 'Cache-Control': 'no-store', 'X-Node-Unreachable': '1' } },
  );
}

function recordNodeOutcome(node: string | null, status: number) {
  if (!node) return;
  if (NODE_UNREACHABLE_STATUSES.has(status)) markNodeUnreachable(node);
  else if (status < 500) markNodeReachable(node);
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

function requestTimeoutMs(uploading: boolean): number {
  const value = uploading ? Number(process.env.PROXMOX_UPLOAD_TIMEOUT_MS || 7200000) : Number(process.env.PROXMOX_REQUEST_TIMEOUT_MS || 60000);
  return Number.isFinite(value) && value > 0 ? value : 60000;
}

async function fetchShareable(url: string, session: PveSession, path: string[], node: string | null): Promise<UpstreamResult> {
  const headers = upstreamHeaders(session, 'GET');
  // The shared request isn't tied to one caller's connection: another caller may still be waiting.
  const response = await fetch(url, { method: 'GET', headers, cache: 'no-store', redirect: 'manual', signal: requestTimeout(undefined, requestTimeoutMs(false)) });
  recordNodeOutcome(node, response.status);
  const length = Number(response.headers.get('content-length'));
  const json = response.headers.get('content-type')?.includes('application/json');
  if (!json || (Number.isFinite(length) && length > MAX_SHARED_BODY_BYTES) || (response.status >= 300 && response.status < 400)) {
    return { kind: 'streamed', response };
  }
  const body = new Uint8Array(await response.arrayBuffer());
  if (response.ok) {
    try { learnNodeStates(path, JSON.parse(new TextDecoder().decode(body))); } catch { /* Not a node list. */ }
  }
  return { kind: 'buffered', status: response.status, headers: [...response.headers], body };
}

function toResponse(result: UpstreamResult): Response {
  if (result.kind === 'buffered') {
    return new Response(result.body.slice(), { status: result.status, headers: responseHeaders(new Headers(result.headers)) });
  }
  const { response } = result;
  if (response.status >= 300 && response.status < 400) {
    void response.body?.cancel();
    return Response.json({ error: 'Unexpected Proxmox redirect' }, { status: 502 });
  }
  return new Response(response.body, { status: response.status, headers: responseHeaders(response.headers) });
}

async function proxyGet(request: NextRequest, session: PveSession, path: string[]): Promise<Response> {
  const node = nodeFromPath(path);
  if (node) await ensureNodeStates(session);
  if (node && isNodeUnreachable(node)) return nodeUnreachable(node);
  const url = proxmoxUrl(path.map(encodeURIComponent).join('/') + request.nextUrl.search);
  const ranged = request.headers.has('range') || request.headers.has('if-range');
  const download = request.nextUrl.searchParams.has('download');
  if (ranged || download) return proxyStreaming(request, session, path, node);

  const key = `${session.ticket}\n${url}`;
  let shared = inFlight.get(key);
  let owner = false;
  if (!shared) {
    owner = true;
    shared = fetchShareable(url, session, path, node);
    inFlight.set(key, shared);
    shared.then(() => inFlight.delete(key), () => inFlight.delete(key));
  }
  try {
    const result = await shared;
    // A streamed body can be read only once: later callers make their own request.
    if (result.kind === 'streamed' && !owner) return proxyStreaming(request, session, path, node);
    return toResponse(result);
  } catch (error) {
    if (node && isTimeout(error)) markNodeUnreachable(node);
    return upstreamError(error);
  }
}

async function proxyStreaming(request: NextRequest, session: PveSession, path: string[], node: string | null): Promise<Response> {
  const headers = upstreamHeaders(session, request.method);
  for (const name of ['content-type', 'range', 'if-range']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Stream uploads and downloads. Never replay state-changing operations after an ambiguous failure.
  const uploading = request.headers.get('content-type')?.startsWith('multipart/form-data') === true;
  const signal = requestTimeout(request, requestTimeoutMs(uploading));
  const options: RequestInit & { duplex?: 'half' } = {
    method: request.method, headers, cache: 'no-store', redirect: 'manual',
    signal,
  };
  try {
    if (!['GET', 'HEAD'].includes(request.method)) {
      const framed = await proxmoxRequestBody(request, headers, signal);
      if (framed instanceof Response) return framed;
      Object.assign(options, framed);
    }
    const response = await fetch(proxmoxUrl(path.map(encodeURIComponent).join('/') + request.nextUrl.search), options);
    recordNodeOutcome(node, response.status);
    return toResponse({ kind: 'streamed', response });
  } catch (error) {
    // The browser left (navigation or a closed tab): nobody reads this response, so don't log it as a failure.
    if (request.signal.aborted) return new Response(null, { status: 499 });
    if (node && isTimeout(error)) markNodeUnreachable(node);
    return upstreamError(error);
  }
}

async function proxyRequest(request: NextRequest, { params }: Context) {
  const session = parsePveSession(request.cookies.get(PVE_SESSION_COOKIE)?.value);
  if (!session) return Response.json({ error: 'Authentication required' }, { status: 401 });
  if (!['GET', 'HEAD'].includes(request.method)) {
    const rejected = requireSameOrigin(request);
    if (rejected) return rejected;
  }
  const { path } = await params;
  if (!path.length || path.some((segment) => !segment || segment === '.' || segment === '..' || /[\\\r\n\0]/.test(segment))) {
    return Response.json({ error: 'Invalid API path' }, { status: 400 });
  }
  try {
    if (request.method === 'GET') return await proxyGet(request, session, path);
    if (request.method === 'HEAD') {
      const node = nodeFromPath(path);
      if (node) await ensureNodeStates(session);
      if (node && isNodeUnreachable(node)) return nodeUnreachable(node);
    }
    return await proxyStreaming(request, session, path, nodeFromPath(path));
  } catch (error) { return upstreamError(error); }
}

export const GET = proxyRequest;
export const HEAD = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const DELETE = proxyRequest;
export const PATCH = proxyRequest;
