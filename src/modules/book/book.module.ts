import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BookHandler } from '../../handlers/book.handler';
import { BookService } from '../../services/book.service';

@Module({
  imports: [AuthModule],
  controllers: [BookHandler],
  providers: [BookService],
})
export class BookModule {}
