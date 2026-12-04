import React, { useMemo, useState } from 'react';
import { Calculator, Percent, Landmark, PieChart, ArrowUpRight } from 'lucide-react';
import {
  calculateCompoundInterest,
  calculateInflationImpact,
  calculateLoanAmortization,
  calculateRule503020,
  formatCurrency,
} from '../utils/calculations';

interface EconomiaViewProps {
  onApplyRule503020ToBudgets: (monthlyIncome: number) => void;
}

type ToolTab = 'compuesto' | 'prestamo' | 'inflacion' | 'regla503020';

export const EconomiaView: React.FC<EconomiaViewProps> = ({ onApplyRule503020ToBudgets }) => {
  const [tool, setTool] = useState<ToolTab>('compuesto');

  // Compound interest state
  const [compInitial, setCompInitial] = useState(5000);
  const [compMonthly, setCompMonthly] = useState(350);
  const [compRate, setCompRate] = useState(8.5);
  const [compYears, setCompYears] = useState(15);

  // Loan amortization state
  const [loanAmount, setLoanAmount] = useState(25000);
  const [loanRate, setLoanRate] = useState(9.5);
  const [loanMonths, setLoanMonths] = useState(48);

  // Inflation state
  const [infAmount, setInfAmount] = useState(10000);
  const [infRate, setInfRate] = useState(4.5);
  const [infYears, setInfYears] = useState(10);

  // 50/30/20 state
  const [monthlyIncome, setMonthlyIncome] = useState(3500);

  const compound = useMemo(
    () => calculateCompoundInterest(compInitial, compMonthly, compRate, compYears),
    [compInitial, compMonthly, compRate, compYears]
  );

  const loan = useMemo(
    () => calculateLoanAmortization(loanAmount, loanRate, loanMonths),
    [loanAmount, loanRate, loanMonths]
  );

  const inflation = useMemo(
    () => calculateInflationImpact(infAmount, infRate, infYears),
    [infAmount, infRate, infYears]
  );

  const split = useMemo(() => calculateRule503020(monthlyIncome), [monthlyIncome]);

  const inputClass =
    'w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Tool Switcher */}
      <div
        role="tablist"
        aria-label="Simuladores económicos"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2 bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-2"
      >
        {[
          { id: 'compuesto' as ToolTab, label: 'Interés Compuesto', icon: Calculator },
          { id: 'prestamo' as ToolTab, label: 'Amortización Crédito', icon: Landmark },
          { id: 'inflacion' as ToolTab, label: 'Impacto Inflación', icon: Percent },
          { id: 'regla503020' as ToolTab, label: 'Regla 50 / 30 / 20', icon: PieChart },
        ].map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTool(item.id)}
              className={`px-3 py-2.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#2e453a] text-[#bfdd31]'
                  : 'text-[#98aba2] hover:text-white hover:bg-[#0f1412]/50'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Compound Interest */}
      {tool === 'compuesto' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-white">Proyección de Interés Compuesto</h2>
            <p className="text-xs text-[#98aba2]">
              Simula el crecimiento de tu capital con aportaciones periódicas y capitalización mensual.
            </p>
            <div className="space-y-3">
              <div>
                <label htmlFor="comp-initial" className="block text-xs text-[#98aba2] mb-1">
                  Capital Inicial ($)
                </label>
                <input
                  id="comp-initial"
                  type="number"
                  min={0}
                  step={100}
                  value={compInitial}
                  onChange={(e) => setCompInitial(parseFloat(e.target.value) || 0)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="comp-monthly" className="block text-xs text-[#98aba2] mb-1">
                  Aporte Mensual ($)
                </label>
                <input
                  id="comp-monthly"
                  type="number"
                  min={0}
                  step={50}
                  value={compMonthly}
                  onChange={(e) => setCompMonthly(parseFloat(e.target.value) || 0)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="comp-rate" className="block text-xs text-[#98aba2] mb-1">
                    Rendimiento Anual (%)
                  </label>
                  <input
                    id="comp-rate"
                    type="number"
                    min={0}
                    max={60}
                    step={0.5}
                    value={compRate}
                    onChange={(e) => setCompRate(parseFloat(e.target.value) || 0)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="comp-years" className="block text-xs text-[#98aba2] mb-1">
                    Horizonte (Años)
                  </label>
                  <input
                    id="comp-years"
                    type="number"
                    min={1}
                    max={50}
                    value={compYears}
                    onChange={(e) => setCompYears(parseInt(e.target.value, 10) || 1)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-[#0f1412] rounded-xl border border-[#2e453a]/50">
                <span className="text-xs text-[#98aba2]">Valor Futuro</span>
                <p
                  className="text-xl font-bold font-mono tabular-nums text-[#bfdd31] mt-1"
                  data-testid="compound-final"
                >
                  {formatCurrency(compound.finalBalance)}
                </p>
              </div>
              <div className="p-4 bg-[#0f1412] rounded-xl border border-[#2e453a]/50">
                <span className="text-xs text-[#98aba2]">Total Aportado</span>
                <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                  {formatCurrency(compound.totalContributed)}
                </p>
              </div>
              <div className="p-4 bg-[#0f1412] rounded-xl border border-[#2e453a]/50">
                <span className="text-xs text-[#98aba2]">Intereses Generados</span>
                <p className="text-xl font-bold font-mono tabular-nums text-[#d9a324] mt-1">
                  {formatCurrency(compound.totalInterest)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto max-h-72 overflow-y-auto border border-[#2e453a]/40 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#0f1412] text-[#98aba2]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Año</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Aportado</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Interés Acum.</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Saldo Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2e453a]/30 font-mono tabular-nums">
                  {compound.yearlySnapshots.map((row) => (
                    <tr key={row.year} className="hover:bg-[#2e453a]/15">
                      <td className="px-4 py-2 text-[#e3ece8]">Año {row.year}</td>
                      <td className="px-4 py-2 text-right text-[#98aba2]">
                        {formatCurrency(row.contributed)}
                      </td>
                      <td className="px-4 py-2 text-right text-[#d9a324]">
                        {formatCurrency(row.interest)}
                      </td>
                      <td className="px-4 py-2 text-right font-bold text-[#bfdd31]">
                        {formatCurrency(row.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. Loan Amortization */}
      {tool === 'prestamo' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-white">Simulador de Crédito y Amortización</h2>
            <p className="text-xs text-[#98aba2]">
              Calcula tu cuota fija mensual (sistema francés) y el costo real en intereses.
            </p>
            <div className="space-y-3">
              <div>
                <label htmlFor="loan-amount" className="block text-xs text-[#98aba2] mb-1">
                  Monto del Préstamo ($)
                </label>
                <input
                  id="loan-amount"
                  type="number"
                  min={100}
                  step={500}
                  value={loanAmount}
                  onChange={(e) => setLoanAmount(parseFloat(e.target.value) || 0)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="loan-rate" className="block text-xs text-[#98aba2] mb-1">
                    Tasa Anual (%)
                  </label>
                  <input
                    id="loan-rate"
                    type="number"
                    min={0}
                    max={80}
                    step={0.25}
                    value={loanRate}
                    onChange={(e) => setLoanRate(parseFloat(e.target.value) || 0)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="loan-months" className="block text-xs text-[#98aba2] mb-1">
                    Plazo (Meses)
                  </label>
                  <input
                    id="loan-months"
                    type="number"
                    min={1}
                    max={360}
                    value={loanMonths}
                    onChange={(e) => setLoanMonths(parseInt(e.target.value, 10) || 1)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-[#0f1412] rounded-xl border border-[#2e453a]/50">
                <span className="text-xs text-[#98aba2]">Cuota Mensual</span>
                <p className="text-xl font-bold font-mono tabular-nums text-[#bfdd31] mt-1">
                  {formatCurrency(loan.monthlyPayment)}
                </p>
              </div>
              <div className="p-4 bg-[#0f1412] rounded-xl border border-[#2e453a]/50">
                <span className="text-xs text-[#98aba2]">Total Intereses</span>
                <p className="text-xl font-bold font-mono tabular-nums text-red-400 mt-1">
                  {formatCurrency(loan.totalInterest)}
                </p>
              </div>
              <div className="p-4 bg-[#0f1412] rounded-xl border border-[#2e453a]/50">
                <span className="text-xs text-[#98aba2]">Total a Pagar</span>
                <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                  {formatCurrency(loan.totalPaid)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto max-h-72 overflow-y-auto border border-[#2e453a]/40 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#0f1412] text-[#98aba2]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Mes</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Capital</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Interés</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Saldo Rest.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2e453a]/30 font-mono tabular-nums">
                  {loan.schedule.map((row) => (
                    <tr key={row.month} className="hover:bg-[#2e453a]/15">
                      <td className="px-4 py-2 text-[#e3ece8]">Mes {row.month}</td>
                      <td className="px-4 py-2 text-right text-[#bfdd31]">
                        {formatCurrency(row.principal)}
                      </td>
                      <td className="px-4 py-2 text-right text-red-400">
                        {formatCurrency(row.interest)}
                      </td>
                      <td className="px-4 py-2 text-right text-white">
                        {formatCurrency(row.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. Inflation Impact */}
      {tool === 'inflacion' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-white">Erosión por Inflación</h2>
            <p className="text-xs text-[#98aba2]">
              Evalúa cuánto poder adquisitivo pierde el efectivo ocioso y cuánto costará mantener tu nivel de vida.
            </p>
            <div className="space-y-3">
              <div>
                <label htmlFor="inf-amount" className="block text-xs text-[#98aba2] mb-1">
                  Monto Actual ($)
                </label>
                <input
                  id="inf-amount"
                  type="number"
                  min={100}
                  step={500}
                  value={infAmount}
                  onChange={(e) => setInfAmount(parseFloat(e.target.value) || 0)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="inf-rate" className="block text-xs text-[#98aba2] mb-1">
                    Inflación Anual (%)
                  </label>
                  <input
                    id="inf-rate"
                    type="number"
                    min={0}
                    max={100}
                    step={0.25}
                    value={infRate}
                    onChange={(e) => setInfRate(parseFloat(e.target.value) || 0)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="inf-years" className="block text-xs text-[#98aba2] mb-1">
                    Horizonte (Años)
                  </label>
                  <input
                    id="inf-years"
                    type="number"
                    min={1}
                    max={50}
                    value={infYears}
                    onChange={(e) => setInfYears(parseInt(e.target.value, 10) || 1)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-[#0f1412] rounded-xl border border-[#2e453a]/50">
                <span className="text-xs text-[#98aba2]">Poder Adquisitivo Real</span>
                <p className="text-xl font-bold font-mono tabular-nums text-[#d9a324] mt-1">
                  {formatCurrency(inflation.realPurchasingPower)}
                </p>
              </div>
              <div className="p-4 bg-[#0f1412] rounded-xl border border-[#2e453a]/50">
                <span className="text-xs text-[#98aba2]">Costo Equivalente Futuro</span>
                <p className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                  {formatCurrency(inflation.futureEquivalentCost)}
                </p>
              </div>
              <div className="p-4 bg-[#0f1412] rounded-xl border border-[#2e453a]/50">
                <span className="text-xs text-[#98aba2]">Pérdida Acumulada</span>
                <p className="text-xl font-bold font-mono tabular-nums text-red-400 mt-1">
                  -{inflation.purchasingPowerLossPct.toFixed(1)}%
                </p>
              </div>
            </div>

            <p className="text-xs text-[#98aba2] leading-relaxed bg-[#0f1412]/70 border border-[#2e453a]/40 rounded-lg p-4">
              Con una inflación anual promedio del <strong className="text-white">{infRate}%</strong> durante{' '}
              <strong className="text-white">{infYears} años</strong>, necesitarás{' '}
              <strong className="text-[#bfdd31] font-mono">
                {formatCurrency(inflation.futureEquivalentCost)}
              </strong>{' '}
              para comprar lo mismo que hoy cuesta{' '}
              <strong className="text-white font-mono">{formatCurrency(infAmount)}</strong>.
            </p>
          </div>
        </div>
      )}

      {/* 4. 50/30/20 Budget Rule */}
      {tool === 'regla503020' && (
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-md w-full space-y-2">
              <h2 className="text-base font-bold text-white">Planificador Regla 50 / 30 / 20</h2>
              <p className="text-xs text-[#98aba2]">
                Ingresa tu ingreso mensual neto para calcular la distribución recomendada y aplicarla directamente a tus presupuestos.
              </p>
              <div>
                <label htmlFor="rule-income" className="block text-xs text-[#98aba2] mb-1">
                  Ingreso Mensual Neto ($)
                </label>
                <input
                  id="rule-income"
                  type="number"
                  min={0}
                  step={100}
                  value={monthlyIncome}
                  onChange={(e) => setMonthlyIncome(parseFloat(e.target.value) || 0)}
                  className={inputClass}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onApplyRule503020ToBudgets(monthlyIncome)}
              className="px-5 py-2.5 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] font-bold rounded-lg text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              Aplicar como Presupuestos
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 bg-[#0f1412] rounded-xl border border-[#2e453a]/50 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#98aba2]">
                <span>Necesidades Básicas</span>
                <span className="font-mono text-[#bfdd31]">50%</span>
              </div>
              <p
                className="text-2xl font-bold font-mono tabular-nums text-white"
                data-testid="rule-50"
              >
                {formatCurrency(split.necesidades)}
              </p>
              <p className="text-xs text-[#98aba2]">
                Vivienda, alimentación, servicios, transporte, salud y obligaciones fijas.
              </p>
            </div>

            <div className="p-5 bg-[#0f1412] rounded-xl border border-[#2e453a]/50 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#98aba2]">
                <span>Estilo de Vida y Deseos</span>
                <span className="font-mono text-[#d9a324]">30%</span>
              </div>
              <p
                className="text-2xl font-bold font-mono tabular-nums text-[#d9a324]"
                data-testid="rule-30"
              >
                {formatCurrency(split.deseos)}
              </p>
              <p className="text-xs text-[#98aba2]">
                Ocio, restaurantes, viajes, formación opcional y compras discrecionales.
              </p>
            </div>

            <div className="p-5 bg-[#0f1412] rounded-xl border border-[#2e453a]/50 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#98aba2]">
                <span>Ahorro e Inversión</span>
                <span className="font-mono text-[#bfdd31]">20%</span>
              </div>
              <p
                className="text-2xl font-bold font-mono tabular-nums text-[#bfdd31]"
                data-testid="rule-20"
              >
                {formatCurrency(split.ahorroInversion)}
              </p>
              <p className="text-xs text-[#98aba2]">
                Fondo de emergencia, amortización extra de deudas, ETFs y portafolio.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
