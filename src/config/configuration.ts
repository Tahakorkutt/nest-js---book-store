/** exp yokken DB / JwtUser için sentinel (yaklaşık 2099). */
export const JWT_FAR_FUTURE_EXP_SEC = Math.floor(
  new Date('2099-12-31T23:59:59Z').getTime() / 1000,
);

export default () => ({
  port: parseInt(process.env.PORT ?? '3000', 10),
  jwt: {
    secret: process.env.JWT_SECRET ?? 'dev-only-change-me',
    /**
     * Saniye cinsinden ömür. `0`, boş veya tanımsız = süresiz (JWT’de exp yok).
     * Pozitif örnek: 604800 = 7 gün. `JWT_EXPIRES_IN` "7d" gibi değer desteklenir.
     */
    expiresSeconds: parseJwtExpiresSeconds(
      process.env.JWT_EXPIRES_SECONDS,
      process.env.JWT_EXPIRES_IN,
    ),
  },
});

function parseJwtExpiresSeconds(
  secondsEnv: string | undefined,
  legacyEnv: string | undefined,
): number | null {
  if (secondsEnv != null && secondsEnv !== '') {
    const n = parseInt(secondsEnv, 10);
    if (n === 0) return null;
    if (Number.isFinite(n) && n > 0) return n;
  }
  if (legacyEnv != null && legacyEnv !== '') {
    const m = /^(\d+)([smhd])$/i.exec(legacyEnv.trim());
    if (m) {
      const v = parseInt(m[1], 10);
      const u = m[2].toLowerCase();
      const mult =
        u === 's' ? 1 : u === 'm' ? 60 : u === 'h' ? 3600 : u === 'd' ? 86400 : 0;
      if (mult && Number.isFinite(v) && v > 0) return v * mult;
    }
  }
  return null;
}

