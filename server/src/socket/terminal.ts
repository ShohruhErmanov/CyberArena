// Brauzer terminali (xterm) <-> talabaning konteyneridagi bash. Faqat o'z faol sessiyasiga ulanish mumkin.
import { StringDecoder } from 'node:string_decoder';
import type { Duplex } from 'node:stream';
import type { Server, Socket } from 'socket.io';
import { activeTerminal, terminalBackend } from '../missions/terminal.js';

export function registerTerminal(_io: Server, socket: Socket) {
  let stream: Duplex | null = null;
  let current: { sessionId: string; execId: string } | null = null;
  const close = () => {
    stream?.destroy();
    stream = null;
    current = null;
  };

  socket.on('term:attach', async (p: { missionId?: string; cols?: number; rows?: number }, ack?: (r: { ok: boolean; error?: string }) => void) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      close();
      const s = typeof p?.missionId === 'string' ? await activeTerminal(socket.data.user.id, p.missionId) : null;
      if (!s) return reply({ ok: false, error: 'Faol terminal topilmadi' });
      const cols = Math.max(20, Math.min(300, Number(p.cols) || 80));
      const rows = Math.max(5, Math.min(120, Number(p.rows) || 24));
      const a = await terminalBackend().attach(s.id, cols, rows);
      stream = a.stream;
      current = { sessionId: s.id, execId: a.execId };
      const dec = new StringDecoder('utf8');
      a.stream.on('data', (d: Buffer) => socket.emit('term:out', dec.write(d)));
      a.stream.on('close', () => {
        if (stream === a.stream) {
          socket.emit('term:exit');
          close();
        }
      });
      a.stream.on('error', () => {});
      reply({ ok: true });
    } catch (e) {
      reply({ ok: false, error: (e as Error).message });
    }
  });

  socket.on('term:in', (d: unknown) => {
    if (stream && typeof d === 'string' && d.length <= 8192) stream.write(d);
  });

  let lastResize = 0;
  socket.on('term:resize', (p: { cols?: number; rows?: number }) => {
    if (!current || Date.now() - lastResize < 150) return;
    lastResize = Date.now();
    terminalBackend().resize(current.sessionId, current.execId, Number(p?.cols) || 80, Number(p?.rows) || 24).catch(() => {});
  });

  socket.on('term:detach', close);
  socket.on('disconnect', close);
}
