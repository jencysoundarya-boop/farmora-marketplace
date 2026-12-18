import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { ProduceCategory } from '../../generated/prisma/enums.js';

export class QueryProduceDto {
  @IsOptional()
  @IsEnum(ProduceCategory)
  category?: ProduceCategory;

  @IsOptional()
  @IsString()
  subcategory?: string;

  @IsOptional()
  @IsUUID()
  farmerId?: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  organic?: boolean;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class QueryMyProduceDto {
  @IsOptional()
  @IsIn(['all', 'active', 'inactive', 'low_stock', 'out_of_stock'])
  filter?: 'all' | 'active' | 'inactive' | 'low_stock' | 'out_of_stock';

  @IsOptional()
  @IsEnum(ProduceCategory)
  category?: ProduceCategory;

  @IsOptional()
  @IsString()
  search?: string;
}
