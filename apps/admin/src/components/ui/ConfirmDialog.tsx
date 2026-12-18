'use client';

import { useState } from 'react';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'forest',
  requireReason = false,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter reason for audit log...',
  isSubmitting = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'forest' | 'danger';
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');

  if (!open) return null;

  const canSubmit = !requireReason || reason.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-sage-green bg-white p-6 shadow-xl">
        <h3 className="text-lg font-bold text-forest-green">{title}</h3>
        <p className="mt-2 text-sm text-dark-text/80">{description}</p>

        {requireReason ? (
          <div className="mt-4">
            <label className="block text-xs font-semibold uppercase tracking-wide text-dark-text/70">
              {reasonLabel} *
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="mt-1.5 w-full rounded-xl border border-sage-green bg-cream px-3 py-2 text-sm text-dark-text outline-none focus:border-primary-green"
            />
          </div>
        ) : null}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => {
              setReason('');
              onCancel();
            }}
            className="rounded-xl border border-sage-green px-4 py-2 text-sm font-semibold text-dark-text transition hover:bg-light-bg disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting || !canSubmit}
            onClick={() => {
              const trimmed = reason.trim();
              setReason('');
              onConfirm(trimmed);
            }}
            className={`rounded-xl px-4 py-2 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
              tone === 'danger'
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-forest-green hover:bg-primary-green'
            }`}
          >
            {isSubmitting ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
