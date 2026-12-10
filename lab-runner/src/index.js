// CyberArena Lab Runner — the only component with Docker access.
// Creates one locked-down container + one internal (no-egress) network per lab session.
import http from 'node:http';
import crypto from 'node:crypto';

const TOKEN = process.env.RUNNER_TOKEN || '';
const IMAGE = process.env.LAB_IMAGE || 'cyberarena-lab:latest';
const GATEWAY = process.env.GATEWAY_CONTAINER || 'cyberarena-api';
const SOCKET = process.env.DOCKER_SOCKET || '/var/run/docker.sock';
const MEMORY = Number(process.env.LAB_MEMORY_MB || 256) * 1024 * 1024;
const CPUS = Number(process.env.LAB_CPUS || 0.5);
const MAX_SESSIONS = Number(process.env.MAX_SESSIONS || 40);
const TERM_IMAGE = process.env.TERM_IMAGE || 'cyberarena-term:latest';
const TERM_MEMORY = Number(process.env.TERM_MEMORY_MB || 128) * 1024 * 1024;
const MAX_TERMINALS = Number(process.env.MAX_TERMINALS || 30);
const ALLOWED_APPS = new Set(['vulnshop', 'vulnapi', 'vulnblog', 'vulnauth', 'vulnfiles', 'vulnbank']);

if (TOKEN.length < 16) {
  console.error('RUNNER_TOKEN must be set (>=16 chars)');
  process.exit(1);
}

