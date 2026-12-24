'use client';

import { UserRole } from '@farmora/types';
import { create } from 'zustand';
import type { AdminAuthSession, SafeAdminUser } from '@/types/admin';

const STORAGE_KEY = 'farmora.admin.session.v1';

interface AdminAuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: SafeAdminUser | null;
  hydrated: boolean;
  hydrate: () => void;
  setSession: (session: AdminAuthSession) => void;
  setTokens: (accessToken: string, refreshToken: string, expiresIn?: number) => void;
  clearSession: () => void;
}

function readStoredSession(): AdminAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminAuthSession;
    if (
      !parsed?.accessToken ||
      !parsed?.refreshToken ||
      parsed?.user?.role !== UserRole.ADMIN
    ) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

function persistSession(session: AdminAuthSession | null) {
  if (typeof window === 'undefined') return;
  if (!session) {
    window.localStorage.removeItem(STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export const useAdminAuthStore = create<AdminAuthState>((set, get) => ({
  accessToken: null,
  refreshToken: null,
  user: null,
  hydrated: false,

  hydrate: () => {
    if (get().hydrated) return;
    const stored = readStoredSession();
    set({
      accessToken: stored?.accessToken ?? null,
      refreshToken: stored?.refreshToken ?? null,
      user: stored?.user ?? null,
      hydrated: true,
    });
  },

  setSession: (session) => {
    if (session.user.role !== UserRole.ADMIN) {
      persistSession(null);
      set({
        accessToken: null,
        refreshToken: null,
        user: null,
        hydrated: true,
      });
      return;
    }
    persistSession(session);
    set({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      user: session.user,
      hydrated: true,
    });
  },

  setTokens: (accessToken, refreshToken, expiresIn) => {
    const user = get().user;
    if (!user || user.role !== UserRole.ADMIN) return;
    const stored = readStoredSession();
    const updated: AdminAuthSession = {
      user,
      accessToken,
      refreshToken,
      expiresIn:
        typeof expiresIn === 'number' && Number.isFinite(expiresIn)
          ? expiresIn
          : stored?.expiresIn ?? 900,
    };
    persistSession(updated);
    set({ accessToken, refreshToken });
  },

  clearSession: () => {
    persistSession(null);
    set({
      accessToken: null,
      refreshToken: null,
      user: null,
      hydrated: true,
    });
  },
}));
