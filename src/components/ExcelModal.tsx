import React, { useRef } from 'react';
import { FileSpreadsheet, Upload, Download, X } from 'lucide-react';

interface ExcelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: () => void;
  onImportFile: (file: File) => void;
}

export const ExcelModal: React.FC<ExcelModalProps> = ({
  isOpen,
  onClose,
  onExport,
  onImportFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportFile(file);
      e.target.value = '';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#17201c] border border-[#2e453a] w-full max-w-lg rounded-t-2xl md:rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#2e453a]/50 bg-[#0f1412]/70 flex items-center justify-between">
          <h2 id="excel-modal-title" className="text-base font-bold text-white flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#bfdd31]" />
            Sincronización Excel (.xlsx)
          </h2>
          <button
            type="button"
            aria-label="Cerrar sincronización Excel"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-xs text-[#98aba2] leading-relaxed">
            Exporta tu base financiera completa (presupuestos, activos, pasivos, patrimonios, trading y objetivos) a{' '}
            <code className="bg-[#0f1412] px-1.5 py-0.5 rounded text-[#bfdd31] font-mono">.xlsx</code>{' '}
            o importa un archivo para carga masiva 100% offline.
          </p>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#bfdd31]">Estructura de columnas:</span>
            <div className="bg-[#0f1412] p-3 rounded-lg text-[11px] font-mono text-[#98aba2] border border-[#2e453a]/50 overflow-x-auto whitespace-nowrap">
              ID | Módulo | Fecha | Hora | Concepto/Nombre | Monto | Estado | Fecha Planeada | Fecha Real | Notas
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleFile}
            className="hidden"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="py-3 px-4 bg-[#2e453a] hover:bg-[#3a5749] text-white font-bold rounded-lg text-xs inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Upload className="w-4 h-4 text-[#bfdd31]" />
              Importar Excel
            </button>
            <button
              type="button"
              onClick={onExport}
              className="py-3 px-4 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] font-extrabold rounded-lg text-xs inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              Exportar Base Completa
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
