import { Module } from '@nestjs/common';
import { CodPaymentProvider } from './cod-payment.provider.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { RefundsService } from './refunds.service.js';

@Module({
  controllers: [PaymentsController],
  providers: [CodPaymentProvider, PaymentsService, RefundsService],
  exports: [CodPaymentProvider, PaymentsService, RefundsService],
})
export class PaymentsModule {}
