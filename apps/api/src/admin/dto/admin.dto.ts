import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  DeliveryStatus,
  OrderStatus,
  ProduceCategory,
} from '../../generated/prisma/enums.js';

export class AdminListQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class AdminFarmersQueryDto extends AdminListQueryDto {
  @IsOptional()
  @IsIn(['all', 'pending', 'verified', 'rejected', 'suspended'])
  status?: 'all' | 'pending' | 'verified' | 'rejected' | 'suspended';
}

export class AdminCustomersQueryDto extends AdminListQueryDto {
  @IsOptional()
  @IsIn(['all', 'active', 'suspended'])
  status?: 'all' | 'active' | 'suspended';
}

export class AdminDeliveryPartnersQueryDto extends AdminListQueryDto {
  @IsOptional()
  @IsIn([
    'all',
    'pending',
    'verified',
    'rejected',
    'suspended',
    'online',
    'offline',
  ])
  status?:
    | 'all'
    | 'pending'
    | 'verified'
    | 'rejected'
    | 'suspended'
    | 'online'
    | 'offline';
}

export class AdminProductsQueryDto extends AdminListQueryDto {
  @IsOptional()
  @IsEnum(ProduceCategory)
  category?: ProduceCategory;

  @IsOptional()
  @IsUUID()
  farmerId?: string;

  @IsOptional()
  @IsIn(['all', 'active', 'inactive', 'low', 'out'])
  stockStatus?: 'all' | 'active' | 'inactive' | 'low' | 'out';
}

export class AdminOrdersQueryDto extends AdminListQueryDto {
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

export class AdminDeliveriesQueryDto extends AdminListQueryDto {
  @IsOptional()
  @IsEnum(DeliveryStatus)
  status?: DeliveryStatus;
}

export class AdminRejectVerificationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class AdminUpdateAccountStatusDto {
  @IsBoolean()
  isActive!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AdminReportsQueryDto {
  @IsIn([
    'sales',
    'orders',
    'farmers',
    'customers',
    'inventory',
    'deliveries',
    'cod',
  ])
  type!:
    | 'sales'
    | 'orders'
    | 'farmers'
    | 'customers'
    | 'inventory'
    | 'deliveries'
    | 'cod';

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
