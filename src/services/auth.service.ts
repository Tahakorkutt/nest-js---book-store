import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  JsonWebTokenError,
  TokenExpiredError,
} from 'jsonwebtoken';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { JWT_FAR_FUTURE_EXP_SEC } from '../config/configuration';
import { PrismaService } from '../db/prisma.service';
import { LoginDto } from '../models/login.dto';
import { RegisterDto } from '../models/register.dto';
import { JwtUser } from '../models/jwt-user';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('Bu e-posta zaten kayıtlı.');
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        name: dto.name ?? null,
      },
      select: { id: true, email: true, name: true, createdAt: true },
    });
    return user;
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user) {
      throw new UnauthorizedException('E-posta veya şifre hatalı.');
    }
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('E-posta veya şifre hatalı.');
    }
    const jti = randomUUID();
    const ttl = this.config.get<number | null>('jwt.expiresSeconds');
    const token = await this.jwt.signAsync(
      { sub: user.id, email: user.email },
      ttl != null && ttl > 0 ? { jwtid: jti, expiresIn: ttl } : { jwtid: jti },
    );
    return {
      token,
      user: { id: user.id, email: user.email, name: user.name },
    };
  }

  async logout(user: JwtUser) {
    const expSec = user.exp ?? JWT_FAR_FUTURE_EXP_SEC;
    const expiresAt = new Date(expSec * 1000);
    await this.prisma.revokedToken.upsert({
      where: { jti: user.jti },
      create: { jti: user.jti, expiresAt },
      update: { expiresAt },
    });
  }

  /**
   * Ham metinden JWT çıkarır: Bearer öneki, dış tırnak, iç içe JSON { "token": "..." },
   * metin içinde gömülü x.y.z deseni.
   */
  private extractJwtFromInput(raw: string): string {
    let s = String(raw ?? '')
      .replace(/^\uFEFF/, '')
      .replace(/\uFF0E/g, '.')
      .replace(/^Bearer\s+/i, '')
      .trim();
    try {
      s = decodeURIComponent(s);
    } catch {
      /* ham bırak */
    }
    if (
      s.length >= 2 &&
      ((s.startsWith('"') && s.endsWith('"')) ||
        (s.startsWith("'") && s.endsWith("'")))
    ) {
      s = s.slice(1, -1).trim();
    }
    if (s.startsWith('{')) {
      try {
        const o = JSON.parse(s) as { token?: unknown };
        if (typeof o?.token === 'string' && o.token.trim()) {
          s = o.token.replace(/^Bearer\s+/i, '').trim();
        }
      } catch {
        /* tam JSON değil */
      }
    }
    s = s.replace(/^["']+|["']+$/g, '').replace(/[,;\s]+$/g, '').trim();
    // Base64 / base64url: A–Z a–z 0–9 _ - + / ve = dolgusu
    const re =
      /([A-Za-z0-9+/=_-]+\.[A-Za-z0-9+/=_-]+\.[A-Za-z0-9+/=_-]+)/;
    const m = s.match(re);
    if (m?.[1]) {
      return m[1].trim();
    }
    return s.replace(/\s/g, '');
  }

  /** Ham token doğrulanır; `sub` + `jti` ile JwtUser üretilir. */
  private async verifyAccessJwtFromRaw(rawToken: string): Promise<JwtUser> {
    const trimmed = this.extractJwtFromInput(rawToken);
    if (!trimmed) {
      throw new UnauthorizedException('Token boş olamaz.');
    }
    const parts = trimmed.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException(
        `JWT üç nokta ile üç parça olmalı (algılanan: ${parts.length} parça, uzunluk: ${trimmed.length}). ` +
          'Örnek: body `{"token":"eyJ..."}` veya `?token=eyJ...`. ' +
          'Login yanıtındaki `token` alanını tek parça kopyalayın; Content-Type: application/json kullanın.',
      );
    }
    type Payload = { sub: string; email?: string; jti?: string; exp?: number };
    const secret = this.config.getOrThrow<string>('jwt.secret');
    let payload: Payload;
    try {
      payload = await this.jwt.verifyAsync<Payload>(trimmed, { secret });
    } catch (e: unknown) {
      if (e instanceof TokenExpiredError) {
        throw new UnauthorizedException(
          'Token süresi doldu. Yeniden POST /api/auth/login ile giriş yapın.',
        );
      }
      if (e instanceof JsonWebTokenError) {
        throw new UnauthorizedException(
          `Geçersiz token (${e.message}). ` +
            'Login yanıtındaki "token" değerini tek parça olarak kopyalayın; `JWT_SECRET` .env ile giriş yaptığınız sunucunun aynı olduğundan emin olun.',
        );
      }
      throw new UnauthorizedException('Token doğrulanamadı.');
    }
    if (!payload.jti) {
      throw new UnauthorizedException('Geçersiz token (içerik eksik).');
    }
    return {
      userId: payload.sub,
      email: payload.email ?? '',
      jti: payload.jti,
      exp: payload.exp ?? JWT_FAR_FUTURE_EXP_SEC,
    };
  }

  /** Sadece token: kullanıcı id URL’de gerekmez (`sub` token içinden alınır). */
  async logoutWithTokenOnly(rawToken: string): Promise<{ userId: string }> {
    const jwtUser = await this.verifyAccessJwtFromRaw(rawToken);
    await this.logout(jwtUser);
    return { userId: jwtUser.userId };
  }

  /** URL’deki userId ile token içindeki `sub` aynı olmalı. */
  async logoutWithTokenMatchingUser(userId: string, rawToken: string) {
    const jwtUser = await this.verifyAccessJwtFromRaw(rawToken);
    if (String(jwtUser.userId) !== String(userId)) {
      throw new ForbiddenException(
        'Çıkış yalnızca oturum açmış kullanıcının kendi kimliği ile yapılabilir.',
      );
    }
    await this.logout(jwtUser);
  }

  async isJtiRevoked(jti: string): Promise<boolean> {
    const row = await this.prisma.revokedToken.findUnique({
      where: { jti },
    });
    return Boolean(row);
  }

  /** Şifre hariç — kayıtlı kullanıcı listesi */
  async listUsers() {
    return this.prisma.user.findMany({
      select: { id: true, email: true, name: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }
}
