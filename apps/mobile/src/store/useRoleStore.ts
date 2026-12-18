import { create } from 'zustand';
import { UserRole, type MobileUserRole } from '@farmora/types';

interface RoleState {
  activeRole: MobileUserRole;
  setActiveRole: (role: MobileUserRole) => void;
}

export const useRoleStore = create<RoleState>((set) => ({
  activeRole: UserRole.CUSTOMER,
  setActiveRole: (role) => set({ activeRole: role }),
}));
