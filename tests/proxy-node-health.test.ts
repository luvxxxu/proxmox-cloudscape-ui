// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPveSession } from '@/app/lib/pve-session';
import { GET } from '@/app/api/proxmox/[...path]/route';
import { resetNodeHealth } from '@/app/lib/proxmox-node-health';

const mockFetch = vi.fn();
const cookie = `pve-session=${createPveSession({ ticket: 'PVE:root@pam:auth', csrfToken: 'csrf', username: 'root@pam' })}`;

function get(path: string, signal?: AbortSignal) {
  const request = new NextRequest(`http://localhost:3000/api/proxmox/${path}`, { headers: { host: 'localhost:3000', cookie }, signal });
  return GET(request, { params: Promise.resolve({ path: path.split('?')[0].split('/') }) });
}
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data }), { status, headers: { 'content-type': 'application/json;charset=UTF-8' } });
}
function upstreamPaths() {
  return mockFetch.mock.calls.map(([url]) => new URL(String(url)).pathname.replace('/api2/json/', ''));
}

beforeEach(() => {
  resetNodeHealth();
  vi.stubGlobal('fetch', mockFetch);
  mockFetch.mockReset();
  vi.stubEnv('PROXMOX_HOST', 'https://pve.example:8006');
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe('Proxmox proxy node health', () => {
  it('answers requests for an offline node at once instead of forwarding them', async () => {
    mockFetch.mockImplementation(async (url: string) => (String(url).endsWith('/nodes')
      ? json([{ node: 'pve1', status: 'online' }, { node: 'pve2', status: 'offline' }])
      : json({ uptime: 1 })));
    const offline = await get('nodes/pve2/status');
    expect(offline.status).toBe(595);
    expect((await offline.json()).error).toContain('pve2');
    expect((await get('nodes/pve1/status')).status).toBe(200);
    // One node list check, then only the online node's request.
    expect(upstreamPaths()).toEqual(['nodes', 'nodes/pve1/status']);
  });

  it('learns from cluster status responses without asking for the node list again', async () => {
    mockFetch.mockResolvedValueOnce(json([{ type: 'cluster', name: 'lab' }, { type: 'node', name: 'pve1', online: 1 }, { type: 'node', name: 'pve2', online: 0 }]));
    expect((await get('cluster/status')).status).toBe(200);
    expect((await get('nodes/pve2/network')).status).toBe(595);
    expect(upstreamPaths()).toEqual(['cluster/status']);
  });

  it('pauses a node after Proxmox reports it unreachable, then tries it again later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    mockFetch
      .mockResolvedValueOnce(json([{ node: 'pve2', status: 'unknown' }]))
      .mockResolvedValueOnce(new Response('{"data":null}', { status: 595, headers: { 'content-type': 'application/json' } }));
    expect((await get('nodes/pve2/storage')).status).toBe(595);
    expect((await get('nodes/pve2/storage')).status).toBe(595);
    expect(mockFetch).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(31_000);
    mockFetch
      .mockResolvedValueOnce(json([{ node: 'pve2', status: 'online' }]))
      .mockResolvedValueOnce(json([]));
    expect((await get('nodes/pve2/storage')).status).toBe(200);
  });

  it('still forwards node requests when the node list is unavailable', async () => {
    mockFetch
      .mockRejectedValueOnce(Object.assign(new Error('timeout'), { name: 'TimeoutError' }))
      .mockResolvedValueOnce(json({ uptime: 1 }));
    expect((await get('nodes/pve1/status')).status).toBe(200);
    expect(upstreamPaths()).toEqual(['nodes', 'nodes/pve1/status']);
  });
});

describe('Proxmox proxy request sharing', () => {
  it('sends identical concurrent reads once and gives each caller the full body', async () => {
    let release: (value: Response) => void = () => {};
    mockFetch.mockReturnValueOnce(new Promise<Response>((resolve) => { release = resolve; }));
    const first = get('cluster/resources?type=vm');
    const second = get('cluster/resources?type=vm');
    await Promise.resolve();
    release(json([{ vmid: 100 }]));
    const [a, b] = await Promise.all([first, second]);
    expect(await a.json()).toEqual({ data: [{ vmid: 100 }] });
    expect(await b.json()).toEqual({ data: [{ vmid: 100 }] });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('sends reads again once the earlier one has finished', async () => {
    mockFetch.mockImplementation(async () => json([]));
    await get('cluster/resources');
    await get('cluster/resources');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('does not log a failure when the browser cancels a download', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const controller = new AbortController();
    mockFetch.mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      if (init.signal?.aborted) reject(init.signal.reason);
      init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
    }));
    const pending = get('cluster/backup-info?download=1', controller.signal);
    controller.abort();
    expect((await pending).status).toBe(499);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
