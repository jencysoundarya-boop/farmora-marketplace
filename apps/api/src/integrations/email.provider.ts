import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'node:crypto';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  template: string;
}

export interface EmailDispatchResult {
  delivered: boolean;
  provider: string;
  externalMessageId?: string;
  error?: string;
}

export interface EmailProviderInterface {
  readonly providerName: string;
  sendEmail(message: EmailMessage): Promise<EmailDispatchResult>;
}

@Injectable()
export class EmailProvider implements EmailProviderInterface {
  private readonly logger = new Logger(EmailProvider.name);

  get providerName(): string {
    return (process.env.EMAIL_PROVIDER ?? 'mock').trim().toLowerCase();
  }

  async sendEmail(message: EmailMessage): Promise<EmailDispatchResult> {
    const provider = this.providerName;
    const from = process.env.EMAIL_FROM ?? 'FARMORA <no-reply@farmora.local>';

    if (provider === 'disabled') {
      return { delivered: false, provider, error: 'Email provider disabled' };
    }

    if (provider === 'resend') {
      const apiKey = process.env.RESEND_API_KEY?.trim();
      if (!apiKey) {
        return {
          delivered: false,
          provider,
          error: 'RESEND_API_KEY is missing in environment configuration.',
        };
      }
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from,
            to: [message.to],
            subject: message.subject,
            html: message.html,
            text: message.text,
          }),
        });
        if (!res.ok) {
          const detail = await res.text();
          return {
            delivered: false,
            provider,
            error: `Resend API ${res.status}: ${detail.slice(0, 180)}`,
          };
        }
        const json = (await res.json()) as { id?: string };
        return {
          delivered: true,
          provider,
          externalMessageId: json.id,
        };
      } catch (err) {
        return {
          delivered: false,
          provider,
          error: err instanceof Error ? err.message : 'Resend dispatch failed',
        };
      }
    }

    if (provider === 'webhook') {
      const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
      if (!webhookUrl) {
        return {
          delivered: false,
          provider,
          error: 'EMAIL_WEBHOOK_URL is missing in environment configuration.',
        };
      }
      try {
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ from, ...message }),
        });
        if (!res.ok) {
          return {
            delivered: false,
            provider,
            error: `Email webhook returned HTTP ${res.status}`,
          };
        }
        return {
          delivered: true,
          provider,
          externalMessageId: `webhook-${crypto.randomUUID()}`,
        };
      } catch (err) {
        return {
          delivered: false,
          provider,
          error: err instanceof Error ? err.message : 'Email webhook failed',
        };
      }
    }

    // Default safe mock provider for local development & automated tests (no secrets or PII bodies logged)
    const msgId = `mock-email-${crypto.randomUUID().slice(0, 12)}`;
    this.logger.debug(
      `[EMAIL:mock] template=${message.template} subject="${message.subject}" msgId=${msgId}`,
    );
    return {
      delivered: true,
      provider: 'mock',
      externalMessageId: msgId,
    };
  }
}
