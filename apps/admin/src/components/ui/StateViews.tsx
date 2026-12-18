'use client';

export function LoadingState({ label = 'Loading data...' }: { label?: string }) {
  return (
    <div className="rounded-2xl border border-sage-green bg-white p-10 text-center shadow-sm">
      <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-sage-green border-t-forest-green" />
      <p className="mt-3 text-sm font-medium text-dark-text/75">{label}</p>
    </div>
  );
}

export function ErrorState({
  message = 'Unable to load records from the FARMORA API.',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-900">
      <p className="text-sm font-semibold">Request Failed</p>
      <p className="mt-1 text-xs text-red-800">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg bg-red-800 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-900"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-primary-green/35 bg-cream p-10 text-center">
      <p className="text-sm font-semibold text-forest-green">{title}</p>
      {description ? (
        <p className="mt-1 text-xs text-dark-text/70">{description}</p>
      ) : null}
    </div>
  );
}

export function PaginationBar({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sage-green bg-white px-4 py-3 text-xs text-dark-text/80">
      <span>
        Page <strong className="text-forest-green">{page}</strong> of{' '}
        <strong className="text-forest-green">{totalPages}</strong> ({total}{' '}
        total records)
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded-lg border border-sage-green px-3 py-1.5 font-medium text-forest-green transition hover:bg-light-bg disabled:cursor-not-allowed disabled:opacity-45"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="rounded-lg border border-sage-green px-3 py-1.5 font-medium text-forest-green transition hover:bg-light-bg disabled:cursor-not-allowed disabled:opacity-45"
        >
          Next
        </button>
      </div>
    </div>
  );
}
