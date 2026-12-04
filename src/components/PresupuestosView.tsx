import React, { useMemo, useState } from 'react';
import {
  Plus,
  Wand2,
  Pencil,
  Trash2,
  Search,
  PlusCircle,
  AlertTriangle,
  CheckCircle2,
  Paperclip,
} from 'lucide-react';
import type { BudgetGroup, PresupuestoItem } from '../types/finance';
import {
  evaluateBudgetStatus,
  formatCurrency,
  summarizeBudgetsByGroup,
} from '../utils/calculations';

interface PresupuestosViewProps {
  items: PresupuestoItem[];
  onAdd: () => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onAutofill: () => void;
  onLogExpense: (id: string, amount: number) => void;
}

export const PresupuestosView: React.FC<PresupuestosViewProps> = ({
  items,
  onAdd,
  onEdit,
  onDelete,
  onAutofill,
  onLogExpense,
}) => {
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'Todos' | BudgetGroup>('Todos');
  const [expenseTargetId, setExpenseTargetId] = useState<string | null>(null);
  const [expenseAmount, setExpenseAmount] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesGroup = groupFilter === 'Todos' || item.grupo === groupFilter;
      const matchesText =
        !q ||
        item.categoria.toLowerCase().includes(q) ||
        item.grupo.toLowerCase().includes(q) ||
        (item.notas || '').toLowerCase().includes(q) ||
        item.mes.includes(q);
      return matchesGroup && matchesText;
    });
  }, [items, query, groupFilter]);

  const totalAssigned = items.reduce((acc, i) => acc + (Number(i.montoAsignado) || 0), 0);
  const totalSpent = items.reduce((acc, i) => acc + (Number(i.montoGastado) || 0), 0);
  const totalRemaining = totalAssigned - totalSpent;
  const groupSummary = useMemo(() => summarizeBudgetsByGroup(items), [items]);

  const handleQuickExpenseSubmit = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const val = parseFloat(expenseAmount);
    if (!Number.isFinite(val) || val <= 0) return;
    onLogExpense(id, val);
    setExpenseTargetId(null);
    setExpenseAmount('');
  };

  return (
    <div className="space-y-6">
      {/* Budget Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5">
          <span className="text-xs text-[#98aba2]">Total Presupuestado</span>
          <p className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
            {formatCurrency(totalAssigned)}
          </p>
          <p className="text-xs text-[#98aba2] mt-1">
            {items.length} {items.length === 1 ? 'partida activa' : 'partidas activas'}
          </p>
        </div>

        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5">
          <span className="text-xs text-[#98aba2]">Ejecutado / Gastado</span>
          <p className="text-2xl font-bold text-[#d9a324] font-mono tabular-nums mt-1">
            {formatCurrency(totalSpent)}
          </p>
          <p className="text-xs text-[#98aba2] mt-1">
            {totalAssigned > 0 ? ((totalSpent / totalAssigned) * 100).toFixed(1) : '0.0'}% del límite
          </p>
        </div>

        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5">
          <span className="text-xs text-[#98aba2]">Disponible Restante</span>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              totalRemaining < 0 ? 'text-red-400' : 'text-[#bfdd31]'
            }`}
          >
            {formatCurrency(totalRemaining)}
          </p>
          <p className="text-xs text-[#98aba2] mt-1">
            {totalRemaining < 0 ? 'Presupuesto excedido' : 'Margen disponible'}
          </p>
        </div>
      </div>

      {/* 50 / 30 / 20 Distribution Overview */}
      <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-white">Distribución por Bloque (Regla 50 / 30 / 20)</h2>
          <span className="text-xs text-[#98aba2]">Asignado vs. ejecutado</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {(['Necesidades', 'Deseos', 'Ahorro e Inversión'] as BudgetGroup[]).map((grp) => {
            const g = groupSummary[grp];
            const share = totalAssigned > 0 ? (g.assigned / totalAssigned) * 100 : 0;
            const spentPct = g.assigned > 0 ? Math.min((g.spent / g.assigned) * 100, 100) : 0;
            return (
              <div key={grp} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#e3ece8]">{grp}</span>
                  <span className="font-mono tabular-nums text-[#98aba2]">
                    {share.toFixed(0)}% del total
                  </span>
                </div>
                <div className="w-full h-2 bg-[#0f1412] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#bfdd31]"
                    style={{ width: `${spentPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#98aba2]">
                  <span>Gastado: {formatCurrency(g.spent)}</span>
                  <span>Límite: {formatCurrency(g.assigned)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAdd}
            className="px-4 py-2 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] font-bold rounded-lg text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nuevo Presupuesto
          </button>
          <button
            type="button"
            onClick={onAutofill}
            className="px-3.5 py-2 bg-[#2e453a]/60 border border-[#2e453a] hover:border-[#bfdd31]/50 text-[#e3ece8] font-medium rounded-lg text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Wand2 className="w-4 h-4 text-[#bfdd31]" />
            Auto-Cargar
          </button>

          <div
            role="group"
            aria-label="Filtrar por bloque"
            className="flex items-center gap-1 p-1 bg-[#0f1412] rounded-lg border border-[#2e453a]/50"
          >
            {(['Todos', 'Necesidades', 'Deseos', 'Ahorro e Inversión'] as const).map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setGroupFilter(grp)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  groupFilter === grp
                    ? 'bg-[#2e453a] text-[#bfdd31]'
                    : 'text-[#98aba2] hover:text-white'
                }`}
              >
                {grp === 'Ahorro e Inversión' ? 'Ahorro' : grp}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-[#98aba2] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Buscar presupuestos"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar partida..."
            className="w-full bg-[#0f1412] border border-[#2e453a]/60 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-[#98aba2]/60 focus:outline-none focus:border-[#bfdd31]"
          />
        </div>
      </div>

      {/* Budget List */}
      {filtered.length === 0 ? (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-[#98aba2]">No hay partidas de presupuesto que coincidan.</p>
          <button
            type="button"
            onClick={onAdd}
            className="px-4 py-2 bg-[#bfdd31] text-[#0f1412] font-bold rounded-lg text-sm"
          >
            Crear primera partida
          </button>
        </div>
      ) : (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl overflow-hidden">
          <div className="divide-y divide-[#2e453a]/40">
            {filtered.map((item) => {
              const status = evaluateBudgetStatus(item.montoAsignado, item.montoGastado);
              const isLogging = expenseTargetId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-4 md:p-5 hover:bg-[#2e453a]/10 transition-colors space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 className="text-sm font-bold text-white">{item.categoria}</h3>
                        <span className="text-xs text-[#98aba2]">·</span>
                        <span className="text-xs text-[#98aba2]">{item.grupo}</span>
                        <span className="text-xs text-[#98aba2]">·</span>
                        <span className="text-xs font-mono tabular-nums text-[#98aba2]">
                          {item.mes} ({item.frecuencia})
                        </span>
                      </div>
                      {item.notas && (
                        <p className="text-xs text-[#98aba2] mt-1">{item.notas}</p>
                      )}
                      {item.attachmentData && (
                        <a
                          href={item.attachmentData}
                          download={item.attachmentName || 'adjunto'}
                          className="mt-1.5 inline-flex items-center gap-1 text-xs text-[#bfdd31] hover:underline font-mono"
                        >
                          <Paperclip className="w-3 h-3" />
                          {item.attachmentName || 'Documento adjunto'}
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 md:gap-5">
                      <div className="text-left md:text-right">
                        <p className="text-xs text-[#98aba2]">Ejecutado / Límite</p>
                        <p className="text-sm font-mono tabular-nums font-bold text-white">
                          {formatCurrency(item.montoGastado)}{' '}
                          <span className="text-[#98aba2] font-normal">
                            / {formatCurrency(item.montoAsignado)}
                          </span>
                        </p>
                      </div>

                      <div className="text-left md:text-right min-w-[92px]">
                        <p className="text-xs text-[#98aba2]">Estado</p>
                        <p
                          className={`text-xs font-semibold inline-flex items-center gap-1 ${
                            status.estado === 'Excedido'
                              ? 'text-red-400'
                              : status.estado === 'Alerta'
                                ? 'text-[#d9a324]'
                                : 'text-[#bfdd31]'
                          }`}
                        >
                          {status.estado === 'En Control' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          )}
                          {status.estado} ({status.usagePct.toFixed(0)}%)
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setExpenseTargetId(isLogging ? null : item.id);
                            setExpenseAmount('');
                          }}
                          className="px-3 py-2 min-h-[40px] bg-[#2e453a]/60 hover:bg-[#2e453a] text-[#bfdd31] rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                          aria-label={`Registrar gasto en ${item.categoria}`}
                        >
                          <PlusCircle className="w-3.5 h-3.5" />
                          + Gasto
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(item.id)}
                          aria-label={`Editar presupuesto ${item.categoria}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          aria-label={`Eliminar presupuesto ${item.categoria}`}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-red-400/80 hover:text-red-400 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-2 bg-[#0f1412] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        status.estado === 'Excedido'
                          ? 'bg-red-500'
                          : status.estado === 'Alerta'
                            ? 'bg-[#d9a324]'
                            : 'bg-[#bfdd31]'
                      }`}
                      style={{ width: `${Math.min(status.usagePct, 100)}%` }}
                    />
                  </div>

                  {/* Quick inline expense logger */}
                  {isLogging && (
                    <form
                      onSubmit={(e) => handleQuickExpenseSubmit(e, item.id)}
                      className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#2e453a]/40"
                    >
                      <label htmlFor={`expense-${item.id}`} className="text-xs text-[#98aba2]">
                        Sumar gasto ($):
                      </label>
                      <input
                        id={`expense-${item.id}`}
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        autoFocus
                        value={expenseAmount}
                        onChange={(e) => setExpenseAmount(e.target.value)}
                        placeholder="Ej. 45.00"
                        className="w-36 bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-1.5 text-sm font-mono tabular-nums text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 bg-[#bfdd31] text-[#0f1412] font-bold text-xs rounded-lg"
                      >
                        Aplicar gasto
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpenseTargetId(null)}
                        className="px-3 py-1.5 text-xs text-[#98aba2] hover:text-white"
                      >
                        Cancelar
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
