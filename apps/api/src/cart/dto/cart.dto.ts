import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class UpsertCartItemDto {
  @IsUUID()
  produceItemId: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  quantity: number;
  @IsOptional()
  @IsString()
  @MaxLength(40)
  selectedLabel?: string;
}

export class UpdateCartQuantityDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  quantity: number;
}
