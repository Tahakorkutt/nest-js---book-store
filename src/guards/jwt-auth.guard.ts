import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser>(
    err: Error | undefined,
    user: TUser,
    _info: unknown,
    _context: ExecutionContext,
  ): TUser {
    if (err || !user) {
      throw (
        err ??
        new UnauthorizedException(
          'JWT gerekli: Header olarak `Authorization: Bearer <token>` gönderin. Önce POST /api/auth/login ile token alın; tarayıcıda sadece URL açmak yetmez.',
        )
      );
    }
    return user;
  }
}
