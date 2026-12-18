import { Global, Module } from '@nestjs/common';
import { OrderStreamGuard } from './order-stream.guard.js';
import { RealtimeController } from './realtime.controller.js';
import { RealtimeService } from './realtime.service.js';

@Global()
@Module({
  controllers: [RealtimeController],
  providers: [RealtimeService, OrderStreamGuard],
  exports: [RealtimeService],
})
export class RealtimeModule {}
