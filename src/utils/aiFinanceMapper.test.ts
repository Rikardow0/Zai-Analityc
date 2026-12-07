import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonthsToIsoDate,
  buildInvestmentPlanRecords,
  buildReceiptApplyPlan,
  normalizeInvestmentPlan,
  normalizeParsedReceipt,
} from './aiFinanceMapper.ts';
import type { PresupuestoItem } from '../types/finance.ts';

const SAMPLE_BUDGETS: PresupuestoItem[] = [
  {
    id: 'pre-food',
    fecha: '2026-12-01',
    categoria: 'Alimentación y Mercado',
    grupo: 'Necesidades',
    mes: '2026-12',
    montoAsignado: 650,
    montoGastado: 420,
    frecuencia: 'Mensual',
    estado: 'En Control',
  },
];

describe('aiFinanceMapper', () => {
  it('normalizes parsed market receipt, matches existing budget, and computes apply plan', () => {
    const normalized = normalizeParsedReceipt(
      {
        comercio: 'Supermercado Central',
        fecha: '2026-12-07',
        moneda: 'usd',
        subtotal: 80,
        impuestos: 6.4,
        total: 86.4,
        metodoPago: 'Tarjeta Débito',
        resumen: 'Compra semanal de abarrotes y limpieza.',
        consejoAhorro: 'Compra detergente en formato ahorro.',
        items: [
          {
            nombre: 'Arroz 2kg',
            cantidad: 2,
            precioUnitario: 4.5,
            subtotal: 9,
            categoriaSugerida: 'Alimentación y Mercado',
            grupoSugerido: 'Necesidades',
          },
          {
            nombre: 'Detergente Líquido',
            cantidad: 1,
            precioUnitario: 12.4,
            subtotal: 12.4,
            categoriaSugerida: 'Hogar y Limpieza',
            grupoSugerido: 'Necesidades',
          },
        ],
        gastosPorCategoria: [
          {
            categoria: 'Alimentación y Mercado',
            grupo: 'Necesidades',
            monto: 74,
            matchedBudgetId: 'pre-food',
            descripcion: 'Víveres frescos y despensa',
            itemsIncluidos: ['Arroz 2kg', 'Frutas', 'Pollo'],
          },
          {
            categoria: 'Hogar y Limpieza',
            grupo: 'Necesidades',
            monto: 12.4,
            matchedBudgetId: '',
            descripcion: 'Artículos de aseo',
            itemsIncluidos: ['Detergente Líquido'],
          },
        ],
      },
      SAMPLE_BUDGETS,
      'USD'
    );

    assert.equal(normalized.comercio, 'Supermercado Central');
    assert.equal(normalized.moneda, 'USD');
    assert.equal(normalized.gastosPorCategoria.length, 2);
    assert.equal(normalized.gastosPorCategoria[0].matchedBudgetId, 'pre-food');

    const applyPlan = buildReceiptApplyPlan(normalized, SAMPLE_BUDGETS);
    assert.equal(applyPlan.budgetUpdates.length, 1);
    assert.equal(applyPlan.budgetUpdates[0].budgetId, 'pre-food');
    assert.equal(applyPlan.budgetUpdates[0].nextSpent, 494);
    assert.equal(applyPlan.budgetUpdates[0].nextStatus, 'En Control');

    assert.equal(applyPlan.newBudgets.length, 1);
    assert.equal(applyPlan.newBudgets[0].item.categoria, 'Hogar y Limpieza');
    assert.equal(applyPlan.newBudgets[0].item.montoGastado, 12.4);
    assert.equal(applyPlan.totalApplied, 86.4);
  });

  it('normalizes structured investment plan and converts selected drafts into Zai Analytics records', () => {
    const plan = normalizeInvestmentPlan(
      {
        nombreProyecto: 'Portafolio Indexado + Liquidez',
        resumenEjecutivo: 'Estrategia balanceada de crecimiento mensual.',
        estrategia: '70% ETF global, 30% renta fija de corto plazo.',
        retornoAnualEstimadoPct: 9.5,
        capitalInicialTotal: 5000,
        aporteMensualSugerido: 400,
        riesgosClave: ['Volatilidad de corto plazo'],
        hitos: [
          {
            fase: 'Apertura',
            mesObjetivo: 1,
            meta: 'Asignar capital inicial',
            entregable: 'Posiciones activas registradas',
          },
        ],
        presupuestos: [
          {
            categoria: 'Aporte Mensual Proyecto Indexado',
            grupo: 'Ahorro e Inversión',
            montoAsignado: 400,
            frecuencia: 'Mensual',
            notas: 'Transferencia automática día 5',
          },
        ],
        trading: [
          {
            activo: 'ETF Global (VWRA/VT)',
            montoInvertido: 3500,
            proximoMovimientoPlanificado: 'DCA mensual $280',
            nivelRiesgo: 'Medio',
            notas: 'Núcleo de crecimiento',
          },
        ],
        objetivos: [
          {
            nombreObjetivo: 'Alcanzar $10,000 en cartera',
            montoMeta: 10000,
            montoActual: 5000,
            aportacionMensualPlanificada: 400,
            mesesPlazo: 12,
            prioridad: 'Alta',
            notas: 'Meta anual principal',
          },
        ],
        patrimonios: [],
        activos: [
          {
            concepto: 'Dividendos trimestrales proyectados',
            categoria: 'Inversión',
            monto: 120,
            metodoPago: 'Broker',
            notas: 'Reinvertir automáticamente',
          },
        ],
      },
      { initialCapital: 5000, monthlyContribution: 400, horizonMonths: 12 }
    );

    assert.equal(plan.nombreProyecto, 'Portafolio Indexado + Liquidez');
    const records = buildInvestmentPlanRecords(plan, '2026-12-07');
    assert.equal(records.length, 4);
    assert.deepEqual(
      records.map((r) => r.module),
      ['presupuestos', 'trading', 'objetivos', 'activos']
    );

    const objEntry = records.find((r) => r.module === 'objetivos');
    assert.ok(objEntry);
    assert.equal((objEntry.item as { fechaLimite: string }).fechaLimite, '2027-12-07');
  });

  it('addMonthsToIsoDate advances months deterministically', () => {
    assert.equal(addMonthsToIsoDate('2026-12-07', 6), '2027-06-07');
    assert.equal(addMonthsToIsoDate('2026-01-31', 1), '2026-02-28');
  });
});
