import type {
  ActivoItem,
  BudgetGroup,
  DataModuleKey,
  ObjetivoItem,
  PatrimonioItem,
  PresupuestoItem,
  TradingItem,
} from '../types/finance.ts';
import type {
  ParsedReceiptCategoryExpense,
  ParsedReceiptResult,
  ReceiptApplyPlan,
  StructuredInvestmentPlan,
} from '../types/ai.ts';
import type { AnyFinanceRecord } from './firestoreMapper.ts';
import { createUid, currentMonthISO, todayISO } from './autofill.ts';
import { evaluateBudgetStatus } from './calculations.ts';

function safeNum(val: unknown): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}

function safeStr(val: unknown, fallback = '', maxLen = 200): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

function normalizeBudgetGroup(val: unknown): BudgetGroup {
  const s = typeof val === 'string' ? val.trim() : '';
  if (s === 'Necesidades' || s === 'Deseos' || s === 'Ahorro e Inversión') {
    return s;
  }
  const lower = s.toLowerCase();
  if (lower.includes('ahorro') || lower.includes('invers')) return 'Ahorro e Inversión';
  if (lower.includes('deseo') || lower.includes('ocio') || lower.includes('antojo')) return 'Deseos';
  return 'Necesidades';
}

function normalizeFrequency(val: unknown): 'Mensual' | 'Quincenal' | 'Anual' {
  if (val === 'Quincenal' || val === 'Anual' || val === 'Mensual') return val;
  return 'Mensual';
}

function normalizeRisk(val: unknown): 'Bajo' | 'Medio' | 'Alto' {
  if (val === 'Bajo' || val === 'Medio' || val === 'Alto') return val;
  return 'Medio';
}

function normalizePriority(val: unknown): 'Alta' | 'Media' | 'Baja' {
  if (val === 'Alta' || val === 'Media' || val === 'Baja') return val;
  return 'Media';
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

export function addMonthsToIsoDate(baseDate: string, months: number): string {
  const safeBase = isValidIsoDate(baseDate) ? baseDate : todayISO();
  const [y, m, d] = safeBase.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + Math.max(1, Math.round(months)), Math.min(d, 28)));
  return dt.toISOString().slice(0, 10);
}

export function normalizeParsedReceipt(
  raw: Record<string, unknown>,
  existingBudgets: PresupuestoItem[],
  fallbackCurrency = 'USD'
): ParsedReceiptResult {
  const validBudgetIds = new Set(existingBudgets.map((b) => b.id));
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = rawItems.map((entry) => {
    const obj = (entry ?? {}) as Record<string, unknown>;
    const cantidad = Math.max(1, safeNum(obj.cantidad) || 1);
    const subtotal = safeNum(obj.subtotal);
    const precioUnitario =
      safeNum(obj.precioUnitario) || (cantidad > 0 ? Math.round((subtotal / cantidad) * 100) / 100 : 0);
    return {
      nombre: safeStr(obj.nombre, 'Artículo', 120),
      cantidad,
      precioUnitario,
      subtotal: subtotal || Math.round(cantidad * precioUnitario * 100) / 100,
      categoriaSugerida: safeStr(obj.categoriaSugerida, 'Alimentación y Mercado', 80),
      grupoSugerido: normalizeBudgetGroup(obj.grupoSugerido),
    };
  });

  const rawCategories = Array.isArray(raw.gastosPorCategoria) ? raw.gastosPorCategoria : [];
  let gastosPorCategoria: ParsedReceiptCategoryExpense[] = rawCategories
    .map((entry, idx) => {
      const obj = (entry ?? {}) as Record<string, unknown>;
      const rawMatchedId = safeStr(obj.matchedBudgetId, '', 100);
      const categoria = safeStr(obj.categoria, 'Alimentación y Mercado', 80);
      let matchedBudgetId = validBudgetIds.has(rawMatchedId) ? rawMatchedId : '';

      // Fallback case-insensitive category match if AI omitted ID
      if (!matchedBudgetId) {
        const lowerCat = categoria.toLowerCase();
        const found = existingBudgets.find(
          (b) =>
            b.categoria.toLowerCase() === lowerCat ||
            b.categoria.toLowerCase().includes(lowerCat) ||
            lowerCat.includes(b.categoria.toLowerCase())
        );
        if (found) matchedBudgetId = found.id;
      }

      return {
        id: `rcat_${idx}_${createUid('c')}`,
        categoria,
        grupo: normalizeBudgetGroup(obj.grupo),
        monto: safeNum(obj.monto),
        matchedBudgetId,
        descripcion: safeStr(obj.descripcion, `Compra en ${safeStr(raw.comercio, 'Mercado')}`, 180),
        itemsIncluidos: Array.isArray(obj.itemsIncluidos)
          ? obj.itemsIncluidos.map((i) => safeStr(i, '', 80)).filter(Boolean).slice(0, 20)
          : [],
        selected: true,
      };
    })
    .filter((cat) => cat.monto > 0);

  const totalFromReceipt = safeNum(raw.total);
  const sumItems = Math.round(items.reduce((acc, i) => acc + i.subtotal, 0) * 100) / 100;
  const computedTotal = totalFromReceipt > 0 ? totalFromReceipt : sumItems;

  if (gastosPorCategoria.length === 0 && computedTotal > 0) {
    const foodBudget = existingBudgets.find((b) =>
      /aliment|mercad|super|comida/i.test(b.categoria)
    );
    gastosPorCategoria = [
      {
        id: createUid('rcat'),
        categoria: foodBudget?.categoria || 'Alimentación y Mercado',
        grupo: foodBudget?.grupo || 'Necesidades',
        monto: computedTotal,
        matchedBudgetId: foodBudget?.id || '',
        descripcion: `Compra en ${safeStr(raw.comercio, 'Mercado')}`,
        itemsIncluidos: items.map((i) => i.nombre).slice(0, 12),
        selected: true,
      },
    ];
  }

  return {
    comercio: safeStr(raw.comercio, 'Supermercado / Comercio', 100),
    fecha: isValidIsoDate(raw.fecha) ? raw.fecha : todayISO(),
    moneda: safeStr(raw.moneda, fallbackCurrency, 8).toUpperCase(),
    subtotal: safeNum(raw.subtotal) || computedTotal,
    impuestos: safeNum(raw.impuestos),
    total: computedTotal,
    metodoPago: safeStr(raw.metodoPago, 'Tarjeta / Efectivo', 60),
    resumen: safeStr(raw.resumen, 'Factura procesada correctamente.', 320),
    consejoAhorro: safeStr(
      raw.consejoAhorro,
      'Compara precios por unidad en productos recurrentes para mantener tu presupuesto en control.',
      320
    ),
    items,
    gastosPorCategoria,
  };
}

