import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class AssignDeliveryDto {
  @IsUUID()
  orderId: string;

  @IsUUID()
  deliveryPartnerId: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  pickupNotes?: string;
}
