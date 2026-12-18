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
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import { UserRole } from '../generated/prisma/enums.js';
import { UpdateFarmerProfileDto } from './dto/update-farmer-profile.dto.js';
import { FarmersService } from './farmers.service.js';

@Controller('farmers')
export class FarmersController {
  constructor(private readonly farmersService: FarmersService) {}

  @Roles(UserRole.FARMER)
  @Get('me')
  async getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    const profile = await this.farmersService.getMyProfile(user.userId);
    return wrapResponse(profile);
  }

  @Roles(UserRole.FARMER)
  @Patch('me')
  async updateMyProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateFarmerProfileDto,
  ) {
    const updated = await this.farmersService.updateMyProfile(user.userId, dto);
    return wrapResponse(updated, 'Farm profile updated.');
  }

  @Roles(UserRole.FARMER)
  @Get('me/dashboard')
  async getMyDashboard(@CurrentUser() user: AuthenticatedUser) {
    const dashboard = await this.farmersService.getDashboard(user.userId);
    return wrapResponse(dashboard);
  }

  @Roles(UserRole.FARMER)
  @Get('me/analytics')
  async getMyAnalytics(
    @CurrentUser() user: AuthenticatedUser,
    @Query('period') period?: string,
  ) {
    const days = period === '7d' ? 7 : period === '90d' ? 90 : 30;
    const analytics = await this.farmersService.getAnalytics(
      user.userId,
      days,
    );
    return wrapResponse(analytics);
  }

  @Public()
  @Get()
  async listFarmers() {
    const farmers = await this.farmersService.listFarmers();
    return wrapResponse(farmers);
  }

  @Public()
  @Get(':id')
  async getFarmer(@Param('id', ParseUUIDPipe) id: string) {
    const farmer = await this.farmersService.getFarmerById(id);
    return wrapResponse(farmer);
  }
}
