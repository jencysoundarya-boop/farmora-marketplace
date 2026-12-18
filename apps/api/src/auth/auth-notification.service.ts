import { Injectable, Logger, Optional } from '@nestjs/common';
import { EmailProvider } from '../integrations/email.provider.js';
import { SmsProvider } from '../integrations/sms.provider.js';

export interface AuthTokenDispatchPayload {
  userId: string;
  target: string;
  token: string;
  expiresAt: Date;
}

export interface RegistrationConfirmationPayload {
  userId: string;
  email: string;
  fullName: string;
  role: string;
}

@Injectable()
export class AuthNotificationService {
  private readonly logger = new Logger(AuthNotificationService.name);

  constructor(
    @Optional() private readonly emailProvider?: EmailProvider,
    @Optional() private readonly smsProvider?: SmsProvider,
  ) {}

  async sendRegistrationConfirmation(
    payload: RegistrationConfirmationPayload,
  ): Promise<void> {
    this.logger.log(
      `Registration confirmation dispatched for user=${payload.userId} role=${payload.role}`,
    );
    if (this.emailProvider) {
      await this.emailProvider.sendEmail({
        to: payload.email,
        subject: 'Welcome to FARMORA – From Farm to Home',
        template: 'registration_confirmation',
        text: `Hello ${payload.fullName}, your FARMORA ${payload.role} account has been registered.`,
        html: `<p>Hello <strong>${payload.fullName}</strong>,</p><p>Your FARMORA <strong>${payload.role}</strong> account is now registered.</p>`,
      });
    }
  }

  async sendPasswordReset(payload: AuthTokenDispatchPayload): Promise<void> {
    this.logger.log(
      `Password reset token issued for user=${payload.userId} (expires=${payload.expiresAt.toISOString()})`,
    );
    if (this.emailProvider) {
      await this.emailProvider.sendEmail({
        to: payload.target,
        subject: 'FARMORA Password Reset Request',
        template: 'password_reset',
        text: `Use your password reset code before ${payload.expiresAt.toISOString()}: ${payload.token}`,
        html: `<p>You requested a password reset on FARMORA.</p><p>Reset token: <code>${payload.token}</code></p><p>Expires at ${payload.expiresAt.toISOString()}</p>`,
      });
    }
  }

  async sendEmailVerification(payload: AuthTokenDispatchPayload): Promise<void> {
    this.logger.log(
      `Email verification code issued for user=${payload.userId} (expires=${payload.expiresAt.toISOString()})`,
    );
    if (this.emailProvider) {
      await this.emailProvider.sendEmail({
        to: payload.target,
        subject: 'Verify Your FARMORA Email Address',
        template: 'email_verification',
        text: `Your FARMORA email verification code is ${payload.token}. It expires at ${payload.expiresAt.toISOString()}.`,
        html: `<p>Your FARMORA verification code is <strong>${payload.token}</strong>.</p><p>Expires at ${payload.expiresAt.toISOString()}</p>`,
      });
    }
  }

  async sendPhoneVerification(payload: AuthTokenDispatchPayload): Promise<void> {
    this.logger.log(
      `Phone verification OTP issued for user=${payload.userId} (expires=${payload.expiresAt.toISOString()})`,
    );
    if (this.smsProvider) {
      await this.smsProvider.sendSms({
        toPhone: payload.target,
        template: 'phone_verification_otp',
        body: `Your FARMORA verification OTP is ${payload.token}. Valid for 15 minutes.`,
        containsSensitiveOtp: true,
      });
    }
  }
}
