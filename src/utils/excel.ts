import * as XLSX from 'xlsx';
import type { AppData, DataModuleKey, PasivoItem } from '../types/finance';
import { createUid, currentMonthISO, ID_PREFIX, todayISO } from './autofill';
import { evaluateBudgetStatus } from './calculations';

export const XL_HEADERS = [
  'ID',
  'Módulo',
  'Fecha',
  'Hora',
  'Concepto/Nombre',
  'Monto',
  'Estado',
  'Fecha Planeada',
  'Fecha Real',
  'Notas',
];

export function serializeAppDataToRows(data: AppData): (string | number)[][] {
  const rows: (string | number)[][] = [XL_HEADERS];

  data.presupuestos.forEach((i) => {
    rows.push([
      i.id,
      'presupuestos',
      i.fecha || '',
      i.hora || '',
      i.categoria,
      i.montoAsignado,
      i.estado,
      i.mes || '',
      String(i.montoGastado ?? 0),
      i.notas || '',
    ]);
  });

  data.activos.forEach((i) => {
    rows.push([
      i.id,
      'activos',
      i.fecha || '',
      i.hora || '',
      i.concepto,
      i.monto,
      i.estado,
      i.fechaGeneracion || '',
      i.fechaPagoRecibido || '',
      i.notas || '',
    ]);
  });

  data.pasivos.forEach((i) => {
    rows.push([
      i.id,
      'pasivos',
      i.fecha || '',
      i.hora || '',
      i.acreedor,
      i.montoRestante,
      i.estado,
      i.fechaLimite || '',
      i.fechaPagoReal || '',
      i.notas || '',
    ]);
  });

  data.patrimonios.forEach((i) => {
    rows.push([
      i.id,
      'patrimonios',
      i.fecha || '',
      i.hora || '',
      i.tipoBien,
      i.valorActual,
      '',
      i.fechaAdquisicion || i.fecha || '',
      '',
      i.notas || '',
    ]);
  });

  data.trading.forEach((i) => {
    rows.push([
      i.id,
      'trading',
      i.fecha || '',
      i.hora || '',
      i.activo,
      i.saldoActual,
      i.nivelRiesgo || '',
      i.fechaMovimiento || '',
      '',
      i.proximoMovimientoPlanificado || '',
    ]);
  });

  data.objetivos.forEach((i) => {
    rows.push([
      i.id,
      'objetivos',
      i.fecha || '',
      i.hora || '',
      i.nombreObjetivo,
      i.montoActual,
      i.estado || '',
      i.fechaLimite || '',
      '',
      i.notas || '',
    ]);
  });

  return rows;
}

