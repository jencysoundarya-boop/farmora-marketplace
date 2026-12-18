import { UserRole } from '@farmora/types';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[0-9+\-\s()]{7,18}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  return PHONE_REGEX.test(phone.trim());
}

export function isValidUserRole(role: string): role is UserRole {
  return Object.values(UserRole).includes(role as UserRole);
}

export function validatePositivePrice(amount: number): ValidationResult {
  const errors: string[] = [];
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push('Price must be a positive number.');
  }
  return { valid: errors.length === 0, errors };
}

export function validatePositiveQuantity(quantity: number): ValidationResult {
  const errors: string[] = [];
  if (!Number.isFinite(quantity) || quantity <= 0) {
    errors.push('Quantity must be greater than zero.');
  }
  return { valid: errors.length === 0, errors };
}
