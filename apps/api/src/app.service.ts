import { Injectable, Optional } from '@nestjs/common';
import { FARMORA_BRAND } from '@farmora/shared';
import {
  UserRole,
  type ApiResponse,
  type HealthStatus,
} from '@farmora/types';
import { EmailProvider } from './integrations/email.provider.js';
import { MapsProvider } from './integrations/maps.provider.js';
import { ExpoPushProvider } from './integrations/push.provider.js';
import { SmsProvider } from './integrations/sms.provider.js';
import { StorageProvider } from './integrations/storage.provider.js';
import { PrismaService } from './prisma/prisma.service.js';

@Injectable()
export class AppService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly emailProvider?: EmailProvider,
    @Optional() private readonly smsProvider?: SmsProvider,
    @Optional() private readonly pushProvider?: ExpoPushProvider,
    @Optional() private readonly mapsProvider?: MapsProvider,
    @Optional() private readonly storageProvider?: StorageProvider,
  ) {}

  getServiceInfo() {
    return {
      brand: FARMORA_BRAND.name,
      tagline: FARMORA_BRAND.tagline,
      apiPrefix: FARMORA_BRAND.apiPrefix,
      roles: Object.values(UserRole),
    };
  }

  getApiDocumentation() {
    return {
      service: 'FARMORA – From Farm to Home REST API',
      version: '0.1.0',
      basePath: `/${FARMORA_BRAND.apiPrefix}`,
      paymentMode: 'COD_AND_UPI',
      authentication: 'JWT Bearer (Access 15m + Refresh Rotation 7d)',
      endpointGroups: [
        { group: 'Health & Docs', paths: ['GET /health', 'GET /docs'] },
        {
          group: 'Auth',
          paths: [
            'POST /auth/register/customer',
            'POST /auth/register/farmer',
            'POST /auth/register/delivery',
            'POST /auth/login',
            'POST /auth/admin/login',
            'POST /auth/refresh',
            'POST /auth/logout',
            'POST /auth/logout-all',
            'POST /auth/forgot-password',
            'POST /auth/reset-password',
          ],
        },
        {
          group: 'Catalog & Cart',
          paths: [
            'GET /produce',
            'GET /produce/:id',
            'POST /produce',
            'PATCH /produce/:id/stock',
            'GET /cart',
            'POST /cart/items',
          ],
        },
        {
          group: 'Orders & COD Payments',
          paths: [
            'POST /orders',
            'GET /orders',
            'GET /orders/:id',
            'POST /orders/:id/cancel',
            'GET /orders/farmer-orders',
            'PATCH /orders/farmer-orders/:farmerOrderId/status',
            'GET /payments/methods',
          ],
        },
        {
          group: 'Deliveries, Routing & OTP',
          paths: [
            'GET /deliveries/me',
            'PATCH /deliveries/me/availability',
            'GET /deliveries/available',
            'POST /deliveries/available/:orderId/claim',
            'PATCH /deliveries/:id/stops/:stopId',
            'POST /deliveries/:id/start-delivery',
            'POST /deliveries/:id/complete',
            'POST /deliveries/:id/fail',
            'GET /deliveries/:id/route',
            'PATCH /deliveries/:id/location',
          ],
        },
        {
          group: 'Notifications, Realtime SSE & Uploads',
          paths: [
            'GET /notifications',
            'PATCH /notifications/preferences',
            'POST /notifications/push-tokens',
            'GET /realtime/orders/stream',
            'GET /realtime/orders/:id/stream',
            'POST /uploads/images',
            'POST /uploads/documents',
            'GET /uploads/assets/:id/signed-url',
          ],
        },
        {
          group: 'Admin Operations',
          paths: [
            'GET /admin/dashboard',
            'GET /admin/farmers',
            'GET /admin/customers',
            'GET /admin/delivery-partners',
            'GET /admin/products',
            'GET /admin/orders',
            'GET /admin/deliveries',
            'GET /admin/cod/overview',
            'POST /admin/deliveries/:id/reconcile-cod',
            'GET /admin/reports',
            'GET /admin/notifications',
            'GET /admin/integrations/status',
            'GET /admin/audit-logs',
          ],
        },
      ],
    };
  }

  async getHealth(): Promise<ApiResponse<HealthStatus & { integrations?: Record<string, string> }>> {
    const dbUp = await this.prisma.isHealthy();

    return {
      success: true,
      data: {
        service: 'farmora-api',
        status: dbUp ? 'ok' : 'degraded',
        database: dbUp ? 'connected' : 'disconnected',
        version: '0.1.0',
        environment: process.env.NODE_ENV ?? 'development',
        timestamp: new Date().toISOString(),
        integrations: {
          email: this.emailProvider?.providerName ?? 'mock',
          sms: this.smsProvider?.providerName ?? 'mock',
          push: this.pushProvider?.providerName ?? 'mock',
          maps: this.mapsProvider?.providerName ?? 'haversine',
          storage: this.storageProvider?.providerName ?? 'local',
          realtime: 'sse',
          payment: process.env.ACTIVE_PAYMENT_METHODS?.trim() || 'COD,UPI',
        },
      },
      timestamp: new Date().toISOString(),
    };
  }
}
