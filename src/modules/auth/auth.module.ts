import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthHandler } from '../../handlers/auth.handler';
import { AuthService } from '../../services/auth.service';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const secret = config.getOrThrow<string>('jwt.secret');
        const ttl = config.get<number | null>('jwt.expiresSeconds');
        if (ttl != null && ttl > 0) {
          return {
            secret,
            signOptions: { expiresIn: ttl },
          };
        }
        return { secret };
      },
    }),
  ],
  controllers: [AuthHandler],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService, JwtModule, PassportModule],
})
export class AuthModule {}
