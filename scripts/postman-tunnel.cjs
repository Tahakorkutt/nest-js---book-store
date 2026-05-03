/* Postman Web (Cloud Agent): localhost'a erisemez; bu script public HTTPS URL acar. */
const fs = require('fs');
const path = require('path');
const localtunnel = require('localtunnel');

function readPortFromEnvFile() {
  const envPath = path.join(__dirname, '..', '.env');
  try {
    const text = fs.readFileSync(envPath, 'utf8');
    const m = text.match(/^\s*PORT\s*=\s*(\d+)/m);
    if (m) return parseInt(m[1], 10);
  } catch {
    /* yok */
  }
  return null;
}

(async () => {
  const fromFile = readPortFromEnvFile();
  const fromShell = process.env.PORT ? parseInt(process.env.PORT, 10) : NaN;
  const port =
    Number.isFinite(fromShell) && fromShell > 0
      ? fromShell
      : fromFile && fromFile > 0
        ? fromFile
        : 3000;

  console.log(`Tünel -> http://127.0.0.1:${port} (önce bu portta API çalışıyor olmalı: npm run dev)\n`);

  const tunnel = await localtunnel({ port });

  console.log('Postman Web için Base URL (Cloud Agent seçili olsun):\n');
  console.log(`  ${tunnel.url}/api\n`);
  console.log('Örnek: POST ' + tunnel.url + '/api/auth/login\n');

  tunnel.on('close', () => process.exit(0));
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