export function buildReceiptApplyPlan(
  receipt: ParsedReceiptResult,
  existingBudgets: PresupuestoItem[]
): ReceiptApplyPlan {
  const selectedCategories = receipt.gastosPorCategoria.filter((c) => c.selected && c.monto > 0);
  const existingMap = new Map(existingBudgets.map((b) => [b.id, b]));
  const accumulatedByBudgetId = new Map<string, number>();
  const newBudgets: Array<{ module: DataModuleKey; item: PresupuestoItem }> = [];
  let totalApplied = 0;

  const receiptDate = isValidIsoDate(receipt.fecha) ? receipt.fecha : todayISO();
  const receiptMonth = receiptDate.slice(0, 7) || currentMonthISO();

  for (const cat of selectedCategories) {
    const amount = safeNum(cat.monto);
    if (amount <= 0) continue;
    totalApplied += amount;

    if (cat.matchedBudgetId && existingMap.has(cat.matchedBudgetId)) {
      const prevAdd = accumulatedByBudgetId.get(cat.matchedBudgetId) || 0;
      accumulatedByBudgetId.set(cat.matchedBudgetId, Math.round((prevAdd + amount) * 100) / 100);
    } else {
      const suggestedLimit = Math.max(amount, Math.ceil((amount * 1.25) / 10) * 10);
      const { estado } = evaluateBudgetStatus(suggestedLimit, amount);
      const itemList =
        cat.itemsIncluidos.length > 0 ? ` (${cat.itemsIncluidos.slice(0, 5).join(', ')})` : '';
      const newBudget: PresupuestoItem = {
        id: createUid('pre'),
        fecha: receiptDate,
        categoria: cat.categoria.slice(0, 80),
        grupo: cat.grupo,
        mes: receiptMonth,
        montoAsignado: suggestedLimit,
        montoGastado: amount,
        frecuencia: 'Mensual',
        estado,
        notas: `Factura ${receipt.comercio} (${receiptDate})${itemList}`.slice(0, 400),
      };
      newBudgets.push({ module: 'presupuestos', item: newBudget });
    }
  }

  const budgetUpdates: ReceiptApplyPlan['budgetUpdates'] = [];
  accumulatedByBudgetId.forEach((addedAmount, budgetId) => {
    const target = existingMap.get(budgetId);
    if (!target) return;
    const nextSpent = Math.round((target.montoGastado + addedAmount) * 100) / 100;
    const { estado } = evaluateBudgetStatus(target.montoAsignado, nextSpent);
    budgetUpdates.push({
      budgetId,
      addedAmount,
      nextSpent,
      nextStatus: estado,
    });
  });

  return {
    budgetUpdates,
    newBudgets,
    totalApplied: Math.round(totalApplied * 100) / 100,
  };
}

