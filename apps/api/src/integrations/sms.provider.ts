import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'node:crypto';

export interface SmsMessage {
  toPhone: string;
  body: string;
  template: string;
  containsSensitiveOtp?: boolean;
}

export interface SmsDispatchResult {
  delivered: boolean;
  provider: string;
  externalMessageId?: string;
  error?: string;
}

export interface SmsProviderInterface {
  readonly providerName: string;
  sendSms(message: SmsMessage): Promise<SmsDispatchResult>;
}

@Injectable()
export class SmsProvider implements SmsProviderInterface {
  private readonly logger = new Logger(SmsProvider.name);

  get providerName(): string {
    return (process.env.SMS_PROVIDER ?? 'mock').trim().toLowerCase();
  }

  async sendSms(message: SmsMessage): Promise<SmsDispatchResult> {
    const provider = this.providerName;
    if (!message.toPhone?.trim()) {
      return {
        delivered: false,
        provider,
        error: 'Recipient phone number is empty.',
      };
    }

    if (provider === 'disabled') {
      return { delivered: false, provider, error: 'SMS provider disabled' };
    }

    if (provider === 'twilio') {
      const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
      const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
      const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim();
      if (!accountSid || !authToken || !fromNumber) {
        return {
          delivered: false,
          provider,
          error:
            'TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, or TWILIO_FROM_NUMBER missing.',
        };
      }

      try {
        const credentials = Buffer.from(`${accountSid}:${authToken}`).toString(
          'base64',
        );
        const params = new URLSearchParams({
          To: message.toPhone.trim(),
          From: fromNumber,
          Body: message.body,
        });
        const res = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${credentials}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params.toString(),
          },
        );
        if (!res.ok) {
          const text = await res.text();
          return {
            delivered: false,
            provider,
            error: `Twilio API ${res.status}: ${text.slice(0, 180)}`,
          };
        }
        const json = (await res.json()) as { sid?: string };
        return {
          delivered: true,
          provider,
          externalMessageId: json.sid,
        };
      } catch (err) {
        return {
          delivered: false,
          provider,
          error: err instanceof Error ? err.message : 'Twilio dispatch failed',
        };
      }
    }

    if (provider === 'webhook') {
      const webhookUrl = process.env.SMS_WEBHOOK_URL?.trim();
      if (!webhookUrl) {
        return {
          delivered: false,
          provider,
          error: 'SMS_WEBHOOK_URL is missing in environment configuration.',
        };
      }
      try {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: message.toPhone.trim(),
            body: message.body,
            template: message.template,
          }),
        });
        if (!res.ok) {
          return {
            delivered: false,
            provider,
            error: `SMS webhook returned HTTP ${res.status}`,
          };
        }
        return {
          delivered: true,
          provider,
          externalMessageId: `sms-webhook-${crypto.randomUUID()}`,
        };
      } catch (err) {
        return {
          delivered: false,
          provider,
          error: err instanceof Error ? err.message : 'SMS webhook failed',
        };
      }
    }

    // Never log plaintext OTP bodies or phone numbers
    const msgId = `mock-sms-${crypto.randomUUID().slice(0, 12)}`;
    this.logger.debug(
      `[SMS:mock] template=${message.template} otpRedacted=${Boolean(message.containsSensitiveOtp)} msgId=${msgId}`,
    );
    return {
      delivered: true,
      provider: 'mock',
      externalMessageId: msgId,
    };
  }
}
