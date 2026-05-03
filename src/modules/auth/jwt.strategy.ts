import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { JWT_FAR_FUTURE_EXP_SEC } from '../../config/configuration';
import { PrismaService } from '../../db/prisma.service';
import { JwtUser } from '../../models/jwt-user';

type JwtPayload = {
  sub: string;
  email: string;
  jti?: string;
  exp?: number;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const ttl = config.get<number | null>('jwt.expiresSeconds');
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: ttl == null,
      secretOrKey: config.getOrThrow<string>('jwt.secret'),
    });
  }

  async validate(payload: JwtPayload): Promise<JwtUser> {
    if (!payload.jti) {
      throw new UnauthorizedException('Geçersiz token.');
    }
    const revoked = await this.prisma.revokedToken.findUnique({
      where: { jti: payload.jti },
    });
    if (revoked) {
      throw new UnauthorizedException('Token geçersiz (çıkış yapılmış).');
    }
    return {
      userId: payload.sub,
      email: payload.email,
      jti: payload.jti,
      exp: payload.exp ?? JWT_FAR_FUTURE_EXP_SEC,
    };
  }
}
