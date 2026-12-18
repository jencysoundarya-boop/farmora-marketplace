import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { FarmerOrderStatus, OrderStatus } from '../../generated/prisma/enums.js';

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status: OrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CancelOrderDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class UpdateFarmerOrderStatusDto {
  @IsEnum(FarmerOrderStatus)
  status: FarmerOrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
