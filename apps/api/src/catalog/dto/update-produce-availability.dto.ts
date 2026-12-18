import { Type } from 'class-transformer';
import { IsBoolean, IsNumber, IsOptional, Min } from 'class-validator';

export class UpdateProduceAvailabilityDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  availableQty?: number;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}
