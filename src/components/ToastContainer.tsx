import React from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/finance';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-16 md:bottom-5 left-4 right-4 md:left-1/2 md:right-auto md:-translate-x-1/2 z-50 flex flex-col items-center gap-2 pointer-events-none"
    >
      {toasts.map((t) => {
        const borderClass =
          t.type === 'success'
            ? 'border-[#bfdd31]/70'
            : t.type === 'error'
              ? 'border-red-500/70'
              : 'border-[#d9a324]/70';
        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'error'
              ? AlertTriangle
              : Info;
        const iconColor =
          t.type === 'success'
            ? 'text-[#bfdd31]'
            : t.type === 'error'
              ? 'text-red-400'
              : 'text-[#d9a324]';

        return (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#17201c] border ${borderClass} shadow-xl text-sm text-[#e3ece8] max-w-sm ml-auto w-full md:w-auto`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
              <span className="truncate">{t.message}</span>
            </div>
            <button
              type="button"
              aria-label="Cerrar notificación"
              onClick={() => onDismiss(t.id)}
              className="text-[#98aba2] hover:text-white p-1 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
