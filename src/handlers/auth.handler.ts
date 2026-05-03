import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthService } from '../services/auth.service';
import { LoginDto } from '../models/login.dto';
import { LogoutBodyDto } from '../models/logout.dto';
import { RegisterDto } from '../models/register.dto';

function coerceTokenString(v: unknown): string | undefined {
  if (v == null) return undefined;
  if (typeof v === 'string') return v.replace(/^Bearer\s+/i, '').trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return undefined;
}

function pickRawTokenFromRequest(
  req: Request,
  body: LogoutBodyDto,
  queryToken?: string,
): string {
  const header = req.headers.authorization;
  const fromHeader =
    header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  const fromBody = coerceTokenString(body?.token);
  const fromQuery = coerceTokenString(queryToken);
  return (
    (fromHeader && fromHeader.length > 0 ? fromHeader : undefined) ??
    (fromBody && fromBody.length > 0 ? fromBody : undefined) ??
    (fromQuery && fromQuery.length > 0 ? fromQuery : undefined) ??
    ''
  );
}

/** Prisma id’de `.` olmaz; üç parça = kullanıcı JWT’yi path’e yapıştırmış demektir. */
function pathParamLooksLikeJwt(segment: string): boolean {
  return segment.trim().split('.').length === 3;
}

@ApiTags('auth')
@Controller('auth')
export class AuthHandler {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Kayıt' })
  async register(@Body() dto: RegisterDto) {
    const user = await this.auth.register(dto);
    return { user };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Giriş (JWT al)' })
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Get('users')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Kayıtlı kullanıcıları listele (JWT gerekmez)',
    description:
      'Herkes çağırabilir. Şifre dönmez; `id`, `email`, `name`, `createdAt` listelenir. Üretimde genelde kapatılır veya yalnızca admin erişir.',
  })
  async listUsers() {
    const users = await this.auth.listUsers();
    return { users };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBody({
    required: false,
    type: LogoutBodyDto,
    description:
      'Header’da Bearer yoksa: `{ "token": "<login_jwt>" }` veya query `?token=`.',
  })
  @ApiQuery({
    name: 'token',
    required: false,
    description: 'İsteğe bağlı ham JWT (Postman kolaylığı).',
  })
  @ApiOperation({
    summary: 'Çıkış — yalnızca token (önerilen)',
    description:
      'URL’ye **JWT yazmayın**. Kullanıcı id’si token içindeki `sub` alanından alınır.\n' +
      'Token: `Authorization: Bearer`, body `{ "token": "..." }` veya `?token=`.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: 'Token iptal edildi' })
  @ApiResponse({ status: HttpStatus.UNAUTHORIZED, description: 'Token yok veya geçersiz' })
  async logoutWithTokenOnly(
    @Body() body: LogoutBodyDto,
    @Req() req: Request,
    @Query('token') queryToken?: string,
  ) {
    const raw = pickRawTokenFromRequest(req, body, queryToken);
    if (!raw) {
      throw new UnauthorizedException(
        'Token gerekir: Header `Authorization: Bearer <jwt>`, body `{ "token": "<jwt>" }` veya `?token=<jwt>`.',
      );
    }
    const { userId } = await this.auth.logoutWithTokenOnly(raw);
    return {
      message: 'Çıkış yapıldı. Token artık geçersiz sayılır.',
      userId,
    };
  }

  @Post('logout/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiBody({
    required: false,
    type: LogoutBodyDto,
    description:
      'İsteğe bağlı: Header’da Bearer yoksa buraya login ile aldığınız `token` yazın.',
  })
  @ApiQuery({
    name: 'token',
    required: false,
    description:
      'İsteğe bağlı: Header/body yoksa `?token=` ile ham JWT (Postman test kolaylığı; üretimde kullanmayın).',
  })
  @ApiOperation({
    summary: 'Çıkış — URL’de kullanıcı id (POST)',
    description:
      '**`:userId`** = login yanıtındaki **`user.id`** (örn. `cmopmswm00000u1ko15qvgtpw`). **JWT buraya yazılmaz.**\n\n' +
      'Sadece token ile çıkmak için **POST /api/auth/logout** kullanın.\n\n' +
      'Token: Header `Authorization: Bearer`, body `{ "token": "<jwt>" }` veya `?token=`.',
  })
  @ApiResponse({ status: HttpStatus.OK, description: 'Token iptal listesine eklendi' })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'URL’ye yanlışlıkla JWT yapıştırıldı',
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Token yok / geçersiz / süresi doldu',
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'URL userId, token içindeki kullanıcı id’si ile uyuşmuyor',
  })
  async logout(
    @Param('userId') userId: string,
    @Body() body: LogoutBodyDto,
    @Req() req: Request,
    @Query('token') queryToken?: string,
  ) {
    if (pathParamLooksLikeJwt(userId)) {
      throw new BadRequestException(
        'URL hatası: `/auth/logout/:userId` içinde **kullanıcı id** olmalı (ör. `cmopmswm00000u1ko15qvgtpw`), **JWT değil**. ' +
          'Sadece token ile çıkmak için: **POST /api/auth/logout** (path’te id yok) + aynı token’ı header/body/query ile gönderin.',
      );
    }
    const raw = pickRawTokenFromRequest(req, body, queryToken);
    if (!raw) {
      throw new UnauthorizedException(
        'Token gerekir: Header `Authorization: Bearer <jwt>`, body `{ "token": "<jwt>" }` veya `?token=<jwt>` (POST /auth/login yanıtındaki değer).',
      );
    }
    await this.auth.logoutWithTokenMatchingUser(userId, raw);
    return {
      message: 'Çıkış yapıldı. Token artık geçersiz sayılır.',
      userId,
    };
  }
}
