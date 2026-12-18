import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail()
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(16)
  token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'Password must include at least one uppercase letter, one lowercase letter, and one digit.',
  })
  newPassword: string;
}

export class ConfirmVerificationDto {
  @IsString()
  @MinLength(4)
  @MaxLength(64)
  token: string;
}

export class RequestPhoneVerificationDto {
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s()]{7,18}$/, {
    message: 'Phone number format is invalid.',
  })
  phone?: string;
}
