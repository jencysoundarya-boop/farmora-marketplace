import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { CodPaymentProvider } from './cod-payment.provider.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { RefundsService } from './refunds.service.js';
import { UpiPaymentProvider } from './upi-payment.provider.js';

@Module({
  imports: [NotificationsModule, RealtimeModule],
  controllers: [PaymentsController],
  providers: [
    CodPaymentProvider,
    UpiPaymentProvider,
    PaymentsService,
    RefundsService,
  ],
  exports: [
    CodPaymentProvider,
    UpiPaymentProvider,
    PaymentsService,
    RefundsService,
  ],
})
export class PaymentsModule {}