export function normalizeInvestmentPlan(
  raw: Record<string, unknown>,
  defaults: { initialCapital: number; monthlyContribution: number; horizonMonths: number }
): StructuredInvestmentPlan {
  const rawHitos = Array.isArray(raw.hitos) ? raw.hitos : [];
  const rawPresupuestos = Array.isArray(raw.presupuestos) ? raw.presupuestos : [];
  const rawTrading = Array.isArray(raw.trading) ? raw.trading : [];
  const rawObjetivos = Array.isArray(raw.objetivos) ? raw.objetivos : [];
  const rawPatrimonios = Array.isArray(raw.patrimonios) ? raw.patrimonios : [];
  const rawActivos = Array.isArray(raw.activos) ? raw.activos : [];

  return {
    nombreProyecto: safeStr(raw.nombreProyecto, 'Proyecto de Inversión', 110),
    resumenEjecutivo: safeStr(raw.resumenEjecutivo, 'Estructura de inversión lista para seguimiento.', 500),
    estrategia: safeStr(raw.estrategia, 'Asignación disciplinada por etapas y control de riesgo.', 400),
    retornoAnualEstimadoPct: Math.min(200, safeNum(raw.retornoAnualEstimadoPct)),
    capitalInicialTotal: safeNum(raw.capitalInicialTotal) || defaults.initialCapital,
    aporteMensualSugerido: safeNum(raw.aporteMensualSugerido) || defaults.monthlyContribution,
    riesgosClave: Array.isArray(raw.riesgosClave)
      ? raw.riesgosClave.map((r) => safeStr(r, '', 220)).filter(Boolean).slice(0, 6)
      : [],
    hitos: rawHitos
      .map((h, idx) => {
        const obj = (h ?? {}) as Record<string, unknown>;
        return {
          fase: safeStr(obj.fase, `Fase ${idx + 1}`, 80),
          mesObjetivo: Math.max(1, Math.min(360, Math.round(Number(obj.mesObjetivo) || idx + 1))),
          meta: safeStr(obj.meta, 'Hito de avance', 180),
          entregable: safeStr(obj.entregable, 'Revisión en Zai Analytics', 180),
        };
      })
      .slice(0, 8),
    presupuestos: rawPresupuestos
      .map((p, idx) => {
        const obj = (p ?? {}) as Record<string, unknown>;
        return {
          draftId: `inv_pre_${idx}_${createUid('d')}`,
          categoria: safeStr(obj.categoria, 'Aporte de Proyecto', 80),
          grupo: normalizeBudgetGroup(obj.grupo),
          montoAsignado: safeNum(obj.montoAsignado),
          frecuencia: normalizeFrequency(obj.frecuencia),
          notas: safeStr(obj.notas, '', 300),
          selected: true,
        };
      })
      .filter((p) => p.montoAsignado > 0)
      .slice(0, 8),
    trading: rawTrading
      .map((t, idx) => {
        const obj = (t ?? {}) as Record<string, unknown>;
        return {
          draftId: `inv_trd_${idx}_${createUid('d')}`,
          activo: safeStr(obj.activo, 'Posición de Inversión', 80),
          montoInvertido: safeNum(obj.montoInvertido),
          proximoMovimientoPlanificado: safeStr(
            obj.proximoMovimientoPlanificado,
            'Revisión y rebalanceo mensual',
            120
          ),
          nivelRiesgo: normalizeRisk(obj.nivelRiesgo),
          notas: safeStr(obj.notas, '', 300),
          selected: true,
        };
      })
      .filter((t) => t.montoInvertido > 0)
      .slice(0, 8),
    objetivos: rawObjetivos
      .map((o, idx) => {
        const obj = (o ?? {}) as Record<string, unknown>;
        return {
          draftId: `inv_obj_${idx}_${createUid('d')}`,
          nombreObjetivo: safeStr(obj.nombreObjetivo, `Meta ${idx + 1}`, 90),
          montoMeta: safeNum(obj.montoMeta),
          montoActual: safeNum(obj.montoActual),
          aportacionMensualPlanificada: safeNum(obj.aportacionMensualPlanificada),
          mesesPlazo: Math.max(
            1,
            Math.min(360, Math.round(Number(obj.mesesPlazo) || defaults.horizonMonths))
          ),
          prioridad: normalizePriority(obj.prioridad),
          notas: safeStr(obj.notas, '', 300),
          selected: true,
        };
      })
      .filter((o) => o.montoMeta > 0)
      .slice(0, 8),
    patrimonios: rawPatrimonios
      .map((pat, idx) => {
        const obj = (pat ?? {}) as Record<string, unknown>;
        const valorAdq = safeNum(obj.valorAdquisicion);
        return {
          draftId: `inv_pat_${idx}_${createUid('d')}`,
          tipoBien: safeStr(obj.tipoBien, 'Activo de Proyecto', 80),
          valorAdquisicion: valorAdq,
          valorActual: safeNum(obj.valorActual) || valorAdq,
          notas: safeStr(obj.notas, '', 300),
          selected: true,
        };
      })
      .filter((pat) => pat.valorAdquisicion > 0)
      .slice(0, 5),
    activos: rawActivos
      .map((a, idx) => {
        const obj = (a ?? {}) as Record<string, unknown>;
        return {
          draftId: `inv_act_${idx}_${createUid('d')}`,
          concepto: safeStr(obj.concepto, 'Retorno Proyectado', 90),
          categoria: safeStr(obj.categoria, 'Inversión', 60),
          monto: safeNum(obj.monto),
          metodoPago: safeStr(obj.metodoPago, 'Transferencia', 50),
          notas: safeStr(obj.notas, '', 300),
          selected: true,
        };
      })
      .filter((a) => a.monto > 0)
      .slice(0, 5),
  };
}

