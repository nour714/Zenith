'use client';

import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useDialogFocus } from '@/lib/useDialogFocus';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Accessible confirmation modal replacing native browser `window.confirm()`.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  loading = false,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();

  useDialogFocus(open, dialogRef);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overscroll-contain bg-black/20 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="w-full max-w-md rounded-2xl border border-black/[0.06] bg-white p-5 shadow-[0_24px_48px_-16px_rgba(15,23,42,0.16)] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EF5A5A]/12 text-[#B91C1C]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id={titleId}
                className="text-base font-semibold text-[#141518]"
              >
                {title}
              </h2>
              <p
                id={descId}
                className="mt-1 text-xs leading-relaxed text-[#666A73]"
              >
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label={cancelLabel}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full p-1.5 text-[#666A73] transition-colors hover:bg-[#F4F5F7] hover:text-[#141518] disabled:opacity-50 sm:h-8 sm:w-8 sm:min-h-8 sm:min-w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="masar-btn-secondary px-4 py-2"
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#DC2626] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#B91C1C] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
