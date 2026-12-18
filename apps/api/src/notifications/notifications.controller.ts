import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import {
  QueryNotificationsDto,
  RegisterPushTokenDto,
  RemovePushTokenDto,
  UpdateNotificationPreferencesDto,
} from './dto/notifications.dto.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  async listNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryNotificationsDto,
  ) {
    const result = await this.notificationsService.listForUser(
      user.userId,
      query.unreadOnly === 'true',
      query.page ?? 1,
      query.limit ?? 25,
    );
    return wrapResponse(result);
  }

  @Get('preferences')
  async getPreferences(@CurrentUser() user: AuthenticatedUser) {
    const prefs = await this.notificationsService.getPreferences(user.userId);
    return wrapResponse(prefs);
  }

  @Patch('preferences')
  async updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateNotificationPreferencesDto,
  ) {
    const prefs = await this.notificationsService.updatePreferences(
      user.userId,
      dto,
    );
    return wrapResponse(prefs, 'Notification preferences updated.');
  }

  @Get('push-tokens')
  async listPushTokens(@CurrentUser() user: AuthenticatedUser) {
    const tokens = await this.notificationsService.listPushTokens(user.userId);
    return wrapResponse(tokens);
  }

  @Post('push-tokens')
  async registerPushToken(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterPushTokenDto,
  ) {
    const saved = await this.notificationsService.registerPushToken(
      user.userId,
      dto,
    );
    return wrapResponse(saved, 'Push token registered.');
  }

  @Delete('push-tokens')
  async removePushToken(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RemovePushTokenDto,
  ) {
    const removed = await this.notificationsService.deactivatePushToken(
      user.userId,
      dto.token,
    );
    return wrapResponse(removed, 'Push token deactivated.');
  }

  @Patch(':id/read')
  async markRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const updated = await this.notificationsService.markRead(id, user.userId);
    return wrapResponse(updated, 'Notification marked as read.');
  }

  @Post('read-all')
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.notificationsService.markAllRead(user.userId);
    return wrapResponse(result, 'Notifications marked as read.');
  }
}
