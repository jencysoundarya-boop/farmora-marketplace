import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { wrapResponse } from '../common/api-response.js';
import { UserRole } from '../generated/prisma/enums.js';
import { CouponsService } from './coupons.service.js';
import {
  CreateCouponDto,
  ToggleCouponStatusDto,
  UpdateCouponDto,
  ValidateCouponDto,
} from './dto/coupon.dto.js';

@Controller()
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Public()
  @Get('coupons/available')
  async listAvailable(@CurrentUser() user?: AuthenticatedUser) {
    const coupons = await this.couponsService.listAvailableForCustomer(user);
    return wrapResponse(coupons);
  }

  @Roles(UserRole.CUSTOMER)
  @Get('coupons/eligibility')
  async getCustomerEligibility(@CurrentUser() user: AuthenticatedUser) {
    const coupons = await this.couponsService.listAvailableForCustomer(user);
    return wrapResponse(coupons);
  }

  @Roles(UserRole.CUSTOMER)
  @HttpCode(HttpStatus.OK)
  @Post('coupons/validate')
  async validateCoupon(
    @Body() dto: ValidateCouponDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const result = await this.couponsService.validateCouponForCustomer(
      dto.code,
      user.userId,
    );
    return wrapResponse(result);
  }

  // ===== ADMIN COUPON MANAGEMENT =====

  @Roles(UserRole.ADMIN)
  @Get('admin/coupons')
  async listAdminCoupons() {
    const coupons = await this.couponsService.listAllCouponsAdmin();
    return wrapResponse(coupons);
  }

  @Roles(UserRole.ADMIN)
  @Get('admin/coupons/analytics')
  async getCouponAnalytics(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const analytics = await this.couponsService.getCouponAnalyticsAdmin(
      from,
      to,
    );
    return wrapResponse(analytics);
  }

  @Roles(UserRole.ADMIN)
  @Post('admin/coupons')
  async createCoupon(
    @Body() dto: CreateCouponDto,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const created = await this.couponsService.createCouponAdmin(
      dto,
      admin,
      req.ip,
    );
    return wrapResponse(created, 'Coupon created successfully.');
  }

  @Roles(UserRole.ADMIN)
  @Patch('admin/coupons/:id')
  async updateCoupon(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCouponDto,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const updated = await this.couponsService.updateCouponAdmin(
      id,
      dto,
      admin,
      req.ip,
    );
    return wrapResponse(updated, 'Coupon updated successfully.');
  }

  @Roles(UserRole.ADMIN)
  @Patch('admin/coupons/:id/status')
  async toggleCouponStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ToggleCouponStatusDto,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const updated = await this.couponsService.setCouponStatusAdmin(
      id,
      dto.isActive,
      admin,
      req.ip,
    );
    return wrapResponse(
      updated,
      dto.isActive ? 'Coupon activated.' : 'Coupon deactivated.',
    );
  }

  @Roles(UserRole.ADMIN)
  @Delete('admin/coupons/:id')
  async deleteCoupon(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const result = await this.couponsService.deleteCouponAdmin(
      id,
      admin,
      req.ip,
    );
    return wrapResponse(
      result,
      result.deleted
        ? 'Coupon deleted.'
        : 'Coupon has redemption history and was deactivated instead.',
    );
  }

  @Roles(UserRole.ADMIN)
  @Get('admin/coupons/:id/redemptions')
  async listRedemptions(@Param('id', ParseUUIDPipe) id: string) {
    const redemptions = await this.couponsService.getCouponRedemptionsAdmin(id);
    return wrapResponse(redemptions);
  }
}
