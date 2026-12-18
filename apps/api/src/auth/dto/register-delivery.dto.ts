import { IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { RegisterCustomerDto } from './register-customer.dto.js';

export class RegisterDeliveryDto extends RegisterCustomerDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  vehicleType: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  serviceArea: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  vehicleNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  licenseReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  addressLine?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  profilePhotoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  licenseImageUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  documentUrls?: string[];
}
