function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (!v) throw new Error(`Missing env ${name}`);
  return v;
}

const isProd = process.env.NODE_ENV === 'production';

export const config = {
  isProd,
  isTest: process.env.NODE_ENV === 'test',
  port: Number(process.env.PORT ?? 4000),
  gatewayPort: Number(process.env.GATEWAY_PORT ?? 4100),
  gatewayPublicUrl: process.env.GATEWAY_PUBLIC_URL ?? 'http://127.0.0.1:4100',
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(','),
  jwtSecret: req('JWT_SECRET', isProd ? undefined : 'dev-jwt-secret-not-for-production'),
  flagSecret: req('FLAG_SECRET', isProd ? undefined : 'dev-flag-secret-not-for-production'),
  gatewaySecret: req('LAB_GATEWAY_SECRET', isProd ? undefined : 'dev-gateway-secret-not-for-prod'),
  redisUrl: process.env.REDIS_URL,
  labDriver: (process.env.LAB_DRIVER ?? 'process') as 'process' | 'docker',
  labRunnerUrl: process.env.LAB_RUNNER_URL ?? 'http://lab-runner:7070',
  labRunnerToken: process.env.LAB_RUNNER_TOKEN ?? 'change-me-runner-token',
  labSessionMinutes: Number(process.env.LAB_SESSION_MINUTES ?? 60),
};

if (config.isProd) {
  for (const s of [config.jwtSecret, config.flagSecret, config.gatewaySecret]) {
    if (s.length < 24 || s.startsWith('change-me')) throw new Error('Refusing to start: weak production secret');
  }
  // Vulnerable lab code may never run inside the platform process in production.
  if (config.labDriver !== 'docker') throw new Error('Refusing to start: production requires LAB_DRIVER=docker');
}