function docker(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const req = http.request(
      { socketPath: SOCKET, method, path: `/v1.43${path}`, headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {} },
      (res) => {
        let buf = '';
        res.on('data', (c) => (buf += c));
        res.on('end', () => {
          const json = buf ? (() => { try { return JSON.parse(buf); } catch { return buf; } })() : null;
          if (res.statusCode >= 400 && res.statusCode !== 404 && res.statusCode !== 304) reject(new Error(`docker ${method} ${path}: ${res.statusCode} ${buf.slice(0, 200)}`));
          else resolve({ status: res.statusCode, body: json });
        });
      },
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

const safeId = (s) => /^[a-z0-9]{20,40}$/.test(s);
const names = (id) => ({ net: `ca-labnet-${id}`, ctr: `ca-lab-${id}` });

async function destroy(id) {
  const { net, ctr } = names(id);
  await docker('POST', `/networks/${net}/disconnect`, { Container: GATEWAY, Force: true }).catch(() => {});
  await docker('DELETE', `/containers/${ctr}?force=true&v=true`).catch(() => {});
  await docker('DELETE', `/networks/${net}`).catch(() => {});
}

async function create({ sessionId, app, flags, basePath, ttlSec }) {
  if (!safeId(sessionId)) throw Object.assign(new Error('bad session id'), { code: 400 });
  if (!ALLOWED_APPS.has(app)) throw Object.assign(new Error('unknown app'), { code: 400 });
  const running = await docker('GET', `/containers/json?filters=${encodeURIComponent(JSON.stringify({ label: ['cyberarena.lab=1'] }))}`);
  if (Array.isArray(running.body) && running.body.length >= MAX_SESSIONS) throw Object.assign(new Error('lab capacity reached'), { code: 503 });

  await destroy(sessionId);
  const { net, ctr } = names(sessionId);
  const expires = Math.floor(Date.now() / 1000) + Math.min(Number(ttlSec) || 3600, 4 * 3600);
  const labels = { 'cyberarena.lab': '1', 'cyberarena.session': sessionId, 'cyberarena.expires': String(expires) };

  // Internal network: no route to the internet or to other sessions.
  await docker('POST', '/networks/create', { Name: net, Driver: 'bridge', Internal: true, CheckDuplicate: true, Labels: labels });
  const c = await docker('POST', `/containers/create?name=${ctr}`, {
    Image: IMAGE,
    Env: [`LAB_APP=${app}`, `LAB_FLAGS=${JSON.stringify(flags || {})}`, `BASE_PATH=${basePath}`, 'CYBERARENA_LAB_SANDBOX=1', 'CYBERARENA_CONTAINER=1', 'PORT=8080'],
    User: 'node',
    Labels: labels,
    HostConfig: {
      NetworkMode: net,
      Memory: MEMORY,
      MemorySwap: MEMORY,
      NanoCpus: Math.round(CPUS * 1e9),
      PidsLimit: 128,
      ReadonlyRootfs: true,
      Tmpfs: { '/tmp': 'rw,noexec,nosuid,size=16m' },
      CapDrop: ['ALL'],
      SecurityOpt: ['no-new-privileges:true'],
      Privileged: false,
      Binds: [],
      AutoRemove: false,
      RestartPolicy: { Name: 'no' },
      LogConfig: { Type: 'json-file', Config: { 'max-size': '1m' } },
    },
  });
  if (c.status >= 400 || !c.body?.Id) throw new Error('container create failed');
  await docker('POST', `/containers/${c.body.Id}/start`);
  // Attach the gateway (API) so it can reach this session — and only via the gateway.
  await docker('POST', `/networks/${net}/connect`, { Container: GATEWAY });
  return { host: ctr, port: 8080, handle: c.body.Id.slice(0, 12) };
}

// ---------------------------------------------------------------------------
// Terminal sandboxes: one container per student mission session, NO network at all.
// The student shell runs as uid 1000; only setup/check execs (fixed commands) run as root.
// ---------------------------------------------------------------------------
const tname = (id) => `ca-term-${id}`;
const safeScenario = (s) => typeof s === 'string' && /^[a-z0-9-]{2,40}$/.test(s);
const safeTask = (s) => typeof s === 'string' && /^[a-z0-9-]{1,40}$/.test(s);
const execs = new Map(); // execId -> sessionId (resize uchun egalikni tekshirish)

/** Exec without TTY; returns { code, out } (stdout+stderr, demultiplexed). */
function execRun(container, cmd, { user = 'root', timeoutMs = 15000 } = {}) {
  return new Promise(async (resolve, reject) => {
    try {
      const ex = await docker('POST', `/containers/${container}/exec`, { User: user, Cmd: cmd, AttachStdout: true, AttachStderr: true, Tty: false });
      if (!ex.body?.Id) throw new Error('exec create failed');
      const data = JSON.stringify({ Detach: false, Tty: false });
      const req = http.request({ socketPath: SOCKET, method: 'POST', path: `/v1.43/exec/${ex.body.Id}/start`, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } }, (res) => {
        let buf = Buffer.alloc(0);
        res.on('data', (c) => { buf = Buffer.concat([buf, c]); if (buf.length > 256 * 1024) req.destroy(); });
        res.on('end', async () => {
          let out = '';
          for (let i = 0; i + 8 <= buf.length; ) { const n = buf.readUInt32BE(i + 4); out += buf.subarray(i + 8, i + 8 + n).toString('utf8'); i += 8 + n; }
          const info = await docker('GET', `/exec/${ex.body.Id}/json`);
          clearTimeout(t);
          resolve({ code: info.body?.ExitCode ?? -1, out: out.trim() });
        });
      });
      const t = setTimeout(() => { req.destroy(); reject(Object.assign(new Error('exec timeout'), { code: 504 })); }, timeoutMs);
      req.on('error', reject);
      req.end(data);
    } catch (e) { reject(e); }
  });
}

async function termRunning(id) {
  const r = await docker('GET', `/containers/${tname(id)}/json`);
  return r.status === 200 && r.body?.State?.Running && r.body?.Config?.Labels?.['cyberarena.term'] === '1';
}

async function termCreate({ sessionId, scenario, ttlSec }) {
  if (!safeId(sessionId)) throw Object.assign(new Error('bad session id'), { code: 400 });
  if (!safeScenario(scenario)) throw Object.assign(new Error('bad scenario'), { code: 400 });
  const running = await docker('GET', `/containers/json?filters=${encodeURIComponent(JSON.stringify({ label: ['cyberarena.term=1'] }))}`);
  if (Array.isArray(running.body) && running.body.length >= MAX_TERMINALS) throw Object.assign(new Error('terminal capacity reached'), { code: 503 });
  await docker('DELETE', `/containers/${tname(sessionId)}?force=true&v=true`).catch(() => {});
  const expires = Math.floor(Date.now() / 1000) + Math.min(Number(ttlSec) || 3600, 2 * 3600);
  const c = await docker('POST', `/containers/create?name=${tname(sessionId)}`, {
    Image: TERM_IMAGE,
    User: 'root',
    Hostname: 'ghost-lab',
    Labels: { 'cyberarena.term': '1', 'cyberarena.session': sessionId, 'cyberarena.expires': String(expires) },
    HostConfig: {
      NetworkMode: 'none',
      Memory: TERM_MEMORY,
      MemorySwap: TERM_MEMORY,
      NanoCpus: Math.round(0.25 * 1e9),
      PidsLimit: 64,
      ReadonlyRootfs: true,
      Tmpfs: { '/home/analyst': 'rw,nosuid,nodev,size=32m,mode=0755', '/tmp': 'rw,noexec,nosuid,nodev,size=16m', '/run/ca': 'rw,noexec,nosuid,nodev,size=1m,mode=0700' },
      CapDrop: ['ALL'],
      CapAdd: ['CHOWN', 'DAC_OVERRIDE', 'FOWNER'],
      SecurityOpt: ['no-new-privileges:true'],
      Privileged: false,
      Binds: [],
      RestartPolicy: { Name: 'no' },
      LogConfig: { Type: 'json-file', Config: { 'max-size': '256k' } },
    },
  });
  if (c.status >= 400 || !c.body?.Id) throw new Error('terminal create failed');
  await docker('POST', `/containers/${c.body.Id}/start`);
  const init = await execRun(c.body.Id, ['/usr/local/bin/ca-init', scenario], { timeoutMs: 30000 });
  if (init.code !== 0) {
    await docker('DELETE', `/containers/${c.body.Id}?force=true`).catch(() => {});
    throw new Error(`scenario init failed: ${init.out.slice(0, 200)}`);
  }
  return { handle: c.body.Id.slice(0, 12), expiresAt: expires };
}

async function termCheck(id, { task, answer }) {
  if (!safeId(id) || !safeTask(task)) throw Object.assign(new Error('bad request'), { code: 400 });
  if (!(await termRunning(id))) throw Object.assign(new Error('terminal not running'), { code: 404 });
  // Talaba javobi argv sifatida uzatiladi (shell yo'q), boshqaruv belgilari olib tashlanadi.
  const a = String(answer ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200);
  const r = await execRun(tname(id), ['/usr/local/bin/ca-check', task, a], { timeoutMs: 10000 });
  return { ok: r.code === 0, message: r.out.split('\n').slice(-3).join('\n').slice(0, 400) };
}

/** HTTP upgrade: client socket <-> docker exec (TTY) hijacked stream. */
async function termAttach(req, socket, id, cols, rows) {
  if (!(await termRunning(id))) throw Object.assign(new Error('terminal not running'), { code: 404 });
  const ex = await docker('POST', `/containers/${tname(id)}/exec`, {
    User: 'analyst', WorkingDir: '/home/analyst', Tty: true, AttachStdin: true, AttachStdout: true, AttachStderr: true,
    Env: ['TERM=xterm-256color', 'HOME=/home/analyst', 'LANG=C.UTF-8', 'USER=analyst'], Cmd: ['/bin/bash', '-l'],
  });
  const execId = ex.body?.Id;
  if (!execId) throw new Error('exec create failed');
  const data = JSON.stringify({ Detach: false, Tty: true });
  const dreq = http.request({ socketPath: SOCKET, method: 'POST', path: `/v1.43/exec/${execId}/start`, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), Connection: 'Upgrade', Upgrade: 'tcp' } });
  dreq.on('upgrade', (_res, dsock, head) => {
    execs.set(execId, id);
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: tcp\r\nConnection: Upgrade\r\nx-exec-id: ${execId}\r\n\r\n`);
    if (head?.length) socket.write(head);
    dsock.pipe(socket);
    socket.pipe(dsock);
    const done = () => { execs.delete(execId); dsock.destroy(); socket.destroy(); };
    dsock.on('close', done); socket.on('close', done); dsock.on('error', done); socket.on('error', done);
    docker('POST', `/exec/${execId}/resize?h=${rows}&w=${cols}`).catch(() => {});
  });
  dreq.on('response', (r) => { socket.end(`HTTP/1.1 ${r.statusCode} Bad Gateway\r\n\r\n`); });
  dreq.on('error', () => socket.destroy());
  dreq.end(data);
}

async function termResize(id, { execId, cols, rows }) {
  if (typeof execId !== 'string' || execs.get(execId) !== id) throw Object.assign(new Error('unknown exec'), { code: 404 });
  const c = Math.max(20, Math.min(300, Number(cols) || 80));
  const r = Math.max(5, Math.min(120, Number(rows) || 24));
  await docker('POST', `/exec/${execId}/resize?h=${r}&w=${c}`);
  return { ok: true };
}

async function reap() {
  const list = await docker('GET', `/containers/json?all=true&filters=${encodeURIComponent(JSON.stringify({ label: ['cyberarena.lab=1'] }))}`);
  const now = Math.floor(Date.now() / 1000);
  for (const c of Array.isArray(list.body) ? list.body : []) {
    const exp = Number(c.Labels?.['cyberarena.expires'] || 0);
    if (exp < now || c.State === 'exited') await destroy(c.Labels['cyberarena.session']);
  }
  const terms = await docker('GET', `/containers/json?all=true&filters=${encodeURIComponent(JSON.stringify({ label: ['cyberarena.term=1'] }))}`);
  for (const c of Array.isArray(terms.body) ? terms.body : []) {
    const exp = Number(c.Labels?.['cyberarena.expires'] || 0);
    if (exp < now || c.State === 'exited') await docker('DELETE', `/containers/${c.Id}?force=true&v=true`).catch(() => {});
  }
}
setInterval(() => reap().catch((e) => console.error('reap', e.message)), 30_000);

const authed = (req) => {
  const tok = String(req.headers['x-runner-token'] || '');
  return tok.length === TOKEN.length && crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(TOKEN));
};

function send(res, code, obj) {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(obj));
}

http
  .createServer(async (req, res) => {
    try {
      if (req.url === '/health') return send(res, 200, { ok: true });
      if (!authed(req)) return send(res, 401, { error: 'unauthorized' });
      let body = '';
      for await (const ch of req) {
        body += ch;
        if (body.length > 64 * 1024) return send(res, 413, { error: 'too large' });
      }
      const tm = req.url.match(/^\/terminals(?:\/([a-z0-9]+)(?:\/(check|resize))?)?$/);
      if (tm) {
        const b = JSON.parse(body || '{}');
        if (req.method === 'POST' && !tm[1]) return send(res, 201, await termCreate(b));
        if (req.method === 'POST' && tm[2] === 'check') return send(res, 200, await termCheck(tm[1], b));
        if (req.method === 'POST' && tm[2] === 'resize') return send(res, 200, await termResize(tm[1], b));
        if (req.method === 'GET' && tm[1] && !tm[2] && safeId(tm[1])) return send(res, 200, { running: await termRunning(tm[1]) });
        if (req.method === 'DELETE' && tm[1] && !tm[2] && safeId(tm[1])) {
          await docker('DELETE', `/containers/${tname(tm[1])}?force=true&v=true`).catch(() => {});
          return send(res, 200, { ok: true });
        }
        return send(res, 405, { error: 'method not allowed' });
      }
      const m = req.url.match(/^\/sessions(?:\/([a-z0-9]+))?$/);
      if (!m) return send(res, 404, { error: 'not found' });
      if (req.method === 'POST' && !m[1]) return send(res, 201, await create(JSON.parse(body || '{}')));
      if (req.method === 'DELETE' && m[1] && safeId(m[1])) {
        await destroy(m[1]);
        return send(res, 200, { ok: true });
      }
      send(res, 405, { error: 'method not allowed' });
    } catch (e) {
      console.error(e.message);
      send(res, e.code || 500, { error: e.message });
    }
  })
  .on('upgrade', async (req, socket) => {
    try {
      const u = new URL(req.url, 'http://runner');
      const m = u.pathname.match(/^\/terminals\/([a-z0-9]+)\/attach$/);
      if (!authed(req) || !m || !safeId(m[1])) return socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
      const cols = Math.max(20, Math.min(300, Number(u.searchParams.get('cols')) || 80));
      const rows = Math.max(5, Math.min(120, Number(u.searchParams.get('rows')) || 24));
      await termAttach(req, socket, m[1], cols, rows);
    } catch (e) {
      console.error('attach', e.message);
      socket.end(`HTTP/1.1 ${e.code || 500} Error\r\n\r\n`);
    }
  })
  .listen(7070, () => console.log('lab-runner on :7070'));
