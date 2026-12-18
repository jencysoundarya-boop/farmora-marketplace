import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CartService } from './cart.service.js';
import { UpdateCartQuantityDto, UpsertCartItemDto } from './dto/cart.dto.js';

@Roles(UserRole.CUSTOMER)
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  async getCart(@CurrentUser() user: AuthenticatedUser) {
    const cart = await this.cartService.getCart(user.userId);
    return wrapResponse(cart);
  }

  @Post('items')
  async addItem(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertCartItemDto,
  ) {
    const cart = await this.cartService.addOrIncrementItem(user.userId, dto);
    return wrapResponse(cart, 'Item added to cart.');
  }

  @Patch('items/:produceItemId')
  async updateQuantity(
    @CurrentUser() user: AuthenticatedUser,
    @Param('produceItemId', ParseUUIDPipe) produceItemId: string,
    @Body() dto: UpdateCartQuantityDto,
  ) {
    const cart = await this.cartService.updateItemQuantity(
      user.userId,
      produceItemId,
      dto.quantity,
    );
    return wrapResponse(cart, 'Cart updated.');
  }

  @Delete('items/:produceItemId')
  async removeItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('produceItemId', ParseUUIDPipe) produceItemId: string,
  ) {
    const cart = await this.cartService.removeItem(user.userId, produceItemId);
    return wrapResponse(cart, 'Item removed from cart.');
  }

  @Delete()
  async clearCart(@CurrentUser() user: AuthenticatedUser) {
    const cart = await this.cartService.clearCart(user.userId);
    return wrapResponse(cart, 'Cart cleared.');
  }
}
