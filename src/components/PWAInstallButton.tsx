import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full py-2 px-3 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        Instalar aplicación
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full py-2 px-3 bg-[#2e453a]/60 hover:bg-[#2e453a] text-[#e3ece8] border border-[#bfdd31]/30 rounded-lg font-semibold text-xs flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
        >
          <Share className="w-4 h-4 shrink-0 text-[#bfdd31]" />
          Instalar en iOS
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-[#17201c] border border-[#2e453a] p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Instalar en iPhone / iPad</h3>
                <button
                  type="button"
                  aria-label="Cerrar guía de instalación"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-2 text-[#98aba2] hover:text-white rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-[#e3ece8]/85 space-y-2 list-decimal list-inside">
                <li>
                  Toca el botón <strong>Compartir</strong> en la barra de Safari.
                </li>
                <li>
                  Desplázate y selecciona <strong>Añadir a pantalla de inicio</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-lg bg-[#bfdd31] text-[#0f1412] font-bold text-sm"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
