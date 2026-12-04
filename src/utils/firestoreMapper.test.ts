import test from 'node:test';
import assert from 'node:assert/strict';
import {
  firestoreDocsToAppData,
  moduleRecordToFirestoreDoc,
  sanitizeFirestoreId,
  sanitizeProfileInput,
  sanitizeTemplateDoc,
  templateDocToModel,
} from './firestoreMapper.ts';
import type {
  ActivoItem,
  ObjetivoItem,
  PasivoItem,
  PatrimonioItem,
  PresupuestoItem,
  TradingItem,
} from '../types/finance.ts';

test('moduleRecordToFirestoreDoc and firestoreDocsToAppData round-trip all 6 modules cleanly', () => {
  const ownerId = 'uid_google_123';
  const profileId = 'prof_personal_1';

  const presupuesto: PresupuestoItem = {
    id: 'pre-1',
    fecha: '2026-12-01',
    hora: '08:00',
    categoria: 'Vivienda',
    grupo: 'Necesidades',
    mes: '2026-12',
    montoAsignado: 1200,
    montoGastado: 850,
    frecuencia: 'Mensual',
    estado: 'En Control',
    notas: 'Alquiler mensual',
    attachmentName: 'recibo.pdf',
  };

  const activo: ActivoItem = {
    id: 'act-1',
    fecha: '2026-12-02',
    concepto: 'Consultoría',
    categoria: 'Servicios',
    monto: 4200,
    metodoPago: 'Transferencia',
    fechaGeneracion: '2026-12-01',
    fechaPagoRecibido: '2026-12-02',
    estado: 'Pagado',
  };

  const pasivo: PasivoItem = {
    id: 'pas-1',
    fecha: '2026-11-10',
    acreedor: 'Banco Central',
    montoTotal: 10000,
    montoRestante: 6500,
    fechaIngreso: '2026-11-10',
    fechaLimite: '2027-11-10',
    tasaInteres: 6.5,
    estado: 'Activo',
    _prevMontoRestante: 7000,
  };

  const patrimonio: PatrimonioItem = {
    id: 'pat-1',
    fecha: '2024-05-01',
    tipoBien: 'Apartamento',
    valorAdquisicion: 95000,
    valorActual: 112000,
    fechaAdquisicion: '2024-05-01',
  };

  const trading: TradingItem = {
    id: 'trd-1',
    fecha: '2026-10-01',
    activo: 'SPY',
    montoInvertido: 5000,
    saldoActual: 5800,
    rendimiento: 16,
    proximoMovimientoPlanificado: 'DCA',
    fechaMovimiento: '2026-12-15',
    nivelRiesgo: 'Medio',
  };

  const objetivo: ObjetivoItem = {
    id: 'obj-1',
    fecha: '2026-01-01',
    nombreObjetivo: 'Fondo Emergencia',
    montoMeta: 15000,
    montoActual: 6000,
    fechaLimite: '2027-12-31',
    aportacionMensualPlanificada: 500,
    prioridad: 'Alta',
    estado: 'En Progreso',
  };

  const docs = [
    moduleRecordToFirestoreDoc('presupuestos', presupuesto, ownerId, profileId),
    moduleRecordToFirestoreDoc('activos', activo, ownerId, profileId),
    moduleRecordToFirestoreDoc('pasivos', pasivo, ownerId, profileId),
    moduleRecordToFirestoreDoc('patrimonios', patrimonio, ownerId, profileId),
    moduleRecordToFirestoreDoc('trading', trading, ownerId, profileId),
    moduleRecordToFirestoreDoc('objetivos', objetivo, ownerId, profileId),
  ];

  // Ensure every doc has all exact required non-timestamp fields & respects schema lengths
  for (const d of docs) {
    assert.equal(d.ownerId, ownerId);
    assert.equal(d.profileId, profileId);
    assert.ok(d.title.length >= 1 && d.title.length <= 140);
    assert.ok(/^[a-zA-Z0-9_-]+$/.test(d.id));
  }

  const rebuilt = firestoreDocsToAppData(docs);
  assert.equal(rebuilt.presupuestos[0].categoria, 'Vivienda');
  assert.equal(rebuilt.presupuestos[0].montoGastado, 850);
  assert.equal(rebuilt.presupuestos[0].attachmentName, 'recibo.pdf');
  assert.equal(rebuilt.activos[0].concepto, 'Consultoría');
  assert.equal(rebuilt.activos[0].monto, 4200);
  assert.equal(rebuilt.pasivos[0].acreedor, 'Banco Central');
  assert.equal(rebuilt.pasivos[0]._prevMontoRestante, 7000);
  assert.equal(rebuilt.patrimonios[0].valorActual, 112000);
  assert.equal(rebuilt.trading[0].rendimiento, 16);
  assert.equal(rebuilt.objetivos[0].prioridad, 'Alta');
});

test('sanitizeProfileInput clamps strings, guards negative goals, and resolves currency symbol', () => {
  const sanitized = sanitizeProfileInput({
    id: 'bad id!@#',
    ownerId: 'uid-1',
    name: 'A'.repeat(120),
    profileType: 'Negocio',
    currencyCode: 'EUR',
    monthlyIncomeGoal: -500,
    bananaNotes: 'N'.repeat(2500),
  });

  assert.match(sanitized.id, /^[a-zA-Z0-9_-]+$/);
  assert.equal(sanitized.name.length, 80);
  assert.equal(sanitized.currencySymbol, '€');
  assert.equal(sanitized.monthlyIncomeGoal, 0);
  assert.equal(sanitized.bananaNotes.length, 2000);
});

test('sanitizeTemplateDoc and sanitizeFirestoreId enforce regex and maxLength constraints', () => {
  assert.match(sanitizeFirestoreId('///', 'tpl'), /^[a-zA-Z0-9_-]+$/);
  const doc = sanitizeTemplateDoc(
    {
      id: 'tpl 1',
      name: '',
      ruleAssetMin: 100,
      ruleAssetMax: 500,
      ruleLiabilityMin: 50,
      ruleLiabilityMax: 200,
      ruleTradingAssets: 'BTC, '.repeat(100),
      ruleIncomeConcepts: 'Nómina',
      ruleBudgetCategories: 'Vivienda',
    },
    'uid_1',
    'prof_1'
  );
  assert.equal(doc.name, 'Plantilla');
  assert.equal(doc.ruleTradingAssets.length, 300);
  const back = templateDocToModel(doc);
  assert.equal(back.name, 'Plantilla');
});
