// CyberArena lab entrypoint. INTENTIONALLY VULNERABLE educational applications.
// Runs only inside an isolated lab sandbox started by the CyberArena lab runner.
import express from 'express';

if (process.env.CYBERARENA_LAB_SANDBOX !== '1') {
  console.error("Ishga tushirilmadi: zaif labolar faqat CyberArena izolyatsiyalangan muhitida ishlaydi.");
  process.exit(1);
}
if (process.env.NODE_ENV === 'production' && process.env.CYBERARENA_CONTAINER !== '1') {
  console.error("Ishga tushirilmadi: zaif labolar hech qachon production server jarayonida ishlamaydi.");
  process.exit(1);
}

const APPS = ['vulnshop', 'vulnapi', 'vulnblog', 'vulnauth', 'vulnfiles', 'vulnbank'];
const appName = process.env.LAB_APP;
if (!APPS.includes(appName)) {
  console.error('Unknown LAB_APP');
  process.exit(1);
}

const BASE = (process.env.BASE_PATH || '').replace(/\/$/, '');
const PORT = Number(process.env.PORT || 8080);
const FLAGS = JSON.parse(process.env.LAB_FLAGS || '{}');
const ctx = { BASE, PORT, flag: (slug) => FLAGS[slug] || 'CA{flag_unavailable}' };

const mod = await import(`./apps/${appName}.js`);
const router = await mod.default(ctx);

const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => res.send('ok'));
app.use(BASE || '/', router);
app.use((_req, res) => res.status(404).send('Topilmadi'));
app.listen(PORT, process.env.HOST || '0.0.0.0', () => console.log(`${appName} lab on :${PORT}${BASE}`));
