import React, { useEffect, useRef, useState } from 'react';
import { X, Paperclip, Check } from 'lucide-react';
import type {
  ActivoItem,
  AppData,
  BudgetGroup,
  DataModuleKey,
  ObjetivoItem,
  PasivoItem,
  PatrimonioItem,
  PresupuestoItem,
  TradingItem,
} from '../types/finance';
import { createUid, currentMonthISO, ID_PREFIX, todayISO } from '../utils/autofill';
import { evaluateBudgetStatus } from '../utils/calculations';

interface RecordModalProps {
  isOpen: boolean;
  moduleKey: DataModuleKey;
  editingId: string | null;
  data: AppData;
  onClose: () => void;
  onSave: (
    moduleKey: DataModuleKey,
    record:
      | PresupuestoItem
      | ActivoItem
      | PasivoItem
      | PatrimonioItem
      | TradingItem
      | ObjetivoItem,
    isEdit: boolean
  ) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

const MODULE_LABELS: Record<DataModuleKey, string> = {
  presupuestos: 'Presupuesto',
  activos: 'Activo',
  pasivos: 'Pasivo',
  patrimonios: 'Patrimonio',
  trading: 'Trading',
  objetivos: 'Objetivo',
};

export const RecordModal: React.FC<RecordModalProps> = ({
  isOpen,
  moduleKey,
  editingId,
  data,
  onClose,
  onSave,
  onNotify,
}) => {
  const existing = editingId
    ? (data[moduleKey] as Array<{ id: string }>).find((i) => i.id === editingId) || null
    : null;
  const existingRef = useRef(existing);
  existingRef.current = existing;

  const [fields, setFields] = useState<Record<string, string>>({});
  const [attachmentData, setAttachmentData] = useState('');
  const [attachmentName, setAttachmentName] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const currentExisting = existingRef.current;
    const today = todayISO();
    const nowTime = new Date().toTimeString().slice(0, 5);
    const month = currentMonthISO();

    if (moduleKey === 'presupuestos') {
      const it = currentExisting as PresupuestoItem | null;
      setFields({
        categoria: it?.categoria || '',
        grupo: it?.grupo || 'Necesidades',
        mes: it?.mes || month,
        montoAsignado: it ? String(it.montoAsignado) : '',
        montoGastado: it ? String(it.montoGastado) : '0',
        frecuencia: it?.frecuencia || 'Mensual',
        notas: it?.notas || '',
      });
    } else if (moduleKey === 'activos') {
      const it = currentExisting as ActivoItem | null;
      setFields({
        concepto: it?.concepto || '',
        categoria: it?.categoria || 'Ingreso Extra',
        monto: it ? String(it.monto) : '',
        metodoPago: it?.metodoPago || 'Transferencia',
        fechaGeneracion: it?.fechaGeneracion || it?.fecha || today,
        fechaPagoRecibido: it?.fechaPagoRecibido || '',
        hora: it?.hora || nowTime,
        estado: it?.estado || 'Pagado',
        notas: it?.notas || '',
      });
    } else if (moduleKey === 'pasivos') {
      const it = currentExisting as PasivoItem | null;
      setFields({
        acreedor: it?.acreedor || '',
        tasaInteres: it ? String(it.tasaInteres) : '0',
        montoTotal: it ? String(it.montoTotal) : '',
        montoRestante: it ? String(it.montoRestante) : '',
        fechaIngreso: it?.fechaIngreso || today,
        fechaLimite: it?.fechaLimite || today,
        fechaPresupuestadaPago: it?.fechaPresupuestadaPago || '',
        estado: it?.estado || 'Activo',
        notas: it?.notas || '',
      });
    } else if (moduleKey === 'patrimonios') {
      const it = currentExisting as PatrimonioItem | null;
      setFields({
        tipoBien: it?.tipoBien || '',
        fechaAdquisicion: it?.fechaAdquisicion || it?.fecha || today,
        valorAdquisicion: it ? String(it.valorAdquisicion) : '',
        valorActual: it ? String(it.valorActual) : '',
        notas: it?.notas || '',
      });
    } else if (moduleKey === 'trading') {
      const it = currentExisting as TradingItem | null;
      setFields({
        activo: it?.activo || '',
        nivelRiesgo: it?.nivelRiesgo || 'Medio',
        montoInvertido: it ? String(it.montoInvertido) : '',
        saldoActual: it ? String(it.saldoActual) : '',
        proximoMovimientoPlanificado: it?.proximoMovimientoPlanificado || 'Hold',
        fechaMovimiento: it?.fechaMovimiento || '',
      });
    } else if (moduleKey === 'objetivos') {
      const it = currentExisting as ObjetivoItem | null;
      setFields({
        nombreObjetivo: it?.nombreObjetivo || '',
        fechaLimite: it?.fechaLimite || today,
        montoMeta: it ? String(it.montoMeta) : '',
        montoActual: it ? String(it.montoActual) : '0',
        aportacionMensualPlanificada: it ? String(it.aportacionMensualPlanificada) : '0',
        prioridad: it?.prioridad || 'Media',
        estado: it?.estado || 'En Progreso',
        notas: it?.notas || '',
      });
    }

    const base = currentExisting as { attachmentData?: string; attachmentName?: string } | null;
    setAttachmentData(base?.attachmentData || '');
    setAttachmentName(base?.attachmentName || '');
  }, [isOpen, moduleKey, editingId]);

  if (!isOpen) return null;

  const setVal = (key: string, val: string) => setFields((prev) => ({ ...prev, [key]: val }));

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onNotify('El archivo supera 2 MB. Selecciona uno más ligero.', 'error');
      e.target.value = '';
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      onNotify('Solo se permiten imágenes o documentos PDF.', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachmentData(String(reader.result || ''));
      setAttachmentName(file.name);
      onNotify('Documento anexado', 'info');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const today = todayISO();
    const id = editingId || createUid(ID_PREFIX[moduleKey]);
    const hora = new Date().toTimeString().slice(0, 5);
    const num = (k: string) => parseFloat(fields[k] || '0') || 0;

    if (moduleKey === 'presupuestos') {
      const assigned = num('montoAsignado');
      const spent = num('montoGastado');
      const { estado } = evaluateBudgetStatus(assigned, spent);
      const rec: PresupuestoItem = {
        id,
        fecha: `${fields.mes || currentMonthISO()}-01`,
        hora,
        categoria: (fields.categoria || '').trim(),
        grupo: (fields.grupo as BudgetGroup) || 'Necesidades',
        mes: fields.mes || currentMonthISO(),
        montoAsignado: assigned,
        montoGastado: spent,
        frecuencia: (fields.frecuencia as PresupuestoItem['frecuencia']) || 'Mensual',
        estado,
        notas: (fields.notas || '').trim(),
        attachmentData,
        attachmentName,
      };
      onSave('presupuestos', rec, Boolean(editingId));
    } else if (moduleKey === 'activos') {
      const rec: ActivoItem = {
        id,
        fecha: fields.fechaGeneracion || today,
        hora: fields.hora || hora,
        concepto: (fields.concepto || '').trim(),
        categoria: (fields.categoria || '').trim() || 'General',
        monto: num('monto'),
        metodoPago: (fields.metodoPago || '').trim() || 'Transferencia',
        fechaGeneracion: fields.fechaGeneracion || today,
        fechaPagoRecibido: fields.fechaPagoRecibido || '',
        estado: (fields.estado as ActivoItem['estado']) || 'Pagado',
        notas: (fields.notas || '').trim(),
        attachmentData,
        attachmentName,
      };
      onSave('activos', rec, Boolean(editingId));
    } else if (moduleKey === 'pasivos') {
      const isPaid = fields.estado === 'Pagado';
      const old = existing as PasivoItem | null;
      const rec: PasivoItem = {
        id,
        fecha: fields.fechaIngreso || today,
        hora: old?.hora || hora,
        acreedor: (fields.acreedor || '').trim(),
        tasaInteres: num('tasaInteres'),
        montoTotal: num('montoTotal'),
        montoRestante: isPaid ? 0 : num('montoRestante'),
        fechaIngreso: fields.fechaIngreso || today,
        fechaLimite: fields.fechaLimite || today,
        fechaPresupuestadaPago: fields.fechaPresupuestadaPago || '',
        fechaPagoReal: isPaid ? old?.fechaPagoReal || today : '',
        estado: isPaid ? 'Pagado' : 'Activo',
        notas: (fields.notas || '').trim(),
        attachmentData,
        attachmentName,
      };
      onSave('pasivos', rec, Boolean(editingId));
    } else if (moduleKey === 'patrimonios') {
      const rec: PatrimonioItem = {
        id,
        fecha: fields.fechaAdquisicion || today,
        hora,
        tipoBien: (fields.tipoBien || '').trim(),
        fechaAdquisicion: fields.fechaAdquisicion || today,
        valorAdquisicion: num('valorAdquisicion'),
        valorActual: num('valorActual'),
        notas: (fields.notas || '').trim(),
        attachmentData,
        attachmentName,
      };
      onSave('patrimonios', rec, Boolean(editingId));
    } else if (moduleKey === 'trading') {
      const inv = num('montoInvertido');
      const saldo = num('saldoActual');
      const old = existing as TradingItem | null;
      const rec: TradingItem = {
        id,
        fecha: old?.fecha || today,
        hora: old?.hora || hora,
        activo: (fields.activo || '').trim(),
        montoInvertido: inv,
        saldoActual: saldo,
        rendimiento: inv > 0 ? Math.round(((saldo - inv) / inv) * 10000) / 100 : 0,
        proximoMovimientoPlanificado: (fields.proximoMovimientoPlanificado || 'Hold').trim(),
        fechaMovimiento: fields.fechaMovimiento || '',
        nivelRiesgo: (fields.nivelRiesgo as TradingItem['nivelRiesgo']) || 'Medio',
        attachmentData,
        attachmentName,
      };
      onSave('trading', rec, Boolean(editingId));
    } else {
      const old = existing as ObjetivoItem | null;
      const rec: ObjetivoItem = {
        id,
        fecha: old?.fecha || today,
        hora: old?.hora || hora,
        nombreObjetivo: (fields.nombreObjetivo || '').trim(),
        montoMeta: num('montoMeta'),
        montoActual: num('montoActual'),
        fechaLimite: fields.fechaLimite || today,
        aportacionMensualPlanificada: num('aportacionMensualPlanificada'),
        prioridad: (fields.prioridad as ObjetivoItem['prioridad']) || 'Media',
        estado: (fields.estado as ObjetivoItem['estado']) || 'En Progreso',
        notas: (fields.notas || '').trim(),
        attachmentData,
        attachmentName,
      };
      onSave('objetivos', rec, Boolean(editingId));
    }
  };

  const inp =
    'w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2 text-sm text-white focus:outline-none';
  const lbl = 'block text-xs font-semibold text-[#98aba2] mb-1';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end md:items-center justify-center md:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#17201c] border border-[#2e453a] w-full max-w-xl rounded-t-2xl md:rounded-2xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#2e453a]/50 bg-[#0f1412]/70 flex items-center justify-between shrink-0">
          <div>
            <h2 id="record-modal-title" className="text-base font-bold text-white">
              {editingId ? 'Editar Registro' : 'Nuevo Registro'} · {MODULE_LABELS[moduleKey]}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Cerrar modal"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-[#98aba2] hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {moduleKey === 'presupuestos' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pre-cat" className={lbl}>
                    Categoría / Partida *
                  </label>
                  <input
                    id="pre-cat"
                    type="text"
                    required
                    placeholder="Ej. Alimentación, Vivienda..."
                    value={fields.categoria || ''}
                    onChange={(e) => setVal('categoria', e.target.value)}
                    className={inp}
                  />
                </div>
                <div>
                  <label htmlFor="pre-grupo" className={lbl}>
                    Bloque 50 / 30 / 20
                  </label>
                  <select
                    id="pre-grupo"
                    value={fields.grupo || 'Necesidades'}
                    onChange={(e) => setVal('grupo', e.target.value)}
                    className={inp}
                  >
                    <option value="Necesidades">Necesidades (50%)</option>
                    <option value="Deseos">Deseos (30%)</option>
                    <option value="Ahorro e Inversión">Ahorro e Inversión (20%)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pre-asig" className={lbl}>
                    Monto Presupuestado ($) *
                  </label>
                  <input
                    id="pre-asig"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={fields.montoAsignado || ''}
                    onChange={(e) => setVal('montoAsignado', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="pre-gast" className={lbl}>
                    Monto Gastado ($)
                  </label>
                  <input
                    id="pre-gast"
                    type="number"
                    step="0.01"
                    min="0"
                    value={fields.montoGastado || '0'}
                    onChange={(e) => setVal('montoGastado', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pre-mes" className={lbl}>
                    Mes (AAAA-MM)
                  </label>
                  <input
                    id="pre-mes"
                    type="month"
                    value={fields.mes || currentMonthISO()}
                    onChange={(e) => setVal('mes', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="pre-frec" className={lbl}>
                    Frecuencia
                  </label>
                  <select
                    id="pre-frec"
                    value={fields.frecuencia || 'Mensual'}
                    onChange={(e) => setVal('frecuencia', e.target.value)}
                    className={inp}
                  >
                    <option value="Mensual">Mensual</option>
                    <option value="Quincenal">Quincenal</option>
                    <option value="Anual">Anual</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="pre-notas" className={lbl}>
                  Notas
                </label>
                <textarea
                  id="pre-notas"
                  rows={2}
                  value={fields.notas || ''}
                  onChange={(e) => setVal('notas', e.target.value)}
                  className={inp}
                />
              </div>
            </>
          )}

          {moduleKey === 'activos' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="act-concepto" className={lbl}>
                    Concepto *
                  </label>
                  <input
                    id="act-concepto"
                    type="text"
                    required
                    value={fields.concepto || ''}
                    onChange={(e) => setVal('concepto', e.target.value)}
                    className={inp}
                  />
                </div>
                <div>
                  <label htmlFor="act-categoria" className={lbl}>
                    Categoría
                  </label>
                  <input
                    id="act-categoria"
                    type="text"
                    value={fields.categoria || ''}
                    onChange={(e) => setVal('categoria', e.target.value)}
                    className={inp}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="act-monto" className={lbl}>
                    Monto ($) *
                  </label>
                  <input
                    id="act-monto"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={fields.monto || ''}
                    onChange={(e) => setVal('monto', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="act-metodo" className={lbl}>
                    Método de Pago
                  </label>
                  <input
                    id="act-metodo"
                    type="text"
                    value={fields.metodoPago || ''}
                    onChange={(e) => setVal('metodoPago', e.target.value)}
                    className={inp}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="act-fgen" className={lbl}>
                    Fecha Generación
                  </label>
                  <input
                    id="act-fgen"
                    type="date"
                    value={fields.fechaGeneracion || ''}
                    onChange={(e) => setVal('fechaGeneracion', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="act-frec" className={lbl}>
                    Fecha Cobro
                  </label>
                  <input
                    id="act-frec"
                    type="date"
                    value={fields.fechaPagoRecibido || ''}
                    onChange={(e) => setVal('fechaPagoRecibido', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="act-hora" className={lbl}>
                    Hora
                  </label>
                  <input
                    id="act-hora"
                    type="time"
                    value={fields.hora || ''}
                    onChange={(e) => setVal('hora', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="act-estado" className={lbl}>
                    Estado
                  </label>
                  <select
                    id="act-estado"
                    value={fields.estado || 'Pagado'}
                    onChange={(e) => setVal('estado', e.target.value)}
                    className={inp}
                  >
                    <option value="Pagado">Pagado</option>
                    <option value="Pendiente">Pendiente</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="act-notas" className={lbl}>
                  Notas
                </label>
                <textarea
                  id="act-notas"
                  rows={2}
                  value={fields.notas || ''}
                  onChange={(e) => setVal('notas', e.target.value)}
                  className={inp}
                />
              </div>
            </>
          )}

          {moduleKey === 'pasivos' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pas-acreedor" className={lbl}>
                    Acreedor *
                  </label>
                  <input
                    id="pas-acreedor"
                    type="text"
                    required
                    value={fields.acreedor || ''}
                    onChange={(e) => setVal('acreedor', e.target.value)}
                    className={inp}
                  />
                </div>
                <div>
                  <label htmlFor="pas-tasa" className={lbl}>
                    Tasa de Interés (%)
                  </label>
                  <input
                    id="pas-tasa"
                    type="number"
                    step="0.01"
                    min="0"
                    value={fields.tasaInteres || '0'}
                    onChange={(e) => setVal('tasaInteres', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pas-mtot" className={lbl}>
                    Monto Total ($) *
                  </label>
                  <input
                    id="pas-mtot"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={fields.montoTotal || ''}
                    onChange={(e) => setVal('montoTotal', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="pas-mrest" className={lbl}>
                    Monto Restante ($) *
                  </label>
                  <input
                    id="pas-mrest"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={fields.montoRestante || ''}
                    onChange={(e) => setVal('montoRestante', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pas-fing" className={lbl}>
                    Fecha Ingreso
                  </label>
                  <input
                    id="pas-fing"
                    type="date"
                    value={fields.fechaIngreso || ''}
                    onChange={(e) => setVal('fechaIngreso', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="pas-flim" className={lbl}>
                    Fecha Límite
                  </label>
                  <input
                    id="pas-flim"
                    type="date"
                    value={fields.fechaLimite || ''}
                    onChange={(e) => setVal('fechaLimite', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pas-fpres" className={lbl}>
                    Pago Presupuestado
                  </label>
                  <input
                    id="pas-fpres"
                    type="date"
                    value={fields.fechaPresupuestadaPago || ''}
                    onChange={(e) => setVal('fechaPresupuestadaPago', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="pas-estado" className={lbl}>
                    Estado
                  </label>
                  <select
                    id="pas-estado"
                    value={fields.estado || 'Activo'}
                    onChange={(e) => setVal('estado', e.target.value)}
                    className={inp}
                  >
                    <option value="Activo">Activo</option>
                    <option value="Pagado">Pagado</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="pas-notas" className={lbl}>
                  Notas
                </label>
                <textarea
                  id="pas-notas"
                  rows={2}
                  value={fields.notas || ''}
                  onChange={(e) => setVal('notas', e.target.value)}
                  className={inp}
                />
              </div>
            </>
          )}

          {moduleKey === 'patrimonios' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pat-tipo" className={lbl}>
                    Tipo de Bien *
                  </label>
                  <input
                    id="pat-tipo"
                    type="text"
                    required
                    placeholder="Inmueble, Vehículo..."
                    value={fields.tipoBien || ''}
                    onChange={(e) => setVal('tipoBien', e.target.value)}
                    className={inp}
                  />
                </div>
                <div>
                  <label htmlFor="pat-fadq" className={lbl}>
                    Fecha Adquisición
                  </label>
                  <input
                    id="pat-fadq"
                    type="date"
                    value={fields.fechaAdquisicion || ''}
                    onChange={(e) => setVal('fechaAdquisicion', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="pat-vadq" className={lbl}>
                    Valor Adquisición ($) *
                  </label>
                  <input
                    id="pat-vadq"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={fields.valorAdquisicion || ''}
                    onChange={(e) => setVal('valorAdquisicion', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="pat-vact" className={lbl}>
                    Valor Actual ($) *
                  </label>
                  <input
                    id="pat-vact"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={fields.valorActual || ''}
                    onChange={(e) => setVal('valorActual', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="pat-notas" className={lbl}>
                  Notas
                </label>
                <textarea
                  id="pat-notas"
                  rows={2}
                  value={fields.notas || ''}
                  onChange={(e) => setVal('notas', e.target.value)}
                  className={inp}
                />
              </div>
            </>
          )}

          {moduleKey === 'trading' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="trd-activo" className={lbl}>
                    Activo *
                  </label>
                  <input
                    id="trd-activo"
                    type="text"
                    required
                    placeholder="Bitcoin (BTC), AAPL..."
                    value={fields.activo || ''}
                    onChange={(e) => setVal('activo', e.target.value)}
                    className={inp}
                  />
                </div>
                <div>
                  <label htmlFor="trd-riesgo" className={lbl}>
                    Nivel de Riesgo
                  </label>
                  <select
                    id="trd-riesgo"
                    value={fields.nivelRiesgo || 'Medio'}
                    onChange={(e) => setVal('nivelRiesgo', e.target.value)}
                    className={inp}
                  >
                    <option value="Bajo">Bajo</option>
                    <option value="Medio">Medio</option>
                    <option value="Alto">Alto</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="trd-inv" className={lbl}>
                    Monto Invertido ($) *
                  </label>
                  <input
                    id="trd-inv"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={fields.montoInvertido || ''}
                    onChange={(e) => setVal('montoInvertido', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="trd-saldo" className={lbl}>
                    Saldo Actual ($) *
                  </label>
                  <input
                    id="trd-saldo"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={fields.saldoActual || ''}
                    onChange={(e) => setVal('saldoActual', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="trd-prox" className={lbl}>
                    Próximo Movimiento
                  </label>
                  <input
                    id="trd-prox"
                    type="text"
                    value={fields.proximoMovimientoPlanificado || ''}
                    onChange={(e) => setVal('proximoMovimientoPlanificado', e.target.value)}
                    className={inp}
                  />
                </div>
                <div>
                  <label htmlFor="trd-fmov" className={lbl}>
                    Fecha Movimiento
                  </label>
                  <input
                    id="trd-fmov"
                    type="date"
                    value={fields.fechaMovimiento || ''}
                    onChange={(e) => setVal('fechaMovimiento', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
            </>
          )}

          {moduleKey === 'objetivos' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="obj-nombre" className={lbl}>
                    Nombre del Objetivo *
                  </label>
                  <input
                    id="obj-nombre"
                    type="text"
                    required
                    value={fields.nombreObjetivo || ''}
                    onChange={(e) => setVal('nombreObjetivo', e.target.value)}
                    className={inp}
                  />
                </div>
                <div>
                  <label htmlFor="obj-flim" className={lbl}>
                    Fecha Límite
                  </label>
                  <input
                    id="obj-flim"
                    type="date"
                    value={fields.fechaLimite || ''}
                    onChange={(e) => setVal('fechaLimite', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="obj-meta" className={lbl}>
                    Monto Meta ($) *
                  </label>
                  <input
                    id="obj-meta"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={fields.montoMeta || ''}
                    onChange={(e) => setVal('montoMeta', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="obj-actual" className={lbl}>
                    Monto Aportado ($)
                  </label>
                  <input
                    id="obj-actual"
                    type="number"
                    step="0.01"
                    min="0"
                    value={fields.montoActual || '0'}
                    onChange={(e) => setVal('montoActual', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="obj-aport" className={lbl}>
                    Aporte Mensual ($)
                  </label>
                  <input
                    id="obj-aport"
                    type="number"
                    step="0.01"
                    min="0"
                    value={fields.aportacionMensualPlanificada || '0'}
                    onChange={(e) => setVal('aportacionMensualPlanificada', e.target.value)}
                    className={`${inp} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="obj-prio" className={lbl}>
                    Prioridad
                  </label>
                  <select
                    id="obj-prio"
                    value={fields.prioridad || 'Media'}
                    onChange={(e) => setVal('prioridad', e.target.value)}
                    className={inp}
                  >
                    <option value="Alta">Alta</option>
                    <option value="Media">Media</option>
                    <option value="Baja">Baja</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="obj-estado" className={lbl}>
                    Estado
                  </label>
                  <select
                    id="obj-estado"
                    value={fields.estado || 'En Progreso'}
                    onChange={(e) => setVal('estado', e.target.value)}
                    className={inp}
                  >
                    <option value="En Progreso">En Progreso</option>
                    <option value="Completado">Completado</option>
                    <option value="Pausado">Pausado</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {/* Attachment */}
          <div className="border-t border-[#2e453a]/40 pt-4">
            <label htmlFor="record-attachment" className={`${lbl} flex items-center gap-1.5`}>
              <Paperclip className="w-3.5 h-3.5 text-[#bfdd31]" />
              Anexar Comprobante (máx. 2 MB, imagen o PDF)
            </label>
            <input
              id="record-attachment"
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFileChange}
              className="w-full text-xs text-[#98aba2] file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#2e453a] file:text-white hover:file:bg-[#3a5749] cursor-pointer"
            />
            {attachmentData && (
              <div className="mt-2 flex items-center justify-between gap-2 bg-[#0f1412] border border-[#2e453a] rounded-lg px-3 py-2 text-xs">
                <span className="text-[#bfdd31] truncate">{attachmentName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentData('');
                    setAttachmentName('');
                  }}
                  className="text-red-400 font-semibold hover:underline shrink-0"
                >
                  Quitar
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#2e453a]/40">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-[#0f1412] hover:bg-[#1d2823] text-[#98aba2] border border-[#2e453a] rounded-lg text-sm font-medium transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] font-bold rounded-lg text-sm inline-flex items-center gap-1.5 transition-colors"
            >
              <Check className="w-4 h-4" />
              {editingId ? 'Actualizar' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
