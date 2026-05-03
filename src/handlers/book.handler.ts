import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BookService } from '../services/book.service';
import { BookFilterQueryDto } from '../models/book-filter.query.dto';
import { CreateBookDto } from '../models/create-book.dto';
import { SellBookDto } from '../models/sell-book.dto';
import { UpdateBookDto } from '../models/update-book.dto';

@ApiTags('books')
@ApiBearerAuth('JWT-auth')
@Controller('books')
@UseGuards(JwtAuthGuard)
export class BookHandler {
  constructor(private readonly books: BookService) {}

  /** :id rotasından önce tanımlanmalı (aksi halde id=list olurdu). */
  @Get('list')
  @ApiOperation({
    summary: 'Eklenen tüm kitapları listele',
    description:
      'GET /books ile aynı veri ve filtreler (`search`, `author`, `genre`, `minPrice`, `maxPrice`, `inStock`). JWT gerekir.',
  })
  async listAll(@Query() query: BookFilterQueryDto) {
    const books = await this.books.findAll(query);
    return { books };
  }

  @Get()
  @ApiOperation({
    summary: 'Eklenen kitapları listele (filtreli)',
    description:
      'Query: `search`, `author`, `genre`, `minPrice`, `maxPrice`, `inStock` (true/false). JWT gerekir.',
  })
  async list(@Query() query: BookFilterQueryDto) {
    const books = await this.books.findAll(query);
    return { books };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Tek kitap' })
  async getOne(@Param('id') id: string) {
    const book = await this.books.findOne(id);
    return { book };
  }

  @Post()
  @ApiOperation({ summary: 'Yeni kitap (stoka alma)' })
  async create(@Body() dto: CreateBookDto) {
    const book = await this.books.create(dto);
    return { book };
  }

  @Put(':id')
  @ApiOperation({ summary: 'Kitap güncelle' })
  async update(@Param('id') id: string, @Body() dto: UpdateBookDto) {
    const book = await this.books.update(id, dto);
    return { book };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Kitap sil' })
  async remove(@Param('id') id: string) {
    await this.books.remove(id);
    return { ok: true };
  }

  @Post(':id/sell')
  @ApiOperation({ summary: 'Satış (stok düşür)' })
  async sell(@Param('id') id: string, @Body() dto: SellBookDto) {
    const book = await this.books.sell(id, dto.quantity);
    return { book, message: 'Satış kaydedildi, stok güncellendi.' };
  }
}
