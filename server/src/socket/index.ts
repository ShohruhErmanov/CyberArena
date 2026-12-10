import type http from 'node:http';
import { Server } from 'socket.io';
import { config } from '../config.js';
import { verifyToken } from '../lib/auth.js';
import { setIo } from '../lib/realtime.js';
import { registerBattle } from './battle.js';
import { registerTerminal } from './terminal.js';

export function createSocketServer(server: http.Server) {
  const io = new Server(server, { cors: { origin: config.corsOrigin }, path: '/socket.io' });
  io.use(async (socket, next) => {
    try {
      const token = String(socket.handshake.auth?.token ?? '');
      socket.data.user = await verifyToken(token);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });
  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.user.id}`);
    registerBattle(io, socket);
    registerTerminal(io, socket);
  });
  setIo(io);
  return io;
}
