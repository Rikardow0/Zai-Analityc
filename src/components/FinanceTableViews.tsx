import React, { useMemo, useState } from 'react';
import {
  Plus,
  Wand2,
  Search,
  Pencil,
  Trash2,
  FileSpreadsheet,
  Paperclip,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import type {
  ActivoItem,
  ObjetivoItem,
  PasivoItem,
  PatrimonioItem,
  TradingItem,
} from '../types/finance';
import {
  calculateAccruedInterest,
  calculateAppreciationDepreciation,
  calculateDaysElapsed,
  calculateDaysRemaining,
  calculateROI,
  formatCurrency,
} from '../utils/calculations';

interface ModuleToolbarProps {
  addLabel: string;
  searchPlaceholder: string;
  searchLabel: string;
  query: string;
  onQueryChange: (value: string) => void;
  onAdd: () => void;
  onAutofill: () => void;
}

const ModuleToolbar: React.FC<ModuleToolbarProps> = ({
  addLabel,
  searchPlaceholder,
  searchLabel,
  query,
  onQueryChange,
  onAdd,
  onAutofill,
}) => (
  <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={onAdd}
        className="px-4 py-2 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] font-bold rounded-lg text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
      >
        <Plus className="w-4 h-4" />
        {addLabel}
      </button>
      <button
        type="button"
        onClick={onAutofill}
        className="px-3.5 py-2 bg-[#2e453a]/60 border border-[#2e453a] hover:border-[#bfdd31]/50 text-[#e3ece8] font-medium rounded-lg text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
      >
        <Wand2 className="w-4 h-4 text-[#bfdd31]" />
        Auto-Cargar
      </button>
    </div>

    <div className="relative w-full sm:w-64">
      <Search className="w-4 h-4 text-[#98aba2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="search"
        aria-label={searchLabel}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={searchPlaceholder}
        className="w-full bg-[#0f1412] border border-[#2e453a]/60 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-[#98aba2]/60 focus:outline-none focus:border-[#bfdd31]"
      />
    </div>
  </div>
);

const AttachmentLink: React.FC<{ data?: string; name?: string }> = ({ data, name }) => {
  if (!data) return null;
  const display = (name || 'Adjunto').length > 22 ? `${(name || 'Adjunto').slice(0, 22)}…` : name || 'Adjunto';
  return (
    <a
      href={data}
      download={name || 'documento'}
      className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#bfdd31] hover:underline font-mono"
    >
      <Paperclip className="w-3 h-3" />
      {display}
    </a>
  );
};

/* ==================== ACTIVOS ==================== */
export const ActivosView: React.FC<{
  items: ActivoItem[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onAutofill: () => void;
}> = ({ items, onAdd, onEdit, onDelete, onAutofill }) => {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        !q ||
        i.concepto.toLowerCase().includes(q) ||
        i.categoria.toLowerCase().includes(q) ||
        (i.metodoPago || '').toLowerCase().includes(q) ||
        i.estado.toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <div className="space-y-6">
      <ModuleToolbar
        addLabel="Registrar Activo"
        searchPlaceholder="Buscar concepto o categoría..."
        searchLabel="Buscar activos"
        query={query}
        onQueryChange={setQuery}
        onAdd={onAdd}
        onAutofill={onAutofill}
      />

      {filtered.length === 0 ? (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-10 text-center text-sm text-[#98aba2]">
          No hay ingresos registrados.
        </div>
      ) : (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0f1412]/70 text-[#98aba2] text-xs border-b border-[#2e453a]/50">
                  <th className="px-5 py-3.5 font-semibold">Concepto / Categoría</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Monto</th>
                  <th className="px-5 py-3.5 font-semibold">Fechas</th>
                  <th className="px-5 py-3.5 font-semibold">Estado</th>
                  <th className="px-5 py-3.5 font-semibold">Método</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Días</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2e453a]/30 text-sm">
                {filtered.map((item) => {
                  const elapsed = calculateDaysElapsed(item.fecha);
                  return (
                    <tr key={item.id} className="hover:bg-[#2e453a]/15 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-white">{item.concepto}</div>
                        <div className="text-xs text-[#98aba2]">{item.categoria}</div>
                        <AttachmentLink data={item.attachmentData} name={item.attachmentName} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums font-bold text-[#bfdd31]">
                        {formatCurrency(item.monto)}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono tabular-nums text-[#98aba2]">
                        <div>Gen: {item.fechaGeneracion || item.fecha}</div>
                        <div>Cobro: {item.fechaPagoRecibido || 'N/D'}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold ${
                            item.estado === 'Pagado' ? 'text-[#bfdd31]' : 'text-[#d9a324]'
                          }`}
                        >
                          {item.estado === 'Pagado' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5" />
                          )}
                          {item.estado}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-[#e3ece8]/80">{item.metodoPago || 'Efectivo'}</td>
                      <td className="px-5 py-3.5 text-right text-xs font-mono tabular-nums text-[#98aba2]">
                        {elapsed}d
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onEdit(item.id)}
                          aria-label={`Editar activo ${item.concepto}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Eliminar activo ${item.concepto}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-red-400/80 hover:text-red-400 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden divide-y divide-[#2e453a]/40">
            {filtered.map((item) => (
              <div key={item.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{item.concepto}</div>
                    <div className="text-xs text-[#98aba2]">
                      {item.categoria} · {item.metodoPago || 'Efectivo'}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-[#bfdd31] shrink-0">
                    {formatCurrency(item.monto)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#98aba2] font-mono tabular-nums">
                  <span>{item.fechaGeneracion || item.fecha}</span>
                  <span className={item.estado === 'Pagado' ? 'text-[#bfdd31]' : 'text-[#d9a324]'}>
                    {item.estado}
                  </span>
                </div>
                <div className="flex justify-end gap-1 pt-1">
                  <button
                    type="button"
                    onClick={() => onEdit(item.id)}
                    aria-label={`Editar activo ${item.concepto}`}
                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    aria-label={`Eliminar activo ${item.concepto}`}
                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-red-400 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== PASIVOS ==================== */
export const PasivosView: React.FC<{
  items: PasivoItem[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onAutofill: () => void;
  onTogglePaid: (id: string, checked: boolean) => void;
  onExportSingle: (item: PasivoItem) => void;
}> = ({ items, onAdd, onEdit, onDelete, onAutofill, onTogglePaid, onExportSingle }) => {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        !q ||
        i.acreedor.toLowerCase().includes(q) ||
        (i.notas || '').toLowerCase().includes(q) ||
        i.estado.toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <div className="space-y-6">
      <ModuleToolbar
        addLabel="Registrar Deuda"
        searchPlaceholder="Buscar acreedor..."
        searchLabel="Buscar pasivos"
        query={query}
        onQueryChange={setQuery}
        onAdd={onAdd}
        onAutofill={onAutofill}
      />

      {filtered.length === 0 ? (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-10 text-center text-sm text-[#98aba2]">
          No hay deudas registradas.
        </div>
      ) : (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0f1412]/70 text-[#98aba2] text-xs border-b border-[#2e453a]/50">
                  <th className="px-5 py-3.5 font-semibold">Acreedor</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Original</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Restante</th>
                  <th className="px-5 py-3.5 font-semibold">Interés</th>
                  <th className="px-5 py-3.5 font-semibold">Fechas</th>
                  <th className="px-5 py-3.5 font-semibold">Estado</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Plazo</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2e453a]/30 text-sm">
                {filtered.map((item) => {
                  const remains = calculateDaysRemaining(item.fechaLimite);
                  const interest = calculateAccruedInterest(
                    item.montoTotal,
                    item.tasaInteres,
                    item.fechaIngreso
                  );
                  const isPaid = item.estado === 'Pagado';

                  return (
                    <tr key={item.id} className="hover:bg-[#2e453a]/15 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-white">{item.acreedor}</div>
                        {item.notas && <div className="text-xs text-[#98aba2]">{item.notas}</div>}
                        <AttachmentLink data={item.attachmentData} name={item.attachmentName} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#98aba2]">
                        {formatCurrency(item.montoTotal)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums font-bold text-red-400">
                        {formatCurrency(item.montoRestante)}
                      </td>
                      <td className="px-5 py-3.5 font-mono tabular-nums">
                        <div className="text-xs text-[#d9a324] font-semibold">{item.tasaInteres}%</div>
                        <div className="text-[11px] text-[#98aba2]">
                          +{formatCurrency(interest)} acum.
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono tabular-nums text-[#98aba2]">
                        <div>In: {item.fechaIngreso}</div>
                        <div>Lim: {item.fechaLimite}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isPaid}
                            onChange={(e) => onTogglePaid(item.id, e.target.checked)}
                            aria-label={`Marcar ${item.acreedor} como pagado`}
                            className="w-4 h-4 accent-[#bfdd31] rounded cursor-pointer"
                          />
                          <span
                            className={`text-xs font-semibold ${
                              isPaid ? 'text-[#bfdd31]' : 'text-[#d9a324]'
                            }`}
                          >
                            {item.estado}
                          </span>
                        </label>
                        {item.fechaPagoReal && (
                          <div className="text-[11px] text-[#98aba2] font-mono">
                            Pagado: {item.fechaPagoReal}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right text-xs font-mono tabular-nums">
                        <span
                          className={
                            isPaid
                              ? 'text-[#98aba2]'
                              : remains < 0
                                ? 'text-red-400 font-bold'
                                : remains <= 7
                                  ? 'text-[#d9a324] font-semibold'
                                  : 'text-[#e3ece8]/75'
                          }
                        >
                          {isPaid
                            ? 'Liquidado'
                            : remains < 0
                              ? `Vencido (${Math.abs(remains)}d)`
                              : `${remains} días`}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onExportSingle(item)}
                          aria-label={`Exportar ${item.acreedor} a Excel`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#d9a324] hover:text-white rounded-lg"
                        >
                          <FileSpreadsheet className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(item.id)}
                          aria-label={`Editar deuda ${item.acreedor}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Eliminar deuda ${item.acreedor}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-red-400/80 hover:text-red-400 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[#2e453a]/40">
            {filtered.map((item) => {
              const isPaid = item.estado === 'Pagado';
              return (
                <div key={item.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-white">{item.acreedor}</div>
                      <div className="text-xs text-[#98aba2] font-mono">
                        Tasa {item.tasaInteres}% · Límite {item.fechaLimite}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-red-400">
                      {formatCurrency(item.montoRestante)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-[#e3ece8]">
                      <input
                        type="checkbox"
                        checked={isPaid}
                        onChange={(e) => onTogglePaid(item.id, e.target.checked)}
                        className="w-4 h-4 accent-[#bfdd31]"
                      />
                      {item.estado}
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onExportSingle(item)}
                        aria-label={`Exportar ${item.acreedor} a Excel`}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#d9a324]"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(item.id)}
                        aria-label={`Editar deuda ${item.acreedor}`}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#98aba2]"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label={`Eliminar deuda ${item.acreedor}`}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-red-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== PATRIMONIOS ==================== */
export const PatrimoniosView: React.FC<{
  items: PatrimonioItem[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onAutofill: () => void;
}> = ({ items, onAdd, onEdit, onDelete, onAutofill }) => {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) => !q || i.tipoBien.toLowerCase().includes(q) || (i.notas || '').toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <div className="space-y-6">
      <ModuleToolbar
        addLabel="Registrar Bien"
        searchPlaceholder="Buscar inmueble, vehículo..."
        searchLabel="Buscar patrimonios"
        query={query}
        onQueryChange={setQuery}
        onAdd={onAdd}
        onAutofill={onAutofill}
      />

      {filtered.length === 0 ? (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-10 text-center text-sm text-[#98aba2]">
          No hay bienes patrimoniales cargados.
        </div>
      ) : (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0f1412]/70 text-[#98aba2] text-xs border-b border-[#2e453a]/50">
                  <th className="px-5 py-3.5 font-semibold">Bien / Notas</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Valor Adquisición</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Valor Actual</th>
                  <th className="px-5 py-3.5 font-semibold">Adquisición</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Plusvalía / Depr.</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2e453a]/30 text-sm">
                {filtered.map((item) => {
                  const analysis = calculateAppreciationDepreciation(
                    item.valorAdquisicion,
                    item.valorActual
                  );
                  const positive = analysis.diff >= 0;
                  return (
                    <tr key={item.id} className="hover:bg-[#2e453a]/15 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-white">{item.tipoBien}</div>
                        <div className="text-xs text-[#98aba2]">{item.notas || 'Sin notas'}</div>
                        <AttachmentLink data={item.attachmentData} name={item.attachmentName} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#98aba2]">
                        {formatCurrency(item.valorAdquisicion)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums font-bold text-white">
                        {formatCurrency(item.valorActual)}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-mono tabular-nums text-[#98aba2]">
                        {item.fechaAdquisicion || item.fecha}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                        <div className={`text-xs font-bold ${positive ? 'text-[#bfdd31]' : 'text-red-400'}`}>
                          {positive ? '+' : ''}
                          {formatCurrency(analysis.diff)}
                        </div>
                        <div className="text-[11px] text-[#98aba2]">
                          ({positive ? '+' : ''}
                          {analysis.pct.toFixed(2)}%)
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onEdit(item.id)}
                          aria-label={`Editar patrimonio ${item.tipoBien}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Eliminar patrimonio ${item.tipoBien}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-red-400/80 hover:text-red-400 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[#2e453a]/40">
            {filtered.map((item) => {
              const analysis = calculateAppreciationDepreciation(
                item.valorAdquisicion,
                item.valorActual
              );
              const positive = analysis.diff >= 0;
              return (
                <div key={item.id} className="p-4 space-y-2">
                  <div className="flex justify-between gap-2">
                    <span className="font-bold text-white">{item.tipoBien}</span>
                    <span className="font-mono tabular-nums font-bold text-white">
                      {formatCurrency(item.valorActual)}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs font-mono tabular-nums">
                    <span className="text-[#98aba2]">Adq: {formatCurrency(item.valorAdquisicion)}</span>
                    <span className={positive ? 'text-[#bfdd31]' : 'text-red-400'}>
                      {positive ? '+' : ''}
                      {analysis.pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(item.id)}
                      aria-label={`Editar patrimonio ${item.tipoBien}`}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#98aba2]"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Eliminar patrimonio ${item.tipoBien}`}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-red-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== TRADING ==================== */
export const TradingView: React.FC<{
  items: TradingItem[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onAutofill: () => void;
}> = ({ items, onAdd, onEdit, onDelete, onAutofill }) => {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        !q ||
        i.activo.toLowerCase().includes(q) ||
        i.nivelRiesgo.toLowerCase().includes(q) ||
        (i.proximoMovimientoPlanificado || '').toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <div className="space-y-6">
      <ModuleToolbar
        addLabel="Registrar Inversión"
        searchPlaceholder="Buscar ticker o activo..."
        searchLabel="Buscar inversiones"
        query={query}
        onQueryChange={setQuery}
        onAdd={onAdd}
        onAutofill={onAutofill}
      />

      {filtered.length === 0 ? (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-10 text-center text-sm text-[#98aba2]">
          No hay inversiones activas.
        </div>
      ) : (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0f1412]/70 text-[#98aba2] text-xs border-b border-[#2e453a]/50">
                  <th className="px-5 py-3.5 font-semibold">Activo</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Inversión</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Saldo Actual</th>
                  <th className="px-5 py-3.5 font-semibold text-right">ROI</th>
                  <th className="px-5 py-3.5 font-semibold">Planificación</th>
                  <th className="px-5 py-3.5 font-semibold">Riesgo</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2e453a]/30 text-sm">
                {filtered.map((item) => {
                  const roi = calculateROI(item.montoInvertido, item.saldoActual);
                  const riskColor =
                    item.nivelRiesgo === 'Alto'
                      ? 'text-red-400'
                      : item.nivelRiesgo === 'Medio'
                        ? 'text-[#d9a324]'
                        : 'text-[#bfdd31]';
                  return (
                    <tr key={item.id} className="hover:bg-[#2e453a]/15 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-white">{item.activo}</div>
                        <div className="text-xs font-mono text-[#98aba2]">Inicio: {item.fecha}</div>
                        <AttachmentLink data={item.attachmentData} name={item.attachmentName} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#98aba2]">
                        {formatCurrency(item.montoInvertido)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums font-bold text-white">
                        {formatCurrency(item.saldoActual)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums font-bold">
                        <span
                          className={
                            roi === null
                              ? 'text-[#98aba2]'
                              : roi >= 0
                                ? 'text-[#bfdd31]'
                                : 'text-red-400'
                          }
                        >
                          {roi === null ? '—' : `${roi >= 0 ? '+' : ''}${roi.toFixed(2)}%`}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <div className="font-semibold text-[#e3ece8]">
                          {item.proximoMovimientoPlanificado || 'Hold'}
                        </div>
                        <div className="text-[#98aba2] font-mono">
                          {item.fechaMovimiento || 'Sin fecha'}
                        </div>
                      </td>
                      <td className={`px-5 py-3.5 text-xs font-semibold ${riskColor}`}>
                        <span className="inline-flex items-center gap-1">
                          {item.nivelRiesgo === 'Alto' && <AlertTriangle className="w-3.5 h-3.5" />}
                          {item.nivelRiesgo}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onEdit(item.id)}
                          aria-label={`Editar inversión ${item.activo}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Eliminar inversión ${item.activo}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-red-400/80 hover:text-red-400 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-[#2e453a]/40">
            {filtered.map((item) => {
              const roi = calculateROI(item.montoInvertido, item.saldoActual);
              return (
                <div key={item.id} className="p-4 space-y-2">
                  <div className="flex justify-between gap-2">
                    <div>
                      <div className="font-bold text-white">{item.activo}</div>
                      <div className="text-xs text-[#98aba2]">
                        {item.proximoMovimientoPlanificado} · Riesgo {item.nivelRiesgo}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-white">{formatCurrency(item.saldoActual)}</div>
                      <div
                        className={`text-xs ${roi !== null && roi >= 0 ? 'text-[#bfdd31]' : 'text-red-400'}`}
                      >
                        {roi === null ? '—' : `${roi >= 0 ? '+' : ''}${roi.toFixed(1)}%`}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(item.id)}
                      aria-label={`Editar inversión ${item.activo}`}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[#98aba2]"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label={`Eliminar inversión ${item.activo}`}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-red-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== OBJETIVOS ==================== */
export const ObjetivosView: React.FC<{
  items: ObjetivoItem[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onAutofill: () => void;
}> = ({ items, onAdd, onEdit, onDelete, onAutofill }) => {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        !q ||
        i.nombreObjetivo.toLowerCase().includes(q) ||
        i.prioridad.toLowerCase().includes(q) ||
        i.estado.toLowerCase().includes(q)
    );
  }, [items, query]);

  return (
    <div className="space-y-6">
      <ModuleToolbar
        addLabel="Crear Objetivo"
        searchPlaceholder="Buscar objetivo..."
        searchLabel="Buscar objetivos"
        query={query}
        onQueryChange={setQuery}
        onAdd={onAdd}
        onAutofill={onAutofill}
      />

      {filtered.length === 0 ? (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-10 text-center text-sm text-[#98aba2]">
          No hay objetivos configurados.
        </div>
      ) : (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl divide-y divide-[#2e453a]/40">
          {filtered.map((item) => {
            const pct =
              item.montoMeta > 0 ? Math.min((item.montoActual / item.montoMeta) * 100, 100) : 0;
            const remaining = Math.max(0, item.montoMeta - item.montoActual);
            const monthsLeft =
              item.aportacionMensualPlanificada > 0
                ? `${(remaining / item.aportacionMensualPlanificada).toFixed(1)} meses rest.`
                : 'Sin aporte mensual';

            return (
              <div key={item.id} className="p-4 md:p-5 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="text-sm font-bold text-white">{item.nombreObjetivo}</h3>
                      <span className="text-xs text-[#98aba2]">·</span>
                      <span
                        className={`text-xs font-semibold ${
                          item.prioridad === 'Alta'
                            ? 'text-red-400'
                            : item.prioridad === 'Media'
                              ? 'text-[#d9a324]'
                              : 'text-[#bfdd31]'
                        }`}
                      >
                        Prioridad {item.prioridad}
                      </span>
                      <span className="text-xs text-[#98aba2]">·</span>
                      <span className="text-xs text-[#e3ece8]/80">{item.estado}</span>
                    </div>
                    <p className="text-xs font-mono tabular-nums text-[#98aba2] mt-1">
                      Límite: {item.fechaLimite} · Aporte:{' '}
                      {formatCurrency(item.aportacionMensualPlanificada)}/mes ({monthsLeft})
                    </p>
                    <AttachmentLink data={item.attachmentData} name={item.attachmentName} />
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-left md:text-right font-mono tabular-nums">
                      <div className="text-sm font-bold text-white">
                        {formatCurrency(item.montoActual)}{' '}
                        <span className="text-[#98aba2] font-normal">
                          / {formatCurrency(item.montoMeta)}
                        </span>
                      </div>
                      <div className="text-xs text-[#bfdd31] font-semibold">
                        {pct.toFixed(1)}% completado
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(item.id)}
                        aria-label={`Editar objetivo ${item.nombreObjetivo}`}
                        className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label={`Eliminar objetivo ${item.nombreObjetivo}`}
                        className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-red-400/80 hover:text-red-400 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="w-full h-2 bg-[#0f1412] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#d9a324] to-[#bfdd31]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
