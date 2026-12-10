import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { createSocketServer } from './socket/index.js';
import { createGateway } from './gateway.js';
import { prisma } from './lib/prisma.js';
import { startSweeper } from './services/labs.js';
import { startTeacherLabSweeper } from './teacherLabs.js';
import { startTerminalSweeper } from './missions/terminal.js';
import { seed } from './seed.js';

async function main() {
  if (process.env.SEED_ON_START === '1') await seed();
  // Process-driver children die with the server; close their stale DB sessions.
  await prisma.labSession.updateMany({ where: { status: 'RUNNING', driver: 'process' }, data: { status: 'STOPPED', endedAt: new Date() } });

  const server = http.createServer(createApp());
  createSocketServer(server);
  server.listen(config.port, () => console.log(`API listening on :${config.port} (lab driver: ${config.labDriver})`));

  createGateway().listen(config.gatewayPort, () => console.log(`Lab gateway listening on :${config.gatewayPort}`));
  startSweeper();
  startTeacherLabSweeper();
  startTerminalSweeper();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
