import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AiService } from './ai.service.js';
import { ParseProductDto } from './dto/parse-product.dto.js';

@UseGuards(JwtAuthGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('parse-product')
  @HttpCode(HttpStatus.OK)
  parseProduct(@Body() dto: ParseProductDto) {
    return this.aiService.parseProduct(dto.text);
  }
}
