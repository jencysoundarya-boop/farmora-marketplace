import { Type } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class RecordCodCollectionDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class InitiateUpiPaymentDto {
  @IsUUID()
  orderId!: string;
}

export class UpiWebhookDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  eventId!: string;

  @IsIn(['PAYMENT_SUCCEEDED', 'PAYMENT_FAILED', 'PAYMENT_EXPIRED'])
  eventType!: 'PAYMENT_SUCCEEDED' | 'PAYMENT_FAILED' | 'PAYMENT_EXPIRED';

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  transactionRef!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amountInr!: number;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  gatewayTransactionId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  failureReason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  occurredAt?: string;
}

export class VerifyUpiPaymentAdminDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  gatewayTransactionId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
