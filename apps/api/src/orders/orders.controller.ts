import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import {
  UserRole,
  type FarmerOrderStatus,
  type OrderStatus,
} from '../generated/prisma/enums.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import {
  CancelOrderDto,
  UpdateFarmerOrderStatusDto,
  UpdateOrderStatusDto,
} from './dto/update-order-status.dto.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Roles(UserRole.CUSTOMER, UserRole.FARMER, UserRole.ADMIN)
  @Get()
  async listOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query('customerId') customerId?: string,
    @Query('status') status?: OrderStatus,
  ) {
    const orders = await this.ordersService.listOrders(
      user,
      customerId,
      status,
    );
    return wrapResponse(orders);
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Get('farmer-orders')
  async listFarmerOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query('status') status?: FarmerOrderStatus,
  ) {
    const farmerOrders = await this.ordersService.listFarmerOrders(
      user,
      status,
    );
    return wrapResponse(farmerOrders);
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Get('farmer-orders/:farmerOrderId')
  async getFarmerOrder(
    @Param('farmerOrderId', ParseUUIDPipe) farmerOrderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const farmerOrder = await this.ordersService.getFarmerOrderById(
      farmerOrderId,
      user,
    );
    return wrapResponse(farmerOrder);
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Patch('farmer-orders/:farmerOrderId/status')
  async updateFarmerOrderStatus(
    @Param('farmerOrderId', ParseUUIDPipe) farmerOrderId: string,
    @Body() dto: UpdateFarmerOrderStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.ordersService.updateFarmerOrderStatus(
      farmerOrderId,
      dto,
      user,
    );
    return wrapResponse(updated, 'Farmer sub-order status updated.');
  }

  @Roles(UserRole.CUSTOMER, UserRole.FARMER, UserRole.ADMIN)
  @Get(':id')
  async getOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const order = await this.ordersService.getOrderById(id, user);
    return wrapResponse(order);
  }

  @Roles(UserRole.CUSTOMER)
  @Post()
  async createOrder(
    @Body() dto: CreateOrderDto,
    @CurrentUser() user: AuthenticatedUser,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const created = await this.ordersService.createOrder(
      dto,
      user,
      idempotencyKey,
    );
    return wrapResponse(created, 'Order placed successfully.');
  }

  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @Post(':id/cancel')
  async cancelOrder(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const cancelled = await this.ordersService.cancelOrder(
      id,
      dto,
      user,
      req.ip,
    );
    return wrapResponse(cancelled, 'Order cancelled successfully.');
  }

  @Roles(UserRole.FARMER, UserRole.ADMIN)
  @Patch(':id/status')
  async updateOrderStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.ordersService.updateOrderStatus(
      id,
      dto.status,
      user,
      dto.reason,
    );
    return wrapResponse(updated, 'Order status updated.');
  }
}
