import { IsOptional, IsString } from 'class-validator';

/** Logout: token header’da veya bu body’de gönderilebilir. */
export class LogoutBodyDto {
  @IsOptional()
  @IsString()
  token?: string;
}
