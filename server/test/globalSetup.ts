import { execSync } from 'node:child_process';

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgresql://cyberarena:cyberarena@localhost:5433/cyberarena_test';
  execSync('npx prisma db push --force-reset --skip-generate --accept-data-loss', { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
  execSync('npx tsx prisma/seed.ts', { env: { ...process.env, DATABASE_URL: url, NODE_ENV: 'test' }, stdio: 'pipe' });
}
