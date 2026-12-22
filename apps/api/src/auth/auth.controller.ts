import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { wrapResponse } from '../common/api-response.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { AdminLoginDto, LoginDto } from './dto/login.dto.js';
import {
  ConfirmVerificationDto,
  ForgotPasswordDto,
  RequestPhoneVerificationDto,
  ResetPasswordDto,
} from './dto/recovery-verification.dto.js';
import { LogoutDto, RefreshTokenDto } from './dto/refresh-token.dto.js';
import { RegisterCustomerDto } from './dto/register-customer.dto.js';
import { RegisterDeliveryDto } from './dto/register-delivery.dto.js';
import { RegisterFarmerDto } from './dto/register-farmer.dto.js';
import type {
  AuthenticatedUser,
  RequestClientMeta,
} from './types/auth-user.type.js';

function extractClientMeta(req: Request): RequestClientMeta {
  const userAgentHeader = req.headers['user-agent'];
  return {
    ipAddress: req.ip,
    deviceInfo: Array.isArray(userAgentHeader)
      ? userAgentHeader[0]
      : userAgentHeader,
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: () => Number(process.env.AUTH_THROTTLE_LIMIT ?? 15), ttl: 60_000 } })
  @Post('register/customer')
  async registerCustomer(
    @Body() dto: RegisterCustomerDto,
    @Req() req: Request,
  ) {
    const result = await this.authService.registerCustomer(
      dto,
      extractClientMeta(req),
    );
    return wrapResponse(result, 'Customer account registered.');
  }

  @Public()
  @Throttle({ default: { limit: () => Number(process.env.AUTH_THROTTLE_LIMIT ?? 15), ttl: 60_000 } })
  @Post('register/farmer')
  async registerFarmer(@Body() dto: RegisterFarmerDto, @Req() req: Request) {
    const result = await this.authService.registerFarmer(
      dto,
      extractClientMeta(req),
    );
    return wrapResponse(result, 'Farmer account registered.');
  }

  @Public()
  @Throttle({ default: { limit: () => Number(process.env.AUTH_THROTTLE_LIMIT ?? 15), ttl: 60_000 } })
  @Post('register/delivery')
  async registerDelivery(
    @Body() dto: RegisterDeliveryDto,
    @Req() req: Request,
  ) {
    const result = await this.authService.registerDeliveryPartner(
      dto,
      extractClientMeta(req),
    );
    return wrapResponse(result, 'Delivery partner account registered.');
  }

  @Public()
  @Throttle({ default: { limit: () => Number(process.env.AUTH_THROTTLE_LIMIT ?? 10), ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const result = await this.authService.login(dto, extractClientMeta(req));
    return wrapResponse(result, 'Login successful.');
  }

  @Public()
  @Throttle({ default: { limit: () => Number(process.env.AUTH_THROTTLE_LIMIT ?? 5), ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('admin/login')
  async adminLogin(@Body() dto: AdminLoginDto, @Req() req: Request) {
    const result = await this.authService.adminLogin(
      dto,
      extractClientMeta(req),
    );
    return wrapResponse(result, 'Administrator login successful.');
  }

  @Public()
  @Throttle({ default: { limit: () => Number(process.env.AUTH_THROTTLE_LIMIT ?? 20), ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    const result = await this.authService.refreshTokens(
      dto.refreshToken,
      extractClientMeta(req),
    );
    return wrapResponse(result, 'Session refreshed.');
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: LogoutDto,
  ) {
    const result = await this.authService.logout(user.userId, dto.refreshToken);
    return wrapResponse(result, 'Logged out from current session.');
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout-all')
  async logoutAll(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.authService.logoutAll(user.userId);
    return wrapResponse(result, 'Logged out from all sessions.');
  }

  @Public()
  @Throttle({ default: { limit: () => Number(process.env.AUTH_THROTTLE_LIMIT ?? 5), ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    const result = await this.authService.forgotPassword(dto.email);
    return wrapResponse(result);
  }

  @Public()
  @Throttle({ default: { limit: () => Number(process.env.AUTH_THROTTLE_LIMIT ?? 5), ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(@Body() dto: ResetPasswordDto) {
    const result = await this.authService.resetPassword(
      dto.token,
      dto.newPassword,
    );
    return wrapResponse(result, 'Password has been reset.');
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('verify/email/request')
  async requestEmailVerification(@CurrentUser() user: AuthenticatedUser) {
    const result = await this.authService.requestEmailVerification(user.userId);
    return wrapResponse(result);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('verify/email/confirm')
  async confirmEmailVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConfirmVerificationDto,
  ) {
    const result = await this.authService.confirmEmailVerification(
      user.userId,
      dto.token,
    );
    return wrapResponse(result, 'Email verified.');
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('verify/phone/request')
  async requestPhoneVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestPhoneVerificationDto,
  ) {
    const result = await this.authService.requestPhoneVerification(
      user.userId,
      dto.phone,
    );
    return wrapResponse(result);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('verify/phone/confirm')
  async confirmPhoneVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ConfirmVerificationDto,
  ) {
    const result = await this.authService.confirmPhoneVerification(
      user.userId,
      dto.token,
    );
    return wrapResponse(result, 'Phone number verified.');
  }
}
