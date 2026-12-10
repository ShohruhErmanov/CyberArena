import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';

export interface LabStartSpec {
  sessionId: string;
  app: string;
  flags: Record<string, string>;
  basePath: string;
  ttlSec: number;
}
export interface LabTarget {
  host: string;
  port: number;
  handle: string;
}
export interface LabDriver {
  name: string;
  start(spec: LabStartSpec): Promise<LabTarget>;
  stop(sessionId: string, handle?: string | null): Promise<void>;
}

async function waitForPort(host: string, port: number, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const ok = await new Promise<boolean>((resolve) => {
      const s = net.connect(port, host, () => {
        s.end();
        resolve(true);
      });
      s.on('error', () => resolve(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Lab did not become ready');
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const port = (srv.address() as net.AddressInfo).port;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

/**
 * DEVELOPMENT ONLY. Runs lab apps as local child processes bound to 127.0.0.1.
 * Lab apps simulate dangerous primitives (virtual filesystem, self-only SSRF),
 * but this driver provides no container isolation, so it is refused in production.
 */
class ProcessDriver implements LabDriver {
  name = 'process';
  private procs = new Map<string, ChildProcess>();

  async start(spec: LabStartSpec): Promise<LabTarget> {
    if (config.isProd) throw new Error('Process lab driver is disabled in production');
    const port = await freePort();
    const here = path.dirname(fileURLToPath(import.meta.url));
    const entry = path.resolve(here, '../../../labs/server.js');
    const child = spawn(process.execPath, [entry], {
      env: {
        PATH: process.env.PATH,
        PORT: String(port),
        HOST: '127.0.0.1',
        LAB_APP: spec.app,
        LAB_FLAGS: JSON.stringify(spec.flags),
        BASE_PATH: spec.basePath,
        CYBERARENA_LAB_SANDBOX: '1',
        NODE_ENV: 'development',
      },
      stdio: 'ignore',
    });
    this.procs.set(spec.sessionId, child);
    child.on('exit', () => this.procs.delete(spec.sessionId));
    setTimeout(() => this.stop(spec.sessionId), spec.ttlSec * 1000).unref();
    await waitForPort('127.0.0.1', port);
    return { host: '127.0.0.1', port, handle: String(child.pid) };
  }

  async stop(sessionId: string) {
    const p = this.procs.get(sessionId);
    if (p) {
      p.kill();
      this.procs.delete(sessionId);
    }
  }
}

/** Production driver: delegates to the isolated lab-runner service (only it holds the Docker socket). */
class DockerDriver implements LabDriver {
  name = 'docker';
  private async call(method: string, p: string, body?: unknown) {
    const r = await fetch(`${config.labRunnerUrl}${p}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-runner-token': config.labRunnerToken },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) throw new Error(String(data.error ?? `runner ${r.status}`));
    return data;
  }
  async start(spec: LabStartSpec): Promise<LabTarget> {
    const d = await this.call('POST', '/sessions', spec);
    await waitForPort(String(d.host), Number(d.port), 20000);
    return { host: String(d.host), port: Number(d.port), handle: String(d.handle) };
  }
  async stop(sessionId: string) {
    await this.call('DELETE', `/sessions/${encodeURIComponent(sessionId)}`);
  }
}

export const labDriver: LabDriver = config.labDriver === 'docker' ? new DockerDriver() : new ProcessDriver();
