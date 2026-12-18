import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'node:crypto';

export interface ExpoPushPayload {
  tokens: string[];
  title: string;
  body: string;
  data?: Record<string, string | number | boolean>;
}

export interface ExpoPushResult {
  deliveredCount: number;
  failedCount: number;
  provider: string;
  invalidTokens: string[];
  ticketIds: string[];
  error?: string;
}

export function isValidExpoPushToken(token: string): boolean {
  const trimmed = token.trim();
  return (
    /^ExponentPushToken\[[A-Za-z0-9_-]+\]$/.test(trimmed) ||
    /^ExpoPushToken\[[A-Za-z0-9_-]+\]$/.test(trimmed)
  );
}

@Injectable()
export class ExpoPushProvider {
  private readonly logger = new Logger(ExpoPushProvider.name);

  get providerName(): string {
    return (process.env.PUSH_PROVIDER ?? 'mock').trim().toLowerCase();
  }

  async sendPushNotifications(payload: ExpoPushPayload): Promise<ExpoPushResult> {
    const provider = this.providerName;
    const validTokens = payload.tokens.filter(isValidExpoPushToken);
    const invalidTokens = payload.tokens.filter((t) => !isValidExpoPushToken(t));

    if (validTokens.length === 0) {
      return {
        deliveredCount: 0,
        failedCount: invalidTokens.length,
        provider,
        invalidTokens,
        ticketIds: [],
        error:
          invalidTokens.length > 0
            ? 'No valid Expo push tokens provided.'
            : 'User has no registered active push tokens.',
      };
    }

    if (provider === 'disabled') {
      return {
        deliveredCount: 0,
        failedCount: validTokens.length,
        provider,
        invalidTokens,
        ticketIds: [],
        error: 'Push notification provider disabled',
      };
    }

    if (provider === 'expo') {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };
      const accessToken = process.env.EXPO_PUSH_ACCESS_TOKEN?.trim();
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const messages = validTokens.map((to) => ({
        to,
        sound: 'default',
        title: payload.title,
        body: payload.body,
        ...(payload.data ? { data: payload.data } : {}),
      }));

      try {
        const res = await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers,
          body: JSON.stringify(messages),
        });
        if (!res.ok) {
          const text = await res.text();
          return {
            deliveredCount: 0,
            failedCount: validTokens.length + invalidTokens.length,
            provider,
            invalidTokens,
            ticketIds: [],
            error: `Expo Push API ${res.status}: ${text.slice(0, 180)}`,
          };
        }
        const json = (await res.json()) as {
          data?: Array<{
            status: 'ok' | 'error';
            id?: string;
            details?: { error?: string };
          }>;
        };
        const tickets = json.data ?? [];
        const ticketIds: string[] = [];
        let deliveredCount = 0;
        let failedCount = invalidTokens.length;

        tickets.forEach((ticket, idx) => {
          if (ticket.status === 'ok') {
            deliveredCount += 1;
            if (ticket.id) ticketIds.push(ticket.id);
          } else {
            failedCount += 1;
            if (ticket.details?.error === 'DeviceNotRegistered') {
              invalidTokens.push(validTokens[idx]);
            }
          }
        });

        return {
          deliveredCount,
          failedCount,
          provider,
          invalidTokens,
          ticketIds,
          ...(failedCount > 0 && deliveredCount === 0
            ? { error: 'All push receipts failed at Expo gateway.' }
            : {}),
        };
      } catch (err) {
        return {
          deliveredCount: 0,
          failedCount: validTokens.length + invalidTokens.length,
          provider,
          invalidTokens,
          ticketIds: [],
          error: err instanceof Error ? err.message : 'Expo Push network error',
        };
      }
    }

    // Mock push provider for local development & automated testing
    const ticketIds = validTokens.map(
      () => `mock-expo-ticket-${crypto.randomUUID().slice(0, 10)}`,
    );
    this.logger.debug(
      `[PUSH:mock] title="${payload.title}" devices=${validTokens.length} invalid=${invalidTokens.length}`,
    );
    return {
      deliveredCount: validTokens.length,
      failedCount: invalidTokens.length,
      provider: 'mock',
      invalidTokens,
      ticketIds,
    };
  }
}
