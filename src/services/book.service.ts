import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma';
import { PrismaService } from '../db/prisma.service';
import { BookFilterQueryDto } from '../models/book-filter.query.dto';
import { CreateBookDto } from '../models/create-book.dto';
import { UpdateBookDto } from '../models/update-book.dto';

@Injectable()
export class BookService {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(filters: BookFilterQueryDto): Prisma.BookWhereInput {
    const where: Prisma.BookWhereInput = {};
    if (filters.search) {
      where.OR = [
        { title: { contains: filters.search } },
        { author: { contains: filters.search } },
        { description: { contains: filters.search } },
      ];
    }
    if (filters.author) {
      where.author = { contains: filters.author };
    }
    if (filters.genre) {
      where.genre = { contains: filters.genre };
    }
    if (filters.minPrice != null || filters.maxPrice != null) {
      where.price = {};
      if (filters.minPrice != null) where.price.gte = filters.minPrice;
      if (filters.maxPrice != null) where.price.lte = filters.maxPrice;
    }
    if (filters.inStock === true) {
      where.stock = { gt: 0 };
    }
    if (filters.inStock === false) {
      where.stock = { lte: 0 };
    }
    return where;
  }

  async findAll(query: BookFilterQueryDto) {
    const where = this.buildWhere(query);
    return this.prisma.book.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const book = await this.prisma.book.findUnique({ where: { id } });
    if (!book) {
      throw new NotFoundException('Kitap bulunamadı.');
    }
    return book;
  }

  async create(dto: CreateBookDto) {
    const stock = dto.stock ?? 0;
    if (!Number.isInteger(stock) || stock < 0) {
      throw new BadRequestException('Stok negatif olamaz ve tam sayı olmalıdır.');
    }
    try {
      return await this.prisma.book.create({
        data: {
          title: dto.title.trim(),
          author: dto.author.trim(),
          isbn: dto.isbn?.trim() || null,
          genre: dto.genre?.trim() || null,
          price: dto.price,
          stock,
          description: dto.description?.trim() || null,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Bu ISBN zaten kullanılıyor.');
      }
      throw e;
    }
  }

  async update(id: string, dto: UpdateBookDto) {
    await this.findOne(id);
    const data: Prisma.BookUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.author !== undefined) data.author = dto.author.trim();
    if (dto.isbn !== undefined) data.isbn = dto.isbn ? dto.isbn.trim() : null;
    if (dto.genre !== undefined) data.genre = dto.genre ? dto.genre.trim() : null;
    if (dto.description !== undefined) {
      data.description = dto.description ? dto.description.trim() : null;
    }
    if (dto.price !== undefined) {
      if (dto.price < 0) {
        throw new BadRequestException('Geçerli bir fiyat girin.');
      }
      data.price = dto.price;
    }
    if (dto.stock !== undefined) {
      if (!Number.isInteger(dto.stock) || dto.stock < 0) {
        throw new BadRequestException('Stok negatif olamaz ve tam sayı olmalıdır.');
      }
      data.stock = dto.stock;
    }
    try {
      return await this.prisma.book.update({ where: { id }, data });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Bu ISBN zaten kullanılıyor.');
      }
      throw e;
    }
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.book.delete({ where: { id } });
  }

  async sell(id: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new BadRequestException('Satış adedi pozitif tam sayı olmalıdır.');
    }
    const book = await this.findOne(id);
    if (book.stock < quantity) {
      throw new BadRequestException('Yetersiz stok.');
    }
    return this.prisma.book.update({
      where: { id },
      data: { stock: { decrement: quantity } },
    });
  }
}
