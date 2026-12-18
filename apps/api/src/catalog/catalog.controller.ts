import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CatalogService } from './catalog.service.js';
import { AdjustProduceStockDto } from './dto/adjust-produce-stock.dto.js';
import { CreateProduceDto } from './dto/create-produce.dto.js';
import { QueryMyProduceDto, QueryProduceDto } from './dto/query-produce.dto.js';
import { UpdateProduceAvailabilityDto } from './dto/update-produce-availability.dto.js';
import { UpdateProduceDto } from './dto/update-produce.dto.js';

@Controller('produce')
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Roles(UserRole.FARMER)
  @Get('mine')
  async listMyProduce(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryMyProduceDto,
  ) {
    const items = await this.catalogService.listMyProduce(user, query);
    return wrapResponse(items);
  }

  @Public()
  @Get()
  async listProduce(@Query() query: QueryProduceDto) {
    const items = await this.catalogService.listProduce(query);
    return wrapResponse(items);
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Get(':id/stock-logs')
  async getStockLogs(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const logs = await this.catalogService.getStockLogs(id, user);
    return wrapResponse(logs);
  }

  @Public()
  @Get(':id')
  async getProduce(@Param('id', ParseUUIDPipe) id: string) {
    const item = await this.catalogService.getProduceById(id);
    return wrapResponse(item);
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Post()
  async createProduce(
    @Body() dto: CreateProduceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const created = await this.catalogService.createProduce(dto, user);
    return wrapResponse(created, 'Produce listing created.');
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Patch(':id')
  async updateProduce(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProduceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.catalogService.updateProduce(id, dto, user);
    return wrapResponse(updated, 'Produce listing updated.');
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Patch(':id/stock')
  async adjustStock(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdjustProduceStockDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.catalogService.adjustStock(id, dto, user);
    return wrapResponse(updated, 'Stock adjusted.');
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Patch(':id/availability')
  async updateAvailability(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProduceAvailabilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.catalogService.updateAvailability(id, dto, user);
    return wrapResponse(updated, 'Produce availability updated.');
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Delete(':id')
  async deleteProduce(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.catalogService.deleteProduce(id, user);
    return wrapResponse(result, 'Produce listing deleted.');
  }
}