export function exportAllToExcel(data: AppData): void {
  const rows = serializeAppDataToRows(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Zai Analytics');
  XLSX.writeFile(wb, `Zai_Analytics_${todayISO()}.xlsx`);
}

export function exportSinglePasivoToExcel(p: PasivoItem): void {
  const rows = [
    ['Campo', 'Valor'],
    ['Acreedor', p.acreedor],
    ['Monto total', p.montoTotal],
    ['Monto restante', p.montoRestante],
    ['Tasa de interés (%)', p.tasaInteres],
    ['Fecha ingreso', p.fechaIngreso],
    ['Fecha límite', p.fechaLimite],
    ['Pago presupuestado', p.fechaPresupuestadaPago || ''],
    ['Estado', p.estado],
    ['Notas', p.notas || ''],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Pasivo');
  const safeName = String(p.acreedor || 'detalle').replace(/[^\w-]+/g, '_');
  XLSX.writeFile(wb, `Pasivo_${safeName}.xlsx`);
}

const VALID_MODULES: DataModuleKey[] = [
  'presupuestos',
  'activos',
  'pasivos',
  'patrimonios',
  'trading',
  'objetivos',
];

function parseNumeric(val: unknown): number {
  return parseFloat(String(val ?? '').replace(',', '.')) || 0;
}

function parseDateValue(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const p2 = (n: number) => String(n).padStart(2, '0');
    return `${val.getFullYear()}-${p2(val.getMonth() + 1)}-${p2(val.getDate())}`;
  }
  return val ? String(val).slice(0, 10) : '';
}

export function mergeExcelRowsIntoAppData(
  currentData: AppData,
  rows: unknown[][]
): { nextData: AppData; importedCount: number } {
  const nextData: AppData = {
    presupuestos: [...currentData.presupuestos],
    activos: [...currentData.activos],
    pasivos: [...currentData.pasivos],
    patrimonios: [...currentData.patrimonios],
    trading: [...currentData.trading],
    objetivos: [...currentData.objetivos],
  };

  let importedCount = 0;

  for (const r of rows) {
    const moduleKey = String(r[1] ?? '').toLowerCase().trim() as DataModuleKey;
    if (!VALID_MODULES.includes(moduleKey)) continue;

    const id = String(r[0] || '').trim() || createUid(ID_PREFIX[moduleKey]);
    const fecha = parseDateValue(r[2]) || todayISO();
    const hora = String(r[3] || '00:00');
    const label = String(r[4] || '').trim();
    const amount = parseNumeric(r[5]);
    const status = String(r[6] || '').trim();
    const plannedDate = parseDateValue(r[7]);
    const realDateOrVal = String(r[8] || '').trim();
    const notes = String(r[9] || '').trim();

    if (moduleKey === 'presupuestos') {
      const idx = nextData.presupuestos.findIndex((i) => i.id === id);
      const old = idx >= 0 ? nextData.presupuestos[idx] : undefined;
      const spent = parseNumeric(realDateOrVal) || old?.montoGastado || 0;
      const { estado } = evaluateBudgetStatus(amount, spent);
      const item = {
        id,
        fecha,
        hora,
        categoria: label || 'Presupuesto importado',
        grupo: old?.grupo || ('Necesidades' as const),
        mes: plannedDate ? plannedDate.slice(0, 7) : currentMonthISO(),
        montoAsignado: amount,
        montoGastado: spent,
        frecuencia: old?.frecuencia || ('Mensual' as const),
        estado,
        notas: notes,
        attachmentData: old?.attachmentData || '',
        attachmentName: old?.attachmentName || '',
      };
      if (idx >= 0) nextData.presupuestos[idx] = item;
      else nextData.presupuestos.push(item);
    } else if (moduleKey === 'activos') {
      const idx = nextData.activos.findIndex((i) => i.id === id);
      const old = idx >= 0 ? nextData.activos[idx] : undefined;
      const item = {
        id,
        fecha,
        hora,
        concepto: label,
        categoria: old?.categoria || 'Importado',
        monto: amount,
        metodoPago: old?.metodoPago || 'Transferencia',
        fechaGeneracion: plannedDate || fecha,
        fechaPagoRecibido: parseDateValue(r[8]),
        estado: (status === 'Pagado' ? 'Pagado' : 'Pendiente') as 'Pagado' | 'Pendiente',
        notas: notes,
        attachmentData: old?.attachmentData || '',
        attachmentName: old?.attachmentName || '',
      };
      if (idx >= 0) nextData.activos[idx] = item;
      else nextData.activos.push(item);
    } else if (moduleKey === 'pasivos') {
      const idx = nextData.pasivos.findIndex((i) => i.id === id);
      const old = idx >= 0 ? nextData.pasivos[idx] : undefined;
      const item = {
        id,
        fecha,
        hora,
        acreedor: label,
        montoTotal: old?.montoTotal ?? amount,
        montoRestante: amount,
        fechaIngreso: old?.fechaIngreso || fecha,
        fechaLimite: plannedDate || fecha,
        tasaInteres: old?.tasaInteres || 0,
        estado: (status === 'Pagado' ? 'Pagado' : 'Activo') as 'Activo' | 'Pagado',
        fechaPagoReal: parseDateValue(r[8]),
        notas: notes,
        attachmentData: old?.attachmentData || '',
        attachmentName: old?.attachmentName || '',
      };
      if (idx >= 0) nextData.pasivos[idx] = item;
      else nextData.pasivos.push(item);
    } else if (moduleKey === 'patrimonios') {
      const idx = nextData.patrimonios.findIndex((i) => i.id === id);
      const old = idx >= 0 ? nextData.patrimonios[idx] : undefined;
      const item = {
        id,
        fecha,
        hora,
        tipoBien: label,
        valorAdquisicion: old?.valorAdquisicion ?? amount,
        valorActual: amount,
        fechaAdquisicion: plannedDate || fecha,
        notas: notes,
        attachmentData: old?.attachmentData || '',
        attachmentName: old?.attachmentName || '',
      };
      if (idx >= 0) nextData.patrimonios[idx] = item;
      else nextData.patrimonios.push(item);
    } else if (moduleKey === 'trading') {
      const idx = nextData.trading.findIndex((i) => i.id === id);
      const old = idx >= 0 ? nextData.trading[idx] : undefined;
      const risk = (
        ['Bajo', 'Medio', 'Alto'].includes(status) ? status : 'Medio'
      ) as 'Bajo' | 'Medio' | 'Alto';
      const item = {
        id,
        fecha,
        hora,
        activo: label,
        montoInvertido: old?.montoInvertido ?? amount,
        saldoActual: amount,
        rendimiento: old?.rendimiento || 0,
        proximoMovimientoPlanificado: notes || 'Hold',
        fechaMovimiento: plannedDate,
        nivelRiesgo: risk,
        attachmentData: old?.attachmentData || '',
        attachmentName: old?.attachmentName || '',
      };
      if (idx >= 0) nextData.trading[idx] = item;
      else nextData.trading.push(item);
    } else if (moduleKey === 'objetivos') {
      const idx = nextData.objetivos.findIndex((i) => i.id === id);
      const old = idx >= 0 ? nextData.objetivos[idx] : undefined;
      const state = (
        ['En Progreso', 'Completado', 'Pausado'].includes(status) ? status : 'En Progreso'
      ) as 'En Progreso' | 'Completado' | 'Pausado';
      const item = {
        id,
        fecha,
        hora,
        nombreObjetivo: label,
        montoMeta: old?.montoMeta ?? amount,
        montoActual: amount,
        fechaLimite: plannedDate || fecha,
        aportacionMensualPlanificada: old?.aportacionMensualPlanificada || 0,
        prioridad: old?.prioridad || ('Media' as const),
        estado: state,
        notas: notes,
        attachmentData: old?.attachmentData || '',
        attachmentName: old?.attachmentName || '',
      };
      if (idx >= 0) nextData.objetivos[idx] = item;
      else nextData.objetivos.push(item);
    }

    importedCount++;
  }

  return { nextData, importedCount };
}

export async function parseExcelFileToRows(file: File): Promise<unknown[][]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const allRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  return allRows.slice(1);
}
