import http from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createSocketServer } from '../src/socket/index.js';
import { createGateway } from '../src/gateway.js';

export async function startServers() {
  const server = http.createServer(createApp());
  createSocketServer(server);
  const gateway = createGateway();
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  await new Promise<void>((r) => gateway.listen(0, '127.0.0.1', r));
  return {
    server,
    gateway,
    apiUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    gatewayUrl: `http://127.0.0.1:${(gateway.address() as AddressInfo).port}`,
    close: () => Promise.all([new Promise((r) => server.close(r)), new Promise((r) => gateway.close(r))]),
  };
}

export async function login(app: http.Server, loginName: string, password: string) {
  const r = await request(app).post('/api/auth/login').send({ login: loginName, password });
  if (r.status !== 200) throw new Error(`login failed ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.token as string;
}
