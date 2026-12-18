import { Injectable } from '@nestjs/common';
import { PaymentMethod } from '../generated/prisma/enums.js';
import type {
  PaymentMethodDescriptor,
  PaymentProvider,
} from './payment-provider.interface.js';

@Injectable()
export class CodPaymentProvider implements PaymentProvider {
  readonly method = PaymentMethod.COD;

  describe(): PaymentMethodDescriptor {
    return {
      method: PaymentMethod.COD,
      label: 'Cash on Delivery',
      description: 'Pay cash when your farm-fresh order arrives at your doorstep.',
      enabled: true,
    };
  }
}
