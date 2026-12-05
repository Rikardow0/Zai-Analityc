import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Save, Play } from 'lucide-react';
import type { AutofillTemplate, DataModuleKey } from '../types/finance';
import { todayISO } from '../utils/autofill';

interface AutorellenadoViewProps {
  templates: AutofillTemplate[];
  activeTemplateId: string;
  onSelectTemplate: (id: string) => void;
  onSaveTemplate: (updated: AutofillTemplate) => void;
  onCreateTemplate: () => void;
  onDeleteTemplate: (id: string) => void;
  onExecuteFill: (
    template: AutofillTemplate,
    modules: DataModuleKey[],
    startDate: string,
    endDate: string
  ) => void;
}

export const AutorellenadoView: React.FC<AutorellenadoViewProps> = ({
  templates,
  activeTemplateId,
  onSelectTemplate,
  onSaveTemplate,
  onCreateTemplate,
  onDeleteTemplate,
  onExecuteFill,
}) => {
  const active = templates.find((t) => t.id === activeTemplateId) || templates[0];

  const [draft, setDraft] = useState<AutofillTemplate>(active);
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(todayISO());
  const [selectedMods, setSelectedMods] = useState<Record<DataModuleKey, boolean>>({
    presupuestos: true,
    activos: true,
    pasivos: true,
    patrimonios: true,
    trading: true,
    objetivos: false,
  });

  const activeId = active?.id ?? '';

  useEffect(() => {
    if (active) setDraft(active);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  if (!draft) return null;

  const inputClass =
    'w-full bg-[#0f1412] border border-[#2e453a] focus:border-[#bfdd31] rounded-lg px-3 py-2 text-sm text-white focus:outline-none';

  const handleInject = () => {
    onSaveTemplate(draft);
    const mods = (Object.keys(selectedMods) as DataModuleKey[]).filter((k) => selectedMods[k]);
    onExecuteFill(draft, mods, startDate, endDate);
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5">
        <div className="text-xs text-[#bfdd31] font-semibold mb-1">
          Mapeo Rápido · Perfiles Personalizables
        </div>
        <h2 className="text-lg font-bold text-white mb-1">Motor de Generación y Simulación</h2>
        <p className="text-xs text-[#98aba2] max-w-2xl leading-relaxed">
          Crea y guarda plantillas de datos para simular escenarios económicos o poblar de inmediato tus presupuestos, ingresos, deudas y portafolio.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#2e453a]/40 pb-3">
            <h3 className="text-sm font-bold text-white">Plantillas Guardadas</h3>
            <span className="text-xs font-mono tabular-nums text-[#bfdd31]">
              {templates.length}
            </span>
          </div>

          <div className="space-y-2 max-h-80 overflow-y-auto">
            {templates.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTemplate(t.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg border text-sm transition-colors ${
                  t.id === activeTemplateId
                    ? 'bg-[#2e453a]/60 border-[#bfdd31]/60 text-white font-semibold'
                    : 'bg-[#0f1412] border-[#2e453a]/40 text-[#98aba2] hover:text-white'
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onCreateTemplate}
            className="w-full py-2.5 bg-[#2e453a]/50 hover:bg-[#2e453a] border border-[#2e453a] text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4 text-[#bfdd31]" />
            Nueva Plantilla
          </button>
        </div>

        <div className="lg:col-span-2 bg-[#17201c] border border-[#2e453a]/60 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-[#2e453a]/40 pb-3">
            <h3 className="text-sm font-bold text-white">Editor de Reglas</h3>
            <span className="text-xs font-mono text-[#bfdd31]">{draft.name}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tpl-name" className="block text-xs text-[#98aba2] mb-1">
                Nombre de plantilla
              </label>
              <input
                id="tpl-name"
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="tpl-id" className="block text-xs text-[#98aba2] mb-1">
                Identificador
              </label>
              <input
                id="tpl-id"
                type="text"
                disabled
                value={draft.id}
                className="w-full bg-[#0f1412]/50 border border-[#2e453a]/40 text-[#98aba2] rounded-lg px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs text-[#98aba2] mb-1">Rango Activos ($)</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  aria-label="Mínimo activos"
                  type="number"
                  value={draft.ruleAssetMin}
                  onChange={(e) =>
                    setDraft({ ...draft, ruleAssetMin: parseFloat(e.target.value) || 0 })
                  }
                  className={`${inputClass} font-mono`}
                />
                <input
                  aria-label="Máximo activos"
                  type="number"
                  value={draft.ruleAssetMax}
                  onChange={(e) =>
                    setDraft({ ...draft, ruleAssetMax: parseFloat(e.target.value) || 0 })
                  }
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            <div>
              <span className="block text-xs text-[#98aba2] mb-1">Rango Pasivos ($)</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  aria-label="Mínimo pasivos"
                  type="number"
                  value={draft.ruleLiabilityMin}
                  onChange={(e) =>
                    setDraft({ ...draft, ruleLiabilityMin: parseFloat(e.target.value) || 0 })
                  }
                  className={`${inputClass} font-mono`}
                />
                <input
                  aria-label="Máximo pasivos"
                  type="number"
                  value={draft.ruleLiabilityMax}
                  onChange={(e) =>
                    setDraft({ ...draft, ruleLiabilityMax: parseFloat(e.target.value) || 0 })
                  }
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs text-[#98aba2] mb-1">Rango de Fechas</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  aria-label="Fecha inicial"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={`${inputClass} font-mono text-xs`}
                />
                <input
                  aria-label="Fecha final"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={`${inputClass} font-mono text-xs`}
                />
              </div>
            </div>

            <div>
              <span className="block text-xs text-[#98aba2] mb-1">Módulos a generar</span>
              <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1.5">
                {(
                  [
                    ['presupuestos', 'Presupuestos'],
                    ['activos', 'Activos'],
                    ['pasivos', 'Pasivos'],
                    ['patrimonios', 'Patrimonios'],
                    ['trading', 'Trading'],
                    ['objetivos', 'Objetivos'],
                  ] as Array<[DataModuleKey, string]>
                ).map(([key, label]) => (
                  <label key={key} className="inline-flex items-center gap-1.5 text-xs text-[#e3ece8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedMods[key]}
                      onChange={(e) =>
                        setSelectedMods({ ...selectedMods, [key]: e.target.checked })
                      }
                      className="accent-[#bfdd31]"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="rule-budgets" className="block text-xs text-[#98aba2] mb-1">
                Partidas Presupuesto
              </label>
              <input
                id="rule-budgets"
                type="text"
                value={draft.ruleBudgetCategories || ''}
                onChange={(e) => setDraft({ ...draft, ruleBudgetCategories: e.target.value })}
                placeholder="Vivienda, Comida..."
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="rule-trading" className="block text-xs text-[#98aba2] mb-1">
                Activos Trading
              </label>
              <input
                id="rule-trading"
                type="text"
                value={draft.ruleTradingAssets}
                onChange={(e) => setDraft({ ...draft, ruleTradingAssets: e.target.value })}
                placeholder="BTC, ETH, AAPL"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="rule-incomes" className="block text-xs text-[#98aba2] mb-1">
                Conceptos Ingresos
              </label>
              <input
                id="rule-incomes"
                type="text"
                value={draft.ruleIncomeConcepts}
                onChange={(e) => setDraft({ ...draft, ruleIncomeConcepts: e.target.value })}
                placeholder="Nómina, Dividendos..."
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-[#2e453a]/40">
            <button
              type="button"
              onClick={() => onDeleteTemplate(draft.id)}
              className="px-3.5 py-2 bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-800/50 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Eliminar
            </button>
            <button
              type="button"
              onClick={() => onSaveTemplate(draft)}
              className="px-3.5 py-2 bg-[#2e453a] hover:bg-[#3a5749] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Save className="w-3.5 h-3.5 text-[#bfdd31]" />
              Guardar
            </button>
            <button
              type="button"
              onClick={handleInject}
              className="px-4 py-2 bg-[#bfdd31] hover:bg-[#cde847] text-[#0f1412] rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              Inyectar Datos
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
