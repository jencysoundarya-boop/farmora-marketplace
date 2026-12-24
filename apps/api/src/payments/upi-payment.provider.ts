import crypto from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PaymentMethod } from '../generated/prisma/enums.js';
import type {
  PaymentMethodDescriptor,
  PaymentProvider,
} from './payment-provider.interface.js';

export interface UpiPaymentRequestPayload {
  transactionRef: string;
  orderNumber: string;
  amountInr: string;
  merchantVpa: string;
  merchantName: string;
  upiUri: string;
  expiresAt: Date;
}

/**
 * Configurable UPI QR payment provider abstraction.
 * Supports any NPCI UPI-compliant PSP / webhook callback without hardcoding
 * merchant credentials or re-introducing Razorpay.
 */
@Injectable()
export class UpiPaymentProvider implements PaymentProvider {
  readonly method = PaymentMethod.UPI;

  getMerchantVpa(): string | null {
    const configured = process.env.UPI_MERCHANT_VPA?.trim();
    if (configured) return configured;
    if (process.env.NODE_ENV === 'production') return null;
    return 'farmora.merchant@upi';
  }

  getMerchantName(): string {
    return process.env.UPI_MERCHANT_NAME?.trim() || 'FARMORA';
  }

  getExpiryMinutes(): number {
    const raw = Number(process.env.UPI_QR_EXPIRY_MINUTES ?? 15);
    if (!Number.isFinite(raw) || raw < 1 || raw > 60) return 15;
    return Math.round(raw);
  }

  getWebhookSecret(): string | null {
    const configured = process.env.UPI_WEBHOOK_SECRET?.trim();
    if (configured && configured.length >= 16) return configured;
    if (process.env.NODE_ENV === 'production') return null;
    return configured || 'farmora-dev-upi-webhook-secret';
  }

  isEnabled(): boolean {
    const activeList = (process.env.ACTIVE_PAYMENT_METHODS ?? 'COD,UPI')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (!activeList.includes(PaymentMethod.UPI)) {
      return false;
    }
    if (process.env.NODE_ENV === 'production') {
      return Boolean(this.getMerchantVpa() && this.getWebhookSecret());
    }
    return Boolean(this.getMerchantVpa());
  }

  describe(): PaymentMethodDescriptor {
    return {
      method: PaymentMethod.UPI,
      label: 'UPI QR Code Payment',
      description:
        'Pay instantly with Google Pay, PhonePe, Paytm, or any UPI app using a dynamic QR code.',
      enabled: this.isEnabled(),
    };
  }

  createTransactionRef(orderNumber: string, attemptNumber: number): string {
    const cleanOrder = orderNumber.replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase();
    const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
    return `FRM${cleanOrder}A${attemptNumber}${rand}`;
  }

  buildDynamicUpiRequest(params: {
    orderNumber: string;
    amountInr: string;
    attemptNumber: number;
  }): UpiPaymentRequestPayload {
    const merchantVpa = this.getMerchantVpa();
    if (!merchantVpa) {
      throw new Error('UPI_MERCHANT_VPA is not configured.');
    }
    const merchantName = this.getMerchantName();
    const transactionRef = this.createTransactionRef(
      params.orderNumber,
      params.attemptNumber,
    );
    const expiresAt = new Date(Date.now() + this.getExpiryMinutes() * 60_000);
    const amountFormatted = Number(params.amountInr).toFixed(2);
    const note = `FARMORA Order ${params.orderNumber}`;

    // Build standards-compliant NPCI UPI URI with exact locked amount & unique tr
    const qs = new URLSearchParams({
      pa: merchantVpa,
      pn: merchantName,
      tr: transactionRef,
      tn: note,
      am: amountFormatted,
      cu: 'INR',
    }).toString();

    return {
      transactionRef,
      orderNumber: params.orderNumber,
      amountInr: amountFormatted,
      merchantVpa,
      merchantName,
      upiUri: `upi://pay?${qs}`,
      expiresAt,
    };
  }

  computeWebhookSignature(rawPayload: string): string | null {
    const secret = this.getWebhookSecret();
    if (!secret) return null;
    return crypto
      .createHmac('sha256', secret)
      .update(rawPayload)
      .digest('hex');
  }

  verifyWebhookSignature(rawPayload: string, providedSignature?: string): boolean {
    if (!providedSignature) return false;
    const expected = this.computeWebhookSignature(rawPayload);
    if (!expected) return false;
    const cleanProvided = providedSignature.trim().replace(/^sha256=/i, '');
    if (cleanProvided.length !== expected.length) return false;
    try {
      return crypto.timingSafeEqual(
        Buffer.from(expected, 'utf8'),
        Buffer.from(cleanProvided, 'utf8'),
      );
    } catch {
      return false;
    }
  }
}
