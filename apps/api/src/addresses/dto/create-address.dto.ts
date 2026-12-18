import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateAddressDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  label: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  recipientName?: string;

  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s()]{7,18}$/, {
    message: 'Phone number format is invalid.',
  })
  phone?: string;

  @IsString()
  @MinLength(4)
  @MaxLength(200)
  street: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  state: string;

  @IsString()
  @MinLength(4)
  @MaxLength(16)
  postalCode: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
