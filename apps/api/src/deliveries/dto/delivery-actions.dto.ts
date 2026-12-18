import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PickupStopStatus } from '../../generated/prisma/enums.js';

export class UpdateDeliveryAvailabilityDto {
  @IsBoolean()
  isAvailable: boolean;
}

export class UpdateDeliveryLocationDto {
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @IsBoolean()
  consent!: boolean;
}

export class RejectDeliveryAssignmentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}

export class UpdatePickupStopDto {
  @IsEnum(PickupStopStatus)
  status: PickupStopStatus;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  pickedUpItemsSummary?: string;
}

export class CompleteDeliveryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(12)
  otp: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  codCollectedAmountInr?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  proofImageUrl?: string;
}

export class FailDeliveryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}

export class ReconcileCodDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
