import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import { UserRole } from '../generated/prisma/enums.js';
import { UpdateMyProfileDto } from './dto/update-my-profile.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  async getMe(@CurrentUser() user: AuthenticatedUser) {
    const profile = await this.usersService.getUserById(user.userId);
    return wrapResponse(profile);
  }

  @Patch('me')
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateMyProfileDto,
  ) {
    const updated = await this.usersService.updateOwnProfile(user.userId, dto);
    return wrapResponse(updated, 'Profile updated.');
  }

  @Roles(UserRole.ADMIN)
  @Get()
  async listUsers(@Query('role') role?: UserRole) {
    const users = await this.usersService.listUsers(role);
    return wrapResponse(users);
  }

  @Roles(UserRole.ADMIN)
  @Get(':id')
  async getUser(@Param('id', ParseUUIDPipe) id: string) {
    const user = await this.usersService.getUserById(id);
    return wrapResponse(user);
  }
}
