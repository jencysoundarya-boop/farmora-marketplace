import { Type } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsString,
  MaxLength,
} from 'class-validator';

export class AdjustProduceStockDto {
  @IsIn(['SET', 'DELTA'])
  mode: 'SET' | 'DELTA';

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  quantity: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reason: string;
}
