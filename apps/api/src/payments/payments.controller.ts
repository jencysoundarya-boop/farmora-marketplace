import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import { RefundStatus, UserRole } from '../generated/prisma/enums.js';
import {
  InitiateUpiPaymentDto,
  RecordCodCollectionDto,
  UpiWebhookDto,
  VerifyUpiPaymentAdminDto,
} from './dto/payment.dto.js';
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

  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @Post('upi/initiate')
  async initiateUpiPayment(
    @Body() dto: InitiateUpiPaymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const payment = await this.paymentsService.initiateUpiPayment(
      dto.orderId,
      user,
    );
    return wrapResponse(payment, 'Dynamic UPI QR payment request generated.');
  }

  @Roles(UserRole.CUSTOMER, UserRole.ADMIN)
  @Get('upi/:paymentId/status')
  async getUpiPaymentStatus(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const status = await this.paymentsService.getUpiPaymentStatus(
      paymentId,
      user,
    );
    return wrapResponse(status);
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('upi/webhook')
  async handleUpiWebhook(
    @Body() dto: UpiWebhookDto,
    @Headers('x-farmora-payment-signature') signature?: string,
    @Req() req?: Request & { rawBody?: Buffer },
  ) {
    const rawBody = req?.rawBody
      ? req.rawBody.toString('utf8')
      : JSON.stringify(dto);
    const result = await this.paymentsService.handleUpiWebhook(
      rawBody,
      signature,
      dto,
    );
    return wrapResponse(result, 'UPI payment webhook processed.');
  }

  @Roles(UserRole.ADMIN)
  @Post('orders/:orderId/verify-upi')
  async verifyUpiPaymentAdmin(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: VerifyUpiPaymentAdminDto,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const updated = await this.paymentsService.verifyUpiPaymentAsAdmin(
      orderId,
      dto,
      admin,
      req.ip,
    );
    return wrapResponse(updated, 'UPI payment verified and marked paid.');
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
