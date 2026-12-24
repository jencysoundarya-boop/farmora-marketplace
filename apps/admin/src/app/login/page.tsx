'use client';

import { UserRole } from '@farmora/types';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiClientError } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';
import { useAdminAuthStore } from '@/store/useAdminAuthStore';

export default function AdminLoginPage() {
  const router = useRouter();
  const { hydrated, hydrate, accessToken, user, setSession } =
    useAdminAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (hydrated && accessToken && user?.role === UserRole.ADMIN) {
      router.replace('/');
    }
  }, [hydrated, accessToken, user, router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage('Please enter your administrator email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await adminService.login(email, password);
      if (session.user.role !== UserRole.ADMIN) {
        setErrorMessage(
          'Access denied: only FARMORA administrators may sign into this console.',
        );
        return;
      }
      setSession(session);
      router.replace('/');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to reach the FARMORA API server.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-light-bg p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-sage-green bg-white shadow-xl md:grid-cols-5">
        <div className="flex flex-col justify-between bg-forest-green p-8 text-white md:col-span-2">
          <div>
            <div className="inline-flex items-center justify-center rounded-2xl bg-white px-4 py-3 shadow-sm">
              <Image
                src="/farmora-logo.png"
                alt="FARMORA — Farm to Home, Fresh to You"
                width={220}
                height={54}
                className="h-auto w-full max-w-[220px] object-contain"
                priority
              />
            </div>
            <p className="mt-5 text-sm font-semibold text-accent-gold">
              Operations Admin Console
            </p>
            <p className="mt-3 text-xs leading-relaxed text-cream/85">
              Operations control plane for farmer verification, delivery
              partner coordination, produce inventory oversight, and Cash on
              Delivery reconciliation.
            </p>
          </div>

          <div className="mt-8 rounded-2xl border border-white/20 bg-white/10 p-4 text-xs">
            <p className="font-semibold text-accent-gold">
              Protected Administrator Access
            </p>
            <p className="mt-1 text-cream/85">
              Server-side JWT &amp; RBAC verified. All administrative actions are
              audit logged.
            </p>
          </div>
        </div>

        <div className="p-8 md:col-span-3">
          <h2 className="text-xl font-bold text-forest-green">
            Administrator Sign In
          </h2>
          <p className="mt-1 text-xs text-dark-text/70">
            Use your authorized FARMORA ADMIN credentials.
          </p>

          {errorMessage ? (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
              {errorMessage}
            </div>
          ) : null}

          <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-dark-text/75">
                Admin Email
              </label>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@farmora.local"
                className="mt-1.5 w-full rounded-xl border border-sage-green bg-cream px-4 py-2.5 text-sm text-dark-text outline-none focus:border-primary-green"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-dark-text/75">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full rounded-xl border border-sage-green bg-cream px-4 py-2.5 pr-16 text-sm text-dark-text outline-none focus:border-primary-green"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-primary-green hover:underline"
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-forest-green px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-green disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Signing In...' : 'Sign In to Admin Console'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
