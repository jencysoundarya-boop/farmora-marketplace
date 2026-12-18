import {
  Controller,
  Param,
  ParseUUIDPipe,
  Sse,
  UseGuards,
  type MessageEvent,
} from '@nestjs/common';
import { interval, map, merge, type Observable } from 'rxjs';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { OrderStreamGuard } from './order-stream.guard.js';
import { RealtimeService } from './realtime.service.js';

function withKeepAlive(stream$: Observable<MessageEvent>): Observable<MessageEvent> {
  if (process.env.NODE_ENV === 'test') {
    return stream$;
  }
  const heartbeat$ = interval(25_000).pipe(
    map(
      (): MessageEvent => ({
        type: 'HEARTBEAT',
        data: { timestamp: new Date().toISOString() },
      }),
    ),
  );
  return merge(stream$, heartbeat$);
}

@Controller('realtime')
export class RealtimeController {
  constructor(private readonly realtimeService: RealtimeService) {}

  @Sse('orders/stream')
  streamMyOrders(
    @CurrentUser() user: AuthenticatedUser,
  ): Observable<MessageEvent> {
    return withKeepAlive(this.realtimeService.subscribeForUser(user));
  }

  @UseGuards(OrderStreamGuard)
  @Sse('orders/:id/stream')
  async streamSingleOrder(
    @Param('id', ParseUUIDPipe) orderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Observable<MessageEvent>> {
    const order$ = await this.realtimeService.subscribeToOrder(orderId, user);
    return withKeepAlive(order$);
  }
}
