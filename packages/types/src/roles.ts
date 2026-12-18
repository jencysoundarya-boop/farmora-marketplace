export enum UserRole {
  CUSTOMER = 'CUSTOMER',
  FARMER = 'FARMER',
  DELIVERY_PARTNER = 'DELIVERY_PARTNER',
  ADMIN = 'ADMIN',
}

export type MobileUserRole =
  | UserRole.CUSTOMER
  | UserRole.FARMER
  | UserRole.DELIVERY_PARTNER;

export interface RoleMetadata {
  role: UserRole;
  label: string;
  description: string;
  platform: 'mobile' | 'web';
}

export const ROLE_METADATA: Record<UserRole, RoleMetadata> = {
  [UserRole.CUSTOMER]: {
    role: UserRole.CUSTOMER,
    label: 'Customer',
    description: 'Browse farm-fresh produce, place orders, and track home deliveries.',
    platform: 'mobile',
  },
  [UserRole.FARMER]: {
    role: UserRole.FARMER,
    label: 'Farmer',
    description: 'Manage farm harvest listings, inventory, pricing, and incoming orders.',
    platform: 'mobile',
  },
  [UserRole.DELIVERY_PARTNER]: {
    role: UserRole.DELIVERY_PARTNER,
    label: 'Delivery Partner',
    description: 'Accept farm pickup assignments and complete doorstep deliveries.',
    platform: 'mobile',
  },
  [UserRole.ADMIN]: {
    role: UserRole.ADMIN,
    label: 'Administrator',
    description: 'Oversee farmers, customers, delivery partners, catalog, and marketplace operations.',
    platform: 'web',
  },
};
