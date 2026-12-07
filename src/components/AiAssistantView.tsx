import React, { useMemo, useRef, useState } from 'react';
import {
  Receipt,
  TrendingUp,
  Upload,
  FileText,
  X,
  Loader2,
  Check,
  AlertCircle,
  ArrowRight,
  CheckSquare,
  Square,
  ShieldAlert,
  Target,
  PieChart,
  Landmark,
  Wallet,
} from 'lucide-react';
import type { AppData, DataModuleKey, FinancialProfile, TabId } from '../types/finance';
import type {
  ParsedReceiptResult,
  ReceiptApplyPlan,
  StructuredInvestmentPlan,
} from '../types/ai';
import type { AnyFinanceRecord } from '../utils/firestoreMapper';
import { analyzeMarketReceipt, structureInvestmentProject } from '../services/aiAssistantService';
import { buildInvestmentPlanRecords, buildReceiptApplyPlan } from '../utils/aiFinanceMapper';
import { calculateDashboardSummary } from '../utils/calculations';

interface AiAssistantViewProps {
  data: AppData;
  activeProfile: FinancialProfile;
  onApplyReceiptPlan: (plan: ReceiptApplyPlan, comercio: string) => Promise<void> | void;
  onApplyInvestmentRecords: (
    entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }>,
    projectName: string
  ) => Promise<void> | void;
  onNavigate: (tab: TabId) => void;
}

type AssistantMode = 'receipt' | 'investment';

const SAMPLE_RECEIPT_TEXT = `SUPERMERCADO MERCADO VERDE
Fecha: ${new Date().toISOString().slice(0, 10)}
Pago: Tarjeta Débito

1x Pechuga de pollo 1.5kg       $11.50
2x Arroz integral 1kg           $5.40
1x Verduras y frutas frescas    $18.20
1x Leche deslactosada x6        $8.90
1x Detergente líquido 3L        $13.50
1x Café en grano artesanal      $12.00
1x Snacks y galletas            $6.50

Subtotal: $76.00
IVA: $4.80
TOTAL: $80.80`;

const INVESTMENT_STARTERS = [
  {
    label: 'Portafolio ETFs + Renta Fija',
    idea: 'Construir una cartera diversificada a mediano plazo combinando ETFs indexados globales (70%) y bonos o renta fija de corto plazo (30%) con aportes mensuales disciplinados.',
    capital: 3000,
    monthly: 400,
    months: 24,
    risk: 'Medio' as const,
  },
  {
    label: 'Negocio de Café / Repostería',
    idea: 'Lanzar un microemprendimiento de venta de café de especialidad y repostería bajo pedido, controlando inversión inicial en equipo, presupuesto mensual de insumos y meta de punto de equilibrio.',
    capital: 4500,
    monthly: 350,
    months: 18,
    risk: 'Alto' as const,
  },
  {
    label: 'Fondo Inmobiliario / Renta',
    idea: 'Acumular capital inicial para una propiedad o participación inmobiliaria generadora de renta mensual, protegiendo la liquidez durante la etapa de acumulación.',
    capital: 8000,
    monthly: 700,
    months: 36,
    risk: 'Bajo' as const,
  },
];

