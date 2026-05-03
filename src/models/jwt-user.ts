export type JwtUser = {
  userId: string;
  email: string;
  jti: string;
  /** Süresiz JWT’de payload’da exp olmayabilir; o zaman sentinel kullanılır. */
  exp?: number;
};
