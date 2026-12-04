import React, { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ArrowRight,
  PieChart,
  Target,
} from 'lucide-react';
import type { AppData, TabId } from '../types/finance';
import {
  calculateDashboardSummary,
  calculateDaysRemaining,
  evaluateBudgetStatus,
  formatCurrency,
} from '../utils/calculations';

interface DashboardViewProps {
  data: AppData;
  onNavigate: (tab: TabId) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ data, onNavigate }) => {
  const balanceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const distributionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const balanceChartRef = useRef<Chart | null>(null);
  const distributionChartRef = useRef<Chart | null>(null);

  const summary = calculateDashboardSummary(data);

  useEffect(() => {
    if (balanceCanvasRef.current) {
      balanceChartRef.current?.destroy();
      balanceChartRef.current = new Chart(balanceCanvasRef.current, {
        type: 'bar',
        data: {
          labels: ['Ingresos', 'Presup. Gastado', 'Deudas', 'Trading', 'Patrimonio'],
          datasets: [
            {
              label: 'Balance ($)',
              data: [
                summary.totalActivos,
                summary.totalPresupuestoGastado,
                summary.totalDeudas,
                summary.totalTradingSaldo,
                summary.totalPatrimonios,
              ],
              backgroundColor: [
                'rgba(191, 221, 49, 0.8)',
                'rgba(152, 171, 162, 0.7)',
                'rgba(239, 68, 68, 0.72)',
                'rgba(217, 163, 36, 0.82)',
                'rgba(46, 69, 58, 0.95)',
              ],
              borderColor: ['#bfdd31', '#98aba2', '#ef4444', '#d9a324', '#4b6e5d'],
              borderWidth: 1.5,
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          layout: {
            padding: { left: 6, right: 6, top: 4, bottom: 0 },
          },
          plugins: {
            legend: { display: false },
          },
          scales: {
            y: {
              grid: { color: 'rgba(46, 69, 58, 0.28)' },
              ticks: {
                color: '#98aba2',
                font: { size: 11, family: 'JetBrains Mono' },
                callback: (val) => {
                  const n = Number(val);
                  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
                  if (Math.abs(n) >= 1_000) return `$${Math.round(n / 1_000)}k`;
                  return `$${n}`;
                },
              },
            },
            x: {
              grid: { display: false },
              ticks: { color: '#e3ece8', font: { size: 11, family: 'Plus Jakarta Sans' } },
            },
          },
        },
      });
    }

    if (distributionCanvasRef.current) {
      distributionChartRef.current?.destroy();
      distributionChartRef.current = new Chart(distributionCanvasRef.current, {
        type: 'doughnut',
        data: {
          labels: ['Activos líquidos', 'Trading', 'Patrimonios'],
          datasets: [
            {
              data: [
                Math.max(0, summary.totalActivos),
                Math.max(0, summary.totalTradingSaldo),
                Math.max(0, summary.totalPatrimonios),
              ],
              backgroundColor: ['#bfdd31', '#d9a324', '#3d5a45'],
              borderColor: '#17201c',
              borderWidth: 3,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          cutout: '68%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                color: '#e3ece8',
                font: { size: 11, family: 'Plus Jakarta Sans' },
                boxWidth: 12,
                padding: 16,
              },
            },
          },
        },
      });
    }

    return () => {
      balanceChartRef.current?.destroy();
      distributionChartRef.current?.destroy();
    };
  }, [
    summary.totalActivos,
    summary.totalPresupuestoGastado,
    summary.totalDeudas,
    summary.totalTradingSaldo,
    summary.totalPatrimonios,
  ]);

  const urgentDebts = data.pasivos
    .filter((p) => p.estado !== 'Pagado')
    .map((p) => ({ item: p, remains: calculateDaysRemaining(p.fechaLimite) }))
    .filter((x) => x.remains <= 15)
    .sort((a, b) => a.remains - b.remains);

  const priorityGoals = data.objetivos
    .filter((g) => g.prioridad === 'Alta' || g.estado === 'En Progreso')
    .slice(0, 3);

  const budgetAlerts = data.presupuestos
    .map((b) => ({ item: b, status: evaluateBudgetStatus(b.montoAsignado, b.montoGastado) }))
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-3.5 md:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] md:text-xs text-[#98aba2] mb-1.5 md:mb-2">
            <span className="truncate">Patrimonio Neto</span>
            <span className="font-mono text-[#bfdd31] hidden sm:inline">Consolidado</span>
          </div>
          <p
            className="text-lg sm:text-2xl xl:text-3xl font-bold text-white font-mono tabular-nums tracking-tight truncate"
            data-testid="kpi-net-worth"
          >
            {formatCurrency(summary.netWorth)}
          </p>
          <p className="text-[11px] md:text-xs text-[#98aba2] mt-1 md:mt-1.5 truncate">
            Activos + Bienes + Trading - Deudas
          </p>
        </div>

        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-3.5 md:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] md:text-xs text-[#98aba2] mb-1.5 md:mb-2">
            <span className="truncate">Ingresos / Activos</span>
            <TrendingUp className="w-4 h-4 text-[#bfdd31] shrink-0" />
          </div>
          <p
            className="text-lg sm:text-2xl xl:text-3xl font-bold text-[#bfdd31] font-mono tabular-nums tracking-tight truncate"
            data-testid="kpi-assets"
          >
            {formatCurrency(summary.totalActivos)}
          </p>
          <p className="text-[11px] md:text-xs text-[#98aba2] mt-1 md:mt-1.5 truncate">
            Ahorro est.: <span className="font-mono tabular-nums text-[#e3ece8]">{summary.tasaAhorroPct.toFixed(1)}%</span>
          </p>
        </div>

        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-3.5 md:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] md:text-xs text-[#98aba2] mb-1.5 md:mb-2">
            <span className="truncate">Deudas Activas</span>
            <TrendingDown className="w-4 h-4 text-red-400 shrink-0" />
          </div>
          <p
            className="text-lg sm:text-2xl xl:text-3xl font-bold text-red-400 font-mono tabular-nums tracking-tight truncate"
            data-testid="kpi-liabilities"
          >
            {formatCurrency(summary.totalDeudas)}
          </p>
          <p className="text-[11px] md:text-xs text-[#98aba2] mt-1 md:mt-1.5 truncate">
            Saldo pendiente por liquidar
          </p>
        </div>

        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-3.5 md:p-5">
          <div className="flex items-center justify-between gap-1 text-[11px] md:text-xs text-[#98aba2] mb-1.5 md:mb-2">
            <span className="truncate">Portafolio Trading</span>
            <span className="font-mono tabular-nums text-[#d9a324] shrink-0">
              {summary.tradingRoi === null ? '—' : `${summary.tradingRoi >= 0 ? '+' : ''}${summary.tradingRoi.toFixed(1)}%`}
            </span>
          </div>
          <p
            className="text-lg sm:text-2xl xl:text-3xl font-bold text-[#d9a324] font-mono tabular-nums tracking-tight truncate"
            data-testid="kpi-trading"
          >
            {formatCurrency(summary.totalTradingSaldo)}
          </p>
          <p className="text-[11px] md:text-xs text-[#98aba2] mt-1 md:mt-1.5 truncate">
            Inv.: <span className="font-mono tabular-nums text-[#e3ece8]">{formatCurrency(summary.totalTradingInvertido)}</span>
          </p>
        </div>
      </div>

      {/* Budget Execution Strip */}
      <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-4 md:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 mb-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#bfdd31] shrink-0" />
              <h2 className="text-sm font-bold text-white">Ejecución del Presupuesto Mensual</h2>
            </div>
            <span className="hidden sm:inline text-xs text-[#98aba2]">·</span>
            <span className="text-xs font-mono tabular-nums text-[#e3ece8]">
              {formatCurrency(summary.totalPresupuestoGastado)} de {formatCurrency(summary.totalPresupuestoAsignado)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('presupuestos')}
            className="text-xs font-semibold text-[#bfdd31] hover:underline inline-flex items-center gap-1 self-start sm:self-auto whitespace-nowrap"
          >
            Gestionar presupuestos
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="w-full h-2.5 bg-[#0f1412] rounded-full overflow-hidden border border-[#2e453a]/50 mb-4">
          <div
            className={`h-full transition-all duration-300 ${
              summary.presupuestoUsoPct > 100
                ? 'bg-red-500'
                : summary.presupuestoUsoPct >= 80
                  ? 'bg-[#d9a324]'
                  : 'bg-[#bfdd31]'
            }`}
            style={{ width: `${Math.min(summary.presupuestoUsoPct, 100)}%` }}
          />
        </div>

        {budgetAlerts.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-[#2e453a]/40">
            {budgetAlerts.map(({ item, status }) => (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#e3ece8] truncate pr-2">{item.categoria}</span>
                  <span
                    className={`font-mono tabular-nums shrink-0 ${
                      status.estado === 'Excedido'
                        ? 'text-red-400'
                        : status.estado === 'Alerta'
                          ? 'text-[#d9a324]'
                          : 'text-[#bfdd31]'
                    }`}
                  >
                    {status.usagePct.toFixed(0)}%
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#0f1412] rounded-full overflow-hidden">
                  <div
                    className={`h-full ${
                      status.estado === 'Excedido'
                        ? 'bg-red-500'
                        : status.estado === 'Alerta'
                          ? 'bg-[#d9a324]'
                          : 'bg-[#bfdd31]'
                    }`}
                    style={{ width: `${Math.min(status.usagePct, 100)}%` }}
                  />
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#98aba2]">
                  {formatCurrency(item.montoGastado)} / {formatCurrency(item.montoAsignado)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#98aba2]">
            Aún no hay partidas de presupuesto configuradas. Crea tu primer presupuesto mensual.
          </p>
        )}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-white">Balance Financiero General</h2>
            <span className="text-xs text-[#98aba2]">Comparativa consolidada</span>
          </div>
          <div className="h-64 relative">
            <canvas ref={balanceCanvasRef} data-testid="balance-chart" />
          </div>
        </div>

        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-white">Distribución de Capital</h2>
            <span className="text-xs text-[#98aba2]">Activos brutos</span>
          </div>
          <div className="h-64 relative">
            <canvas ref={distributionCanvasRef} data-testid="distribution-chart" />
          </div>
        </div>
      </div>

      {/* Alerts & Goals */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#d9a324]" />
              Alertas de Vencimiento
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#98aba2]">
              {urgentDebts.length} {urgentDebts.length === 1 ? 'alerta' : 'alertas'}
            </span>
          </div>

          {urgentDebts.length === 0 ? (
            <p className="text-xs text-[#98aba2] py-6 text-center">
              Sin pasivos con vencimiento en los próximos 15 días.
            </p>
          ) : (
            <div className="divide-y divide-[#2e453a]/40">
              {urgentDebts.map(({ item, remains }) => (
                <div
                  key={item.id}
                  className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{item.acreedor}</p>
                    <p className="text-xs text-[#98aba2] font-mono tabular-nums">
                      Pendiente: {formatCurrency(item.montoRestante)} · Límite: {item.fechaLimite}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-mono tabular-nums font-bold shrink-0 ${
                      remains < 0 ? 'text-red-400' : 'text-[#d9a324]'
                    }`}
                  >
                    {remains < 0 ? `Vencido (${Math.abs(remains)}d)` : `En ${remains}d`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-[#bfdd31]" />
              Metas Prioritarias
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('objetivos')}
              className="text-xs font-semibold text-[#bfdd31] hover:underline inline-flex items-center gap-1"
            >
              Ver todas
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {priorityGoals.length === 0 ? (
            <p className="text-xs text-[#98aba2] py-6 text-center">
              Agrega objetivos financieros para monitorear tu progreso.
            </p>
          ) : (
            <div className="space-y-4">
              {priorityGoals.map((g) => {
                const pct = g.montoMeta > 0 ? Math.min((g.montoActual / g.montoMeta) * 100, 100) : 0;
                return (
                  <div key={g.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">{g.nombreObjetivo}</span>
                      <span className="font-mono tabular-nums text-[#bfdd31] font-semibold">
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#0f1412] rounded-full overflow-hidden">
                      <div className="h-full bg-[#bfdd31]" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#98aba2] font-mono tabular-nums">
                      <span>
                        {formatCurrency(g.montoActual)} de {formatCurrency(g.montoMeta)}
                      </span>
                      <span>Meta: {g.fechaLimite}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