function formatMoney(amount: number, symbol: string): string {
  return `${symbol}${amount.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  data,
  activeProfile,
  onApplyReceiptPlan,
  onApplyInvestmentRecords,
  onNavigate,
}) => {
  const sym = activeProfile.currencySymbol || '$';
  const currencyCode = activeProfile.currencyCode || 'USD';

  const [mode, setMode] = useState<AssistantMode>('receipt');

  // --- Receipt state ---
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [receiptFileName, setReceiptFileName] = useState('');
  const [receiptMimeType, setReceiptMimeType] = useState('');
  const [receiptBase64, setReceiptBase64] = useState('');
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState('');
  const [receiptText, setReceiptText] = useState('');
  const [analyzingReceipt, setAnalyzingReceipt] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [parsedReceipt, setParsedReceipt] = useState<ParsedReceiptResult | null>(null);
  const [applyingReceipt, setApplyingReceipt] = useState(false);
  const [receiptAppliedSuccess, setReceiptAppliedSuccess] = useState(false);

  // --- Investment Project state ---
  const [projectIdea, setProjectIdea] = useState('');
  const [initialCapital, setInitialCapital] = useState('3000');
  const [monthlyContribution, setMonthlyContribution] = useState('400');
  const [horizonMonths, setHorizonMonths] = useState('24');
  const [riskTolerance, setRiskTolerance] = useState<'Bajo' | 'Medio' | 'Alto'>('Medio');
  const [structuringPlan, setStructuringPlan] = useState(false);
  const [investmentError, setInvestmentError] = useState<string | null>(null);
  const [investmentPlan, setInvestmentPlan] = useState<StructuredInvestmentPlan | null>(null);
  const [applyingInvestment, setApplyingInvestment] = useState(false);
  const [investmentAppliedCount, setInvestmentAppliedCount] = useState<number | null>(null);

  const financialSummary = useMemo(() => calculateDashboardSummary(data), [data]);

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptError(null);
    setReceiptAppliedSuccess(false);

    if (file.size > 8 * 1024 * 1024) {
      setReceiptError('El archivo supera el límite de 8 MB. Usa una foto más liviana.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setReceiptFileName(file.name);
      setReceiptMimeType(file.type || 'image/jpeg');
      setReceiptBase64(result);
      setReceiptPreviewUrl(file.type.startsWith('image/') ? result : '');
    };
    reader.onerror = () => {
      setReceiptError('No se pudo leer el archivo seleccionado.');
    };
    reader.readAsDataURL(file);
  };

  const clearReceiptFile = () => {
    setReceiptFileName('');
    setReceiptMimeType('');
    setReceiptBase64('');
    setReceiptPreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAnalyzeReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptBase64 && !receiptText.trim()) {
      setReceiptError('Sube una imagen o PDF de tu factura, o pega el detalle del ticket.');
      return;
    }
    setAnalyzingReceipt(true);
    setReceiptError(null);
    setReceiptAppliedSuccess(false);
    try {
      const parsed = await analyzeMarketReceipt({
        imageBase64: receiptBase64 || undefined,
        mimeType: receiptMimeType || undefined,
        receiptText: receiptText.trim() || undefined,
        currencyCode,
        existingBudgets: data.presupuestos,
      });
      setParsedReceipt(parsed);
    } catch (err) {
      setReceiptError(
        err instanceof Error ? err.message : 'No se pudo analizar la factura en este momento.'
      );
    } finally {
      setAnalyzingReceipt(false);
    }
  };

  const updateReceiptCategory = (
    catId: string,
    patch: Partial<{ selected: boolean; monto: number; matchedBudgetId: string }>
  ) => {
    setParsedReceipt((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        gastosPorCategoria: prev.gastosPorCategoria.map((c) =>
          c.id === catId ? { ...c, ...patch } : c
        ),
      };
    });
    setReceiptAppliedSuccess(false);
  };

  const selectedReceiptTotal = useMemo(() => {
    if (!parsedReceipt) return 0;
    return parsedReceipt.gastosPorCategoria
      .filter((c) => c.selected)
      .reduce((acc, c) => acc + (Number(c.monto) || 0), 0);
  }, [parsedReceipt]);

  const handleApplyReceipt = async () => {
    if (!parsedReceipt) return;
    const plan = buildReceiptApplyPlan(parsedReceipt, data.presupuestos);
    if (plan.budgetUpdates.length === 0 && plan.newBudgets.length === 0) {
      setReceiptError('Selecciona al menos una categoría con monto mayor a 0 para registrar.');
      return;
    }
    setApplyingReceipt(true);
    setReceiptError(null);
    try {
      await onApplyReceiptPlan(plan, parsedReceipt.comercio);
      setReceiptAppliedSuccess(true);
    } catch {
      setReceiptError('No se pudieron guardar los gastos de la factura.');
    } finally {
      setApplyingReceipt(false);
    }
  };

  const handleStructureInvestment = async (e: React.FormEvent) => {
    e.preventDefault();
    const cap = Number(initialCapital) || 0;
    const monthly = Number(monthlyContribution) || 0;
    const months = Math.max(1, Math.min(360, Math.round(Number(horizonMonths) || 12)));

    if (projectIdea.trim().length < 6) {
      setInvestmentError('Describe brevemente tu idea o proyecto de inversión.');
      return;
    }
    if (cap <= 0 && monthly <= 0) {
      setInvestmentError('Ingresa un capital inicial o un aporte mensual mayor a 0.');
      return;
    }

    setStructuringPlan(true);
    setInvestmentError(null);
    setInvestmentAppliedCount(null);
    try {
      const plan = await structureInvestmentProject({
        projectIdea: projectIdea.trim(),
        initialCapital: cap,
        monthlyContribution: monthly,
        horizonMonths: months,
        riskTolerance,
        currencyCode,
        existingSummary: {
          ingresosMensuales: financialSummary.totalActivos,
          deudasActivas: financialSummary.totalDeudas,
          patrimonioNeto: financialSummary.netWorth,
        },
      });
      setInvestmentPlan(plan);
    } catch (err) {
      setInvestmentError(
        err instanceof Error
          ? err.message
          : 'No se pudo estructurar el proyecto de inversión en este momento.'
      );
    } finally {
      setStructuringPlan(false);
    }
  };

  const toggleInvestmentDraft = (
    section: 'presupuestos' | 'trading' | 'objetivos' | 'patrimonios' | 'activos',
    draftId: string
  ) => {
    setInvestmentPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [section]: prev[section].map((item) =>
          item.draftId === draftId ? { ...item, selected: !item.selected } : item
        ),
      };
    });
    setInvestmentAppliedCount(null);
  };

  const selectedInvestmentCount = useMemo(() => {
    if (!investmentPlan) return 0;
    return (
      investmentPlan.presupuestos.filter((i) => i.selected).length +
      investmentPlan.trading.filter((i) => i.selected).length +
      investmentPlan.objetivos.filter((i) => i.selected).length +
      investmentPlan.patrimonios.filter((i) => i.selected).length +
      investmentPlan.activos.filter((i) => i.selected).length
    );
  }, [investmentPlan]);

  const handleApplyInvestmentPlan = async () => {
    if (!investmentPlan) return;
    const entries = buildInvestmentPlanRecords(investmentPlan);
    if (entries.length === 0) {
      setInvestmentError('Selecciona al menos un elemento del plan para cargarlo en tu perfil.');
      return;
    }
    setApplyingInvestment(true);
    setInvestmentError(null);
    try {
      await onApplyInvestmentRecords(entries, investmentPlan.nombreProyecto);
      setInvestmentAppliedCount(entries.length);
    } catch {
      setInvestmentError('No se pudieron cargar los elementos del proyecto en tu perfil.');
    } finally {
      setApplyingInvestment(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#2e453a]/50">
        <div
          role="tablist"
          aria-label="Herramientas del asistente financiero"
          className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto p-1 bg-[#17201c] border border-[#2e453a] rounded-xl sm:self-start"
        >
          <button
            type="button"
            role="tab"
            data-testid="ai-tab-receipt"
            aria-selected={mode === 'receipt'}
            onClick={() => setMode('receipt')}
            className={`px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap ${
              mode === 'receipt'
                ? 'bg-[#2e453a] text-[#bfdd31]'
                : 'text-[#98aba2] hover:text-white'
            }`}
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span className="truncate">Facturas de Mercado</span>
          </button>
          <button
            type="button"
            role="tab"
            data-testid="ai-tab-investment"
            aria-selected={mode === 'investment'}
            onClick={() => setMode('investment')}
            className={`px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap ${
              mode === 'investment'
                ? 'bg-[#2e453a] text-[#bfdd31]'
                : 'text-[#98aba2] hover:text-white'
            }`}
          >
            <TrendingUp className="w-4 h-4 shrink-0" />
            <span className="truncate">Proyecto de Inversión</span>
          </button>
        </div>

        <p className="text-xs text-[#98aba2]">
          Perfil activo: <span className="text-[#e3ece8] font-semibold">{activeProfile.name}</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span className="font-mono">{currencyCode}</span>
        </p>
      </div>

      {/* ===================================================================== */}
      {/* MODE 1: MARKET RECEIPT SCANNER & AUTO-FILL                            */}
      {/* ===================================================================== */}
      {mode === 'receipt' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Input Column */}
          <form
            onSubmit={handleAnalyzeReceipt}
            className="lg:col-span-5 bg-[#17201c] border border-[#2e453a] rounded-xl p-5 space-y-5"
          >
            <div>
              <h2 className="text-base font-extrabold text-white">
                Cargar factura o ticket de compra
              </h2>
              <p className="text-xs text-[#98aba2] mt-1 leading-relaxed">
                Sube una foto o PDF del recibo del supermercado, o pega el detalle en texto. La IA
                extraerá los artículos y los asociará a tus presupuestos mensuales.
              </p>
            </div>

            {/* File Dropzone */}
            <div className="space-y-2">
              <input
                ref={fileInputRef}
                id="receipt-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
                onChange={handleReceiptFileChange}
                className="sr-only"
              />
              {!receiptFileName ? (
                <label
                  htmlFor="receipt-file-input"
                  className="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border border-dashed border-[#2e453a] hover:border-[#bfdd31]/60 bg-[#0f1412] cursor-pointer transition-colors text-center"
                >
                  <Upload className="w-6 h-6 text-[#bfdd31]" />
                  <span className="text-sm font-semibold text-[#e3ece8]">
                    Subir foto o PDF de la factura
                  </span>
                  <span className="text-xs text-[#98aba2]">
                    JPG, PNG, WEBP, HEIC o PDF · máximo 8 MB
                  </span>
                </label>
              ) : (
                <div className="p-3 rounded-xl bg-[#0f1412] border border-[#2e453a] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#bfdd31] shrink-0" />
                      <span className="text-xs font-semibold text-white truncate">
                        {receiptFileName}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={clearReceiptFile}
                      aria-label="Quitar archivo de factura"
                      className="p-1 text-[#98aba2] hover:text-white rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {receiptPreviewUrl && (
                    <img
                      src={receiptPreviewUrl}
                      alt="Vista previa de la factura cargada"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-56 object-contain rounded-lg bg-black/40"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Optional Text Receipt Paste */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="receipt-text-input"
                  className="text-xs font-semibold text-[#e3ece8]"
                >
                  O pega el texto / lista de la factura
                </label>
                <button
                  type="button"
                  data-testid="load-sample-receipt-btn"
                  onClick={() => {
                    setReceiptText(SAMPLE_RECEIPT_TEXT);
                    setReceiptError(null);
                  }}
                  className="text-xs font-semibold text-[#bfdd31] hover:underline whitespace-nowrap"
                >
                  Usar ticket de ejemplo
                </button>
              </div>
              <textarea
                id="receipt-text-input"
                rows={6}
                value={receiptText}
                onChange={(e) => setReceiptText(e.target.value)}
                placeholder="Ej. Supermercado Central - Pollo $11.50, Arroz $5.40, Verduras $18.20, Total $35.10..."
                className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2.5 text-xs font-mono text-[#e3ece8] placeholder:text-[#98aba2]/55 focus:outline-none resize-y"
              />
            </div>

            {receiptError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-950/50 border border-red-800/60 text-red-200 text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{receiptError}</span>
              </div>
            )}

            <button
              type="submit"
              data-testid="analyze-receipt-btn"
              disabled={analyzingReceipt}
              className="w-full min-h-[44px] px-4 py-2.5 bg-[#bfdd31] hover:bg-[#cde847] disabled:opacity-60 text-[#0f1412] rounded-lg text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {analyzingReceipt ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analizando factura con IA...
                </>
              ) : (
                <>
                  <Receipt className="w-4 h-4" />
                  Analizar factura con IA
                </>
              )}
            </button>
          </form>

          {/* Results Column */}
          <div className="lg:col-span-7 bg-[#17201c] border border-[#2e453a] rounded-xl p-5 space-y-5">
            {!parsedReceipt ? (
              <div className="py-12 px-4 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-xl bg-[#0f1412] border border-[#2e453a] flex items-center justify-center text-[#bfdd31]">
                  <Receipt className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-white">
                  Desglose automático de compras listo para presupuestos
                </h3>
                <p className="text-xs sm:text-sm text-[#98aba2] max-w-md mx-auto leading-relaxed">
                  Al analizar tu factura, podrás revisar cada categoría detectada, elegir si sumar
                  el gasto a un presupuesto existente o crear uno nuevo, y aplicarlo en un clic.
                </p>
              </div>
            ) : (
              <>
                {/* Receipt Header Summary */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-[#2e453a]/60">
                  <div>
                    <h3 className="text-lg font-extrabold text-white">{parsedReceipt.comercio}</h3>
                    <p className="text-xs text-[#98aba2] mt-1">
                      <span>{parsedReceipt.fecha}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{parsedReceipt.metodoPago}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{parsedReceipt.items.length} artículos detectados</span>
                    </p>
                    <p className="text-xs text-[#e3ece8]/85 mt-2 leading-relaxed">
                      {parsedReceipt.resumen}
                    </p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <span className="block text-xs text-[#98aba2]">Total detectado</span>
                    <span className="block text-2xl font-extrabold font-mono tabular-nums text-[#bfdd31]">
                      {formatMoney(parsedReceipt.total, sym)}
                    </span>
                    {parsedReceipt.impuestos > 0 && (
                      <span className="block text-[11px] font-mono tabular-nums text-[#98aba2] mt-0.5">
                        Impuestos: {formatMoney(parsedReceipt.impuestos, sym)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Category-to-Budget Assignment Table */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-white">
                      Asignación a Presupuestos
                    </h4>
                    <span className="text-xs font-mono tabular-nums text-[#98aba2]">
                      Seleccionado: {formatMoney(selectedReceiptTotal, sym)}
                    </span>
                  </div>

                  <div className="divide-y divide-[#2e453a]/50 border border-[#2e453a]/70 rounded-xl overflow-hidden bg-[#0f1412]">
                    {parsedReceipt.gastosPorCategoria.map((cat) => (
                      <div
                        key={cat.id}
                        className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateReceiptCategory(cat.id, { selected: !cat.selected })
                            }
                            aria-label={`Seleccionar categoría ${cat.categoria}`}
                            className="mt-0.5 text-[#bfdd31] shrink-0"
                          >
                            {cat.selected ? (
                              <CheckSquare className="w-4 h-4" />
                            ) : (
                              <Square className="w-4 h-4 text-[#98aba2]" />
                            )}
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-white truncate">
                              {cat.categoria}
                            </p>
                            <p className="text-xs text-[#98aba2] mt-0.5">
                              {cat.grupo}
                              {cat.itemsIncluidos.length > 0
                                ? ` · ${cat.itemsIncluidos.slice(0, 4).join(', ')}`
                                : ''}
                            </p>
                            <div className="mt-2">
                              <label className="sr-only" htmlFor={`map-budget-${cat.id}`}>
                                Destino en presupuestos
                              </label>
                              <select
                                id={`map-budget-${cat.id}`}
                                value={cat.matchedBudgetId}
                                onChange={(e) =>
                                  updateReceiptCategory(cat.id, {
                                    matchedBudgetId: e.target.value,
                                  })
                                }
                                className="w-full sm:w-auto max-w-full bg-[#17201c] border border-[#2e453a] rounded-lg px-2.5 py-1.5 text-xs text-[#e3ece8] focus:outline-none focus:border-[#bfdd31]"
                              >
                                <option value="">
                                  + Crear presupuesto nuevo (&ldquo;{cat.categoria}&rdquo;)
                                </option>
                                {data.presupuestos.map((b) => (
                                  <option key={b.id} value={b.id}>
                                    Sumar a: {b.categoria} ({formatMoney(b.montoGastado, sym)} /{' '}
                                    {formatMoney(b.montoAsignado, sym)})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 sm:flex-col sm:items-end shrink-0 pl-7 sm:pl-0">
                          <label className="sr-only" htmlFor={`amount-${cat.id}`}>
                            Monto para {cat.categoria}
                          </label>
                          <input
                            id={`amount-${cat.id}`}
                            type="number"
                            min={0}
                            step="0.01"
                            value={cat.monto}
                            onChange={(e) =>
                              updateReceiptCategory(cat.id, {
                                monto: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-28 bg-[#17201c] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-2.5 py-1.5 text-right text-sm font-mono tabular-nums font-bold text-white focus:outline-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Line Items Ledger */}
                {parsedReceipt.items.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#98aba2]">
                      Detalle de artículos extraídos
                    </h4>
                    <div className="overflow-x-auto border border-[#2e453a]/60 rounded-xl bg-[#0f1412]">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#2e453a]/60 text-[#98aba2]">
                            <th className="py-2.5 px-3 font-semibold">Artículo</th>
                            <th className="py-2.5 px-3 font-semibold">Categoría</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Cant.</th>
                            <th className="py-2.5 px-3 font-semibold text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#2e453a]/35">
                          {parsedReceipt.items.map((item, idx) => (
                            <tr key={`${item.nombre}-${idx}`} className="hover:bg-[#17201c]/70">
                              <td className="py-2 px-3 text-[#e3ece8] font-medium">{item.nombre}</td>
                              <td className="py-2 px-3 text-[#98aba2]">{item.categoriaSugerida}</td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-[#98aba2]">
                                {item.cantidad}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-white font-semibold">
                                {formatMoney(item.subtotal, sym)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Practical Savings Tip */}
                {parsedReceipt.consejoAhorro && (
                  <div className="p-3.5 rounded-xl bg-[#0f1412] border border-[#2e453a]/80 text-xs text-[#e3ece8]/90 leading-relaxed">
                    <span className="font-bold text-[#d9a324] mr-1.5">Observación de ahorro:</span>
                    {parsedReceipt.consejoAhorro}
                  </div>
                )}

                {/* Apply CTA */}
                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  {receiptAppliedSuccess ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 w-full p-3 rounded-xl bg-[#2e453a]/40 border border-[#bfdd31]/40">
                      <span className="text-xs font-bold text-[#bfdd31] inline-flex items-center gap-2">
                        <Check className="w-4 h-4" />
                        Gastos registrados en tu perfil correctamente
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('presupuestos')}
                        className="px-3.5 py-1.5 rounded-lg bg-[#bfdd31] text-[#0f1412] text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        Ver Presupuestos
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-[#98aba2]">
                        Se aplicarán{' '}
                        <span className="font-mono tabular-nums text-white font-semibold">
                          {formatMoney(selectedReceiptTotal, sym)}
                        </span>{' '}
                        a tus presupuestos de {parsedReceipt.fecha.slice(0, 7)}.
                      </p>
                      <button
                        type="button"
                        data-testid="apply-receipt-btn"
                        disabled={applyingReceipt || selectedReceiptTotal <= 0}
                        onClick={() => void handleApplyReceipt()}
                        className="min-h-[44px] px-5 py-2.5 bg-[#bfdd31] hover:bg-[#cde847] disabled:opacity-50 text-[#0f1412] rounded-lg text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {applyingReceipt ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Aplicando...
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4" />
                            Registrar gastos en Presupuestos
                          </>
                        )}
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE 2: INVESTMENT PROJECT STRUCTURER & TRACKER                       */}
      {/* ===================================================================== */}
      {mode === 'investment' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Investment Form Column */}
          <form
            onSubmit={handleStructureInvestment}
            className="lg:col-span-5 bg-[#17201c] border border-[#2e453a] rounded-xl p-5 space-y-5"
          >
            <div>
              <h2 className="text-base font-extrabold text-white">
                Diseñar proyecto de inversión
              </h2>
              <p className="text-xs text-[#98aba2] mt-1 leading-relaxed">
                Describe tu proyecto y parámetros. La IA generará fases, presupuesto operativo,
                posiciones de inversión y metas listas para llevar el seguimiento dentro de Zai
                Analytics.
              </p>
            </div>

            {/* Quick Starter Ideas */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#98aba2]">
                Plantillas rápidas de ejemplo
              </span>
              <div className="flex flex-wrap gap-2">
                {INVESTMENT_STARTERS.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    onClick={() => {
                      setProjectIdea(starter.idea);
                      setInitialCapital(String(starter.capital));
                      setMonthlyContribution(String(starter.monthly));
                      setHorizonMonths(String(starter.months));
                      setRiskTolerance(starter.risk);
                      setInvestmentError(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0f1412] hover:bg-[#2e453a]/50 border border-[#2e453a] text-xs font-semibold text-[#e3ece8] transition-colors whitespace-nowrap"
                  >
                    {starter.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="investment-idea-input" className="text-xs font-semibold text-[#e3ece8]">
                Idea u objetivo del proyecto
              </label>
              <textarea
                id="investment-idea-input"
                rows={4}
                value={projectIdea}
                onChange={(e) => setProjectIdea(e.target.value)}
                placeholder="Ej. Quiero invertir en una cartera mixta de ETFs y bonos con aportes mensuales para generar flujo pasivo en 2 años..."
                className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2.5 text-sm text-[#e3ece8] placeholder:text-[#98aba2]/55 focus:outline-none resize-y"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="inv-capital-input" className="text-xs font-semibold text-[#98aba2]">
                  Capital inicial ({sym})
                </label>
                <input
                  id="inv-capital-input"
                  type="number"
                  min={0}
                  step="any"
                  value={initialCapital}
                  onChange={(e) => setInitialCapital(e.target.value)}
                  className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="inv-monthly-input" className="text-xs font-semibold text-[#98aba2]">
                  Aporte mensual ({sym})
                </label>
                <input
                  id="inv-monthly-input"
                  type="number"
                  min={0}
                  step="any"
                  value={monthlyContribution}
                  onChange={(e) => setMonthlyContribution(e.target.value)}
                  className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="inv-horizon-input" className="text-xs font-semibold text-[#98aba2]">
                  Horizonte (meses)
                </label>
                <input
                  id="inv-horizon-input"
                  type="number"
                  min={1}
                  max={360}
                  value={horizonMonths}
                  onChange={(e) => setHorizonMonths(e.target.value)}
                  className="w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <span className="block text-xs font-semibold text-[#98aba2]">
                  Nivel de riesgo
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#0f1412] border border-[#2e453a] rounded-lg">
                  {(['Bajo', 'Medio', 'Alto'] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setRiskTolerance(level)}
                      className={`py-1.5 rounded text-xs font-bold transition-colors ${
                        riskTolerance === level
                          ? 'bg-[#2e453a] text-[#bfdd31]'
                          : 'text-[#98aba2] hover:text-white'
                      }`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {investmentError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-950/50 border border-red-800/60 text-red-200 text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{investmentError}</span>
              </div>
            )}

            <button
              type="submit"
              data-testid="structure-investment-btn"
              disabled={structuringPlan}
              className="w-full min-h-[44px] px-4 py-2.5 bg-[#bfdd31] hover:bg-[#cde847] disabled:opacity-60 text-[#0f1412] rounded-lg text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {structuringPlan ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Estructurando proyecto...
                </>
              ) : (
                <>
                  <TrendingUp className="w-4 h-4" />
                  Estructurar proyecto con IA
                </>
              )}
            </button>
          </form>

          {/* Investment Plan Dossier Column */}
          <div className="lg:col-span-7 bg-[#17201c] border border-[#2e453a] rounded-xl p-5 space-y-6">
            {!investmentPlan ? (
              <div className="py-12 px-4 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-xl bg-[#0f1412] border border-[#2e453a] flex items-center justify-center text-[#d9a324]">
                  <TrendingUp className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-white">
                  Plan financiero listo para seguimiento continuo
                </h3>
                <p className="text-xs sm:text-sm text-[#98aba2] max-w-md mx-auto leading-relaxed">
                  Al estructurar tu proyecto, recibirás hitos por mes, riesgos clave y registros
                  listos para inyectar en Presupuestos, Trading, Objetivos, Patrimonios y Activos.
                </p>
              </div>
            ) : (
              <>
                {/* Dossier Header */}
                <div className="space-y-3 pb-4 border-b border-[#2e453a]/60">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-extrabold text-white">
                        {investmentPlan.nombreProyecto}
                      </h3>
                      <p className="text-xs text-[#98aba2] mt-1 leading-relaxed">
                        {investmentPlan.resumenEjecutivo}
                      </p>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <span className="block text-xs text-[#98aba2]">Retorno anual est.</span>
                      <span className="block text-2xl font-extrabold font-mono tabular-nums text-[#bfdd31]">
                        {investmentPlan.retornoAnualEstimadoPct.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                    <div className="p-3 rounded-lg bg-[#0f1412] border border-[#2e453a]/60">
                      <span className="block text-[11px] text-[#98aba2]">Capital inicial</span>
                      <span className="block text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                        {formatMoney(investmentPlan.capitalInicialTotal, sym)}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#0f1412] border border-[#2e453a]/60">
                      <span className="block text-[11px] text-[#98aba2]">Aporte mensual</span>
                      <span className="block text-sm font-bold font-mono tabular-nums text-[#bfdd31] mt-0.5">
                        {formatMoney(investmentPlan.aporteMensualSugerido, sym)}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#0f1412] border border-[#2e453a]/60 col-span-2 sm:col-span-1">
                      <span className="block text-[11px] text-[#98aba2]">Elementos a cargar</span>
                      <span className="block text-sm font-bold font-mono tabular-nums text-[#d9a324] mt-0.5">
                        {selectedInvestmentCount} registros
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-[#e3ece8]/90 leading-relaxed">
                    <span className="font-bold text-white">Estrategia: </span>
                    {investmentPlan.estrategia}
                  </p>
                </div>

                {/* Milestones & Risks */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold text-[#e3ece8]">Hoja de ruta e hitos</h4>
                    <ol className="space-y-2">
                      {investmentPlan.hitos.map((h, idx) => (
                        <li
                          key={`${h.fase}-${idx}`}
                          className="p-3 rounded-lg bg-[#0f1412] border border-[#2e453a]/60 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white">
                              {String(idx + 1).padStart(2, '0')}. {h.fase}
                            </span>
                            <span className="font-mono text-[#bfdd31] shrink-0">
                              Mes {h.mesObjetivo}
                            </span>
                          </div>
                          <p className="text-[#98aba2]">{h.meta}</p>
                          <p className="text-[#e3ece8]/80">Entregable: {h.entregable}</p>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold text-[#e3ece8] inline-flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-[#d9a324]" />
                      Riesgos clave a vigilar
                    </h4>
                    <ul className="space-y-2">
                      {investmentPlan.riesgosClave.map((r, idx) => (
                        <li
                          key={idx}
                          className="p-3 rounded-lg bg-[#0f1412] border border-[#2e453a]/60 text-xs text-[#98aba2] leading-relaxed"
                        >
                          {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Selectable Trackable Records */}
                <div className="space-y-3 pt-2 border-t border-[#2e453a]/60">
                  <h4 className="text-sm font-bold text-white">
                    Registros para seguimiento en Zai Analytics
                  </h4>

                  <div className="space-y-3">
                    {investmentPlan.presupuestos.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#bfdd31] inline-flex items-center gap-1.5">
                          <PieChart className="w-3.5 h-3.5" />
                          Presupuestos ({investmentPlan.presupuestos.length})
                        </p>
                        <div className="divide-y divide-[#2e453a]/40 border border-[#2e453a]/60 rounded-lg bg-[#0f1412]">
                          {investmentPlan.presupuestos.map((item) => (
                            <button
                              key={item.draftId}
                              type="button"
                              onClick={() => toggleInvestmentDraft('presupuestos', item.draftId)}
                              className="w-full p-3 flex items-center justify-between gap-3 text-left hover:bg-[#17201c]/60 transition-colors"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                {item.selected ? (
                                  <CheckSquare className="w-4 h-4 text-[#bfdd31] shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#98aba2] shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0">
                                  <span className="block text-xs font-bold text-white truncate">
                                    {item.categoria}
                                  </span>
                                  <span className="block text-[11px] text-[#98aba2]">
                                    {item.grupo} · {item.frecuencia}
                                  </span>
                                </div>
                              </div>
                              <span className="text-xs font-mono tabular-nums font-bold text-white shrink-0">
                                {formatMoney(item.montoAsignado, sym)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {investmentPlan.trading.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#d9a324] inline-flex items-center gap-1.5">
                          <TrendingUp className="w-3.5 h-3.5" />
                          Trading & Inversión ({investmentPlan.trading.length})
                        </p>
                        <div className="divide-y divide-[#2e453a]/40 border border-[#2e453a]/60 rounded-lg bg-[#0f1412]">
                          {investmentPlan.trading.map((item) => (
                            <button
                              key={item.draftId}
                              type="button"
                              onClick={() => toggleInvestmentDraft('trading', item.draftId)}
                              className="w-full p-3 flex items-center justify-between gap-3 text-left hover:bg-[#17201c]/60 transition-colors"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                {item.selected ? (
                                  <CheckSquare className="w-4 h-4 text-[#bfdd31] shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#98aba2] shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0">
                                  <span className="block text-xs font-bold text-white truncate">
                                    {item.activo}
                                  </span>
                                  <span className="block text-[11px] text-[#98aba2]">
                                    Riesgo {item.nivelRiesgo} · {item.proximoMovimientoPlanificado}
                                  </span>
                                </div>
                              </div>
                              <span className="text-xs font-mono tabular-nums font-bold text-[#d9a324] shrink-0">
                                {formatMoney(item.montoInvertido, sym)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {investmentPlan.objetivos.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#bfdd31] inline-flex items-center gap-1.5">
                          <Target className="w-3.5 h-3.5" />
                          Objetivos ({investmentPlan.objetivos.length})
                        </p>
                        <div className="divide-y divide-[#2e453a]/40 border border-[#2e453a]/60 rounded-lg bg-[#0f1412]">
                          {investmentPlan.objetivos.map((item) => (
                            <button
                              key={item.draftId}
                              type="button"
                              onClick={() => toggleInvestmentDraft('objetivos', item.draftId)}
                              className="w-full p-3 flex items-center justify-between gap-3 text-left hover:bg-[#17201c]/60 transition-colors"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                {item.selected ? (
                                  <CheckSquare className="w-4 h-4 text-[#bfdd31] shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#98aba2] shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0">
                                  <span className="block text-xs font-bold text-white truncate">
                                    {item.nombreObjetivo}
                                  </span>
                                  <span className="block text-[11px] text-[#98aba2]">
                                    Plazo {item.mesesPlazo} meses · Prioridad {item.prioridad}
                                  </span>
                                </div>
                              </div>
                              <span className="text-xs font-mono tabular-nums font-bold text-white shrink-0">
                                {formatMoney(item.montoMeta, sym)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {investmentPlan.patrimonios.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#e3ece8] inline-flex items-center gap-1.5">
                          <Landmark className="w-3.5 h-3.5" />
                          Patrimonios ({investmentPlan.patrimonios.length})
                        </p>
                        <div className="divide-y divide-[#2e453a]/40 border border-[#2e453a]/60 rounded-lg bg-[#0f1412]">
                          {investmentPlan.patrimonios.map((item) => (
                            <button
                              key={item.draftId}
                              type="button"
                              onClick={() => toggleInvestmentDraft('patrimonios', item.draftId)}
                              className="w-full p-3 flex items-center justify-between gap-3 text-left hover:bg-[#17201c]/60 transition-colors"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                {item.selected ? (
                                  <CheckSquare className="w-4 h-4 text-[#bfdd31] shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#98aba2] shrink-0 mt-0.5" />
                                )}
                                <span className="text-xs font-bold text-white truncate">
                                  {item.tipoBien}
                                </span>
                              </div>
                              <span className="text-xs font-mono tabular-nums font-bold text-white shrink-0">
                                {formatMoney(item.valorAdquisicion, sym)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {investmentPlan.activos.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-[#bfdd31] inline-flex items-center gap-1.5">
                          <Wallet className="w-3.5 h-3.5" />
                          Ingresos Proyectados · Pendientes ({investmentPlan.activos.length})
                        </p>
                        <div className="divide-y divide-[#2e453a]/40 border border-[#2e453a]/60 rounded-lg bg-[#0f1412]">
                          {investmentPlan.activos.map((item) => (
                            <button
                              key={item.draftId}
                              type="button"
                              onClick={() => toggleInvestmentDraft('activos', item.draftId)}
                              className="w-full p-3 flex items-center justify-between gap-3 text-left hover:bg-[#17201c]/60 transition-colors"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                {item.selected ? (
                                  <CheckSquare className="w-4 h-4 text-[#bfdd31] shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-[#98aba2] shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0">
                                  <span className="block text-xs font-bold text-white truncate">
                                    {item.concepto}
                                  </span>
                                  <span className="block text-[11px] text-[#98aba2]">
                                    {item.categoria} · {item.metodoPago}
                                  </span>
                                </div>
                              </div>
                              <span className="text-xs font-mono tabular-nums font-bold text-[#bfdd31] shrink-0">
                                {formatMoney(item.monto, sym)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Inject Project CTA */}
                <div className="pt-2">
                  {investmentAppliedCount !== null ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#2e453a]/40 border border-[#bfdd31]/40">
                      <span className="text-xs font-bold text-[#bfdd31] inline-flex items-center gap-2">
                        <Check className="w-4 h-4" />
                        {investmentAppliedCount} registros cargados en &ldquo;{activeProfile.name}&rdquo;
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate('trading')}
                          className="px-3 py-1.5 rounded-lg bg-[#0f1412] border border-[#2e453a] text-white text-xs font-semibold"
                        >
                          Ver Trading
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('objetivos')}
                          className="px-3.5 py-1.5 rounded-lg bg-[#bfdd31] text-[#0f1412] text-xs font-extrabold inline-flex items-center gap-1"
                        >
                          Ver Objetivos
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid="apply-investment-btn"
                      disabled={applyingInvestment || selectedInvestmentCount === 0}
                      onClick={() => void handleApplyInvestmentPlan()}
                      className="w-full min-h-[44px] px-5 py-2.5 bg-[#bfdd31] hover:bg-[#cde847] disabled:opacity-50 text-[#0f1412] rounded-lg text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {applyingInvestment ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Cargando proyecto en tu perfil...
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" />
                          Cargar proyecto para seguimiento ({selectedInvestmentCount} registros)
                        </>
                      )}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