export function buildInvestmentPlanRecords(
  plan: StructuredInvestmentPlan,
  baseDate = todayISO()
): Array<{ module: DataModuleKey; item: AnyFinanceRecord }> {
  const entries: Array<{ module: DataModuleKey; item: AnyFinanceRecord }> = [];
  const safeDate = isValidIsoDate(baseDate) ? baseDate : todayISO();
  const mes = safeDate.slice(0, 7);
  const projectTag = `[${plan.nombreProyecto.slice(0, 45)}]`;

  for (const p of plan.presupuestos) {
    if (!p.selected || p.montoAsignado <= 0) continue;
    const item: PresupuestoItem = {
      id: createUid('pre'),
      fecha: safeDate,
      categoria: `${p.categoria}`.slice(0, 80),
      grupo: p.grupo,
      mes,
      montoAsignado: p.montoAsignado,
      montoGastado: 0,
      frecuencia: p.frecuencia,
      estado: 'En Control',
      notas: `${projectTag} ${p.notas}`.trim().slice(0, 400),
    };
    entries.push({ module: 'presupuestos', item });
  }

  for (const t of plan.trading) {
    if (!t.selected || t.montoInvertido <= 0) continue;
    const item: TradingItem = {
      id: createUid('trd'),
      fecha: safeDate,
      activo: t.activo.slice(0, 80),
      montoInvertido: t.montoInvertido,
      saldoActual: t.montoInvertido,
      rendimiento: 0,
      proximoMovimientoPlanificado: t.proximoMovimientoPlanificado.slice(0, 100),
      fechaMovimiento: addMonthsToIsoDate(safeDate, 1),
      nivelRiesgo: t.nivelRiesgo,
      notas: `${projectTag} ${t.notas}`.trim().slice(0, 400),
    };
    entries.push({ module: 'trading', item });
  }

  for (const o of plan.objetivos) {
    if (!o.selected || o.montoMeta <= 0) continue;
    const item: ObjetivoItem = {
      id: createUid('obj'),
      fecha: safeDate,
      nombreObjetivo: o.nombreObjetivo.slice(0, 90),
      montoMeta: o.montoMeta,
      montoActual: Math.min(o.montoActual, o.montoMeta),
      fechaLimite: addMonthsToIsoDate(safeDate, o.mesesPlazo),
      aportacionMensualPlanificada: o.aportacionMensualPlanificada,
      prioridad: o.prioridad,
      estado: o.montoActual >= o.montoMeta ? 'Completado' : 'En Progreso',
      notas: `${projectTag} ${o.notas}`.trim().slice(0, 400),
    };
    entries.push({ module: 'objetivos', item });
  }

  for (const pat of plan.patrimonios) {
    if (!pat.selected || pat.valorAdquisicion <= 0) continue;
    const item: PatrimonioItem = {
      id: createUid('pat'),
      fecha: safeDate,
      tipoBien: pat.tipoBien.slice(0, 80),
      valorAdquisicion: pat.valorAdquisicion,
      valorActual: pat.valorActual || pat.valorAdquisicion,
      fechaAdquisicion: safeDate,
      notas: `${projectTag} ${pat.notas}`.trim().slice(0, 400),
    };
    entries.push({ module: 'patrimonios', item });
  }

  for (const a of plan.activos) {
    if (!a.selected || a.monto <= 0) continue;
    const item: ActivoItem = {
      id: createUid('act'),
      fecha: safeDate,
      concepto: a.concepto.slice(0, 90),
      categoria: a.categoria.slice(0, 60),
      monto: a.monto,
      metodoPago: a.metodoPago.slice(0, 50),
      fechaGeneracion: safeDate,
      fechaPagoRecibido: '',
      estado: 'Pendiente',
      notas: `${projectTag} ${a.notas}`.trim().slice(0, 400),
    };
    entries.push({ module: 'activos', item });
  }

  return entries;
}
