import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import { RefundStatus, UserRole } from '../generated/prisma/enums.js';
import { RecordCodCollectionDto } from './dto/payment.dto.js';
import { PaymentsService } from './payments.service.js';
import { RefundsService } from './refunds.service.js';

@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly refundsService: RefundsService,
  ) {}

  @Public()
  @Get('methods')
  getSupportedMethods() {
    return wrapResponse(this.paymentsService.getSupportedMethods());
  }

  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @Get('orders/:orderId')
  async getOrderPayments(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const payments = await this.paymentsService.getOrderPayments(orderId, user);
    return wrapResponse(payments);
  }

  @Roles(UserRole.ADMIN)
  @Post('orders/:orderId/cod-collected')
  async markCodCollected(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RecordCodCollectionDto,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const updated = await this.paymentsService.markCodCollected(
      orderId,
      admin,
      dto.notes,
      req.ip,
    );
    return wrapResponse(updated, 'COD payment marked as collected.');
  }

  @Roles(UserRole.ADMIN)
  @Get('refunds')
  async listRefunds(@Query('status') status?: RefundStatus) {
    const refunds = await this.refundsService.listRefunds(status);
    return wrapResponse(refunds);
  }
}
