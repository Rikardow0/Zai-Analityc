import React, { useEffect, useRef } from 'react';
import { drawBananaMascot } from './BananaMascot';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  title: string;
  quote: string;
  description: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  isOpen,
  title,
  quote,
  description,
  confirmLabel,
  onCancel,
  onConfirm,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (isOpen && canvasRef.current) {
      drawBananaMascot(canvasRef.current);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
      className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="bg-[#17201c] border border-red-800/60 w-full max-w-md rounded-2xl shadow-2xl p-6 text-center space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-24 h-24 mx-auto rounded-full overflow-hidden border-2 border-red-500/50 bg-[#0f1412]">
          <canvas ref={canvasRef} width={96} height={96} className="w-full h-full" />
        </div>
        <div>
          <h3 id="delete-modal-title" className="text-lg font-bold text-red-400">
            {title}
          </h3>
          <p className="text-xs text-[#e3ece8]/80 italic mt-1 font-mono">&ldquo;{quote}&rdquo;</p>
        </div>
        <p className="text-xs text-[#98aba2]">{description}</p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 bg-[#0f1412] hover:bg-[#1d2823] text-[#e3ece8] border border-[#2e453a] rounded-lg text-xs font-bold transition-colors"
          >
            No, conservar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition-colors"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
