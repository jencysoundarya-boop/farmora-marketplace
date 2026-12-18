import { PaymentMethod } from '../generated/prisma/enums.js';

export interface PaymentMethodDescriptor {
  method: PaymentMethod;
  label: string;
  description: string;
  enabled: boolean;
}

/**
 * Modular boundary for payment providers so future gateways can be added
 * without rewriting order placement or persistence logic.
 */
export interface PaymentProvider {
  readonly method: PaymentMethod;
  describe(): PaymentMethodDescriptor;
}
