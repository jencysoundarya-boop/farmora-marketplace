import { Global, Module } from '@nestjs/common';
import { EmailProvider } from './email.provider.js';
import { HttpLoggingInterceptor } from './http-logging.interceptor.js';
import { MapsProvider } from './maps.provider.js';
import { MonitoringService } from './monitoring.service.js';
import { ExpoPushProvider } from './push.provider.js';
import { SmsProvider } from './sms.provider.js';
import { StorageProvider } from './storage.provider.js';

@Global()
@Module({
  providers: [
    EmailProvider,
    SmsProvider,
    ExpoPushProvider,
    MapsProvider,
    StorageProvider,
    MonitoringService,
    HttpLoggingInterceptor,
  ],
  exports: [
    EmailProvider,
    SmsProvider,
    ExpoPushProvider,
    MapsProvider,
    StorageProvider,
    MonitoringService,
    HttpLoggingInterceptor,
  ],
})
export class IntegrationsModule {}
