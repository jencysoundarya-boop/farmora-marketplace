import {
  BadRequestException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { RealtimeService } from './realtime.service.js';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class OrderStreamGuard implements CanActivate {
  constructor(private readonly realtimeService: RealtimeService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const rawId = req.params?.id;
    const orderId = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!orderId || !UUID_REGEX.test(orderId)) {
      throw new BadRequestException('Validation failed (uuid is expected)');
    }
    if (!req.user) {
      return false;
    }

    await this.realtimeService.assertCanSubscribeToOrder(orderId, req.user);
    return true;
  }
}
