import { IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from '../../generated/prisma/enums.js';

const MOBILE_LOGIN_ROLES = [
  UserRole.CUSTOMER,
  UserRole.FARMER,
  UserRole.DELIVERY_PARTNER,
] as const;

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  password: string;

  @IsOptional()
  @IsIn(MOBILE_LOGIN_ROLES, {
    message: 'expectedRole must be CUSTOMER, FARMER, or DELIVERY_PARTNER.',
  })
  expectedRole?: (typeof MOBILE_LOGIN_ROLES)[number];
}

export class AdminLoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  password: string;
}
