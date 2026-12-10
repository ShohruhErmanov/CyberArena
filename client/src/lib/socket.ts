import { io, type Socket } from 'socket.io-client';
import { tokenStore } from './api';

let socket: Socket | null = null;

export function connectSocket() {
  const token = tokenStore.get();
  if (!token) return null;
  if (socket?.connected || socket?.active) return socket;
  socket = io({ auth: { token }, transports: ['websocket', 'polling'] });
  return socket;
}
export const getSocket = () => socket ?? connectSocket();
export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
export function emitAck<T = any>(event: string, data: unknown): Promise<T> {
  return new Promise((resolve) => {
    const s = getSocket();
    if (!s) return resolve({ error: 'Serverga ulanmagan' } as T);
    s.timeout(8000).emit(event, data, (err: unknown, res: T) => resolve(err ? ({ error: 'Server javob bermadi' } as T) : res));
  });
}
