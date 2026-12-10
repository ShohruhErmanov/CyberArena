# CYBERARENA — IT Live Academy

**Hack. Learn. Compete. Earn.** Cybersecurity education & competition platform for small cohorts (10–30 students).

## Stack
React + TS + Vite + Tailwind · Express + TS · PostgreSQL + Prisma · Socket.IO · Redis · Docker lab runner · Vitest

```
server/      API, lab gateway (separate origin), Socket.IO live battles, Prisma schema & seed
client/      React app (student / mentor / admin)
labs/        Intentionally vulnerable apps: vulnshop, vulnapi, vulnblog, vulnauth, vulnfiles, vulnbank
lab-runner/  Only service with Docker access; one locked-down container + internal network per session
```

## Local development
```bash
cp .env.example .env
npm install
npm run dev:db                         # postgres + redis in Docker
npm run db:push -w server && npm run db:seed -w server
npm run dev:server                     # API :4010, lab gateway :4110
npm run dev:client                     # http://localhost:5173
```
Dev accounts (seeded in non-production only): `admin / Admin123!`, `mentor / Mentor123!`, `alice|bob|carol|dave / Student123!`.

Dev uses `LAB_DRIVER=process` (labs as local child processes on 127.0.0.1, no container isolation). The API refuses this driver when `NODE_ENV=production`.

## Docker deployment (isolated labs)
```bash
cp .env.docker.example .env.docker     # fill in strong random secrets
docker compose -p cyberarena-prod --env-file .env.docker --profile build build
docker compose -p cyberarena-prod --env-file .env.docker up -d
```
Web: `http://localhost:${WEB_PORT}` · Lab gateway: `${GATEWAY_PUBLIC_URL}` (must be a different origin). First admin comes from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

**Lab isolation:** per-session container (256 MB RAM, 0.5 CPU, 128 PIDs, read-only rootfs, `cap-drop ALL`, `no-new-privileges`, non-root), per-session `internal` network (no egress, no cross-session traffic), no host mounts, no Docker socket, TTL reaper + API sweeper, access only through the authenticated gateway which verifies the DB session on every request. Lab apps refuse to start outside the sandbox. Flags are per-student HMACs, so they cannot be shared.

## Tests
```bash
npm test     # needs postgres from dev:db; uses database cyberarena_test
```
Covers auth/roles, flag verification & duplicate-XP (incl. concurrent), lab gateway isolation & per-user flags, bug-bounty workflow & double-reward guards, leaderboards, multiplayer live battle, and solvability of all 21 lab challenges.

## Scoring
Difficulty XP: Beginner 100 · Easy 150 · Medium 300 · Hard 500 · Expert 800 · Elite 1200.
Bounty: Critical 1000 · High 700 · Medium 400 · Low 200 · Info 50 BP; quality bonuses +50/+25/+25 XP.
Live battle: correct = 50% base + up to 50% speed bonus; XP = points ÷ 20. All XP flows through an idempotent ledger (`XPTransaction @@unique(userId, source, refId)`).
