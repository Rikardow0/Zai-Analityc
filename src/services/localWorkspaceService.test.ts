import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  type KeyValueStorage,
  batchAddLocalRecords,
  clearLocalMigrationData,
  clearLocalProfileRecords,
  collectLocalDataForCloudImport,
  countLocalBrowserRecords,
  createLocalProfile,
  deleteLocalProfile,
  deleteLocalRecord,
  deleteLocalTemplate,
  ensureLocalWorkspace,
  getSavedLocalModeFlag,
  loadLocalProfileRecords,
  loadLocalProfileTemplates,
  saveLocalRecord,
  saveLocalTemplate,
  setLocalActiveProfile,
  setSavedLocalModeFlag,
  toggleLocalPasivoPaid,
  updateLocalBananaNotes,
  updateLocalBudgetSpent,
  updateLocalProfile,
} from './localWorkspaceService.ts';
import { DATA_STORAGE_KEY } from '../utils/storage.ts';

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

describe('localWorkspaceService', () => {
  it('persists and clears local mode flag', () => {
    const storage = createMemoryStorage();
    assert.equal(getSavedLocalModeFlag(storage), false);
    setSavedLocalModeFlag(true, storage);
    assert.equal(getSavedLocalModeFlag(storage), true);
    setSavedLocalModeFlag(false, storage);
    assert.equal(getSavedLocalModeFlag(storage), false);
  });

  it('bootstraps default local workspace with seed records and default templates', () => {
    const storage = createMemoryStorage();
    const { profiles, activeProfileId } = ensureLocalWorkspace(storage);
    assert.equal(profiles.length, 1);
    assert.equal(activeProfileId, 'local_personal');
    assert.equal(profiles[0].name, 'Finanzas Personales');

    const records = loadLocalProfileRecords(activeProfileId, storage);
    assert.ok(records.presupuestos.length > 0);
    assert.ok(records.activos.length > 0);

    const templates = loadLocalProfileTemplates(activeProfileId, storage);
    assert.ok(templates.length >= 2);
  });

  it('picks up legacy localStorage data on first bootstrap', () => {
    const storage = createMemoryStorage();
    storage.setItem(
      DATA_STORAGE_KEY,
      JSON.stringify({
        presupuestos: [
          {
            id: 'legacy_p1',
            categoria: 'Vivienda',
            descripcion: 'Renta Legacy',
            montoPresupuestado: 900,
            montoGastado: 900,
            frecuencia: 'Mensual',
            estado: 'Al límite',
            notas: '',
          },
        ],
        activos: [],
        pasivos: [],
        patrimonios: [],
        trading: [],
        objetivos: [],
      })
    );

    const { activeProfileId } = ensureLocalWorkspace(storage);
    const records = loadLocalProfileRecords(activeProfileId, storage);
    assert.equal(records.presupuestos.length, 1);
    assert.equal(records.presupuestos[0].id, 'legacy_p1');
  });

  it('supports profile CRUD, active switching, Banana notes, and protects last profile', () => {
    const storage = createMemoryStorage();
    const initial = ensureLocalWorkspace(storage);

    assert.throws(() => deleteLocalProfile(initial.activeProfileId, storage), /al menos un perfil/i);

    const { created, profiles } = createLocalProfile(
      {
        name: 'Negocio Café',
        profileType: 'Negocio',
        currencyCode: 'EUR',
        monthlyIncomeGoal: 8000,
      },
      storage
    );
    assert.equal(profiles.length, 2);
    assert.equal(created.currencyCode, 'EUR');

    const updatedProfiles = updateLocalProfile(
      created.id,
      {
        name: 'Cafetería Central',
        profileType: 'Negocio',
        currencyCode: 'EUR',
        monthlyIncomeGoal: 9500,
      },
      storage
    );
    assert.ok(updatedProfiles.some((p) => p.id === created.id && p.name === 'Cafetería Central'));

    const withNotes = updateLocalBananaNotes(created.id, 'Revisar facturas el viernes', storage);
    assert.equal(
      withNotes.find((p) => p.id === created.id)?.bananaNotes,
      'Revisar facturas el viernes'
    );

    setLocalActiveProfile(initial.activeProfileId, storage);
    const afterSwitch = ensureLocalWorkspace(storage);
    assert.equal(afterSwitch.activeProfileId, initial.activeProfileId);

    const afterDelete = deleteLocalProfile(created.id, storage);
    assert.equal(afterDelete.profiles.length, 1);
    assert.equal(afterDelete.activeProfileId, initial.activeProfileId);
  });

  it('supports record CRUD, budget expense updates, pasivo paid toggles, batch add, and clear', () => {
    const storage = createMemoryStorage();
    const { activeProfileId } = ensureLocalWorkspace(storage);

    const afterClear = clearLocalProfileRecords(activeProfileId, storage);
    assert.equal(afterClear.presupuestos.length, 0);

    saveLocalRecord(
      activeProfileId,
      'presupuestos',
      {
        id: 'p_1',
        fecha: '2026-12-01',
        categoria: 'Alimentación',
        grupo: 'Necesidades',
        mes: '2026-12',
        montoAsignado: 500,
        montoGastado: 100,
        frecuencia: 'Mensual',
        estado: 'En Control',
        notas: '',
      },
      false,
      storage
    );

    const afterSpent = updateLocalBudgetSpent(activeProfileId, 'p_1', 520, 'Excedido', storage);
    assert.equal(afterSpent.presupuestos[0].montoGastado, 520);
    assert.equal(afterSpent.presupuestos[0].estado, 'Excedido');

    saveLocalRecord(
      activeProfileId,
      'pasivos',
      {
        id: 'd_1',
        fecha: '2026-12-01',
        acreedor: 'Banco Sol',
        montoTotal: 1200,
        montoRestante: 400,
        fechaIngreso: '2026-01-01',
        fechaLimite: '2026-12-30',
        tasaInteres: 18,
        estado: 'Activo',
      },
      false,
      storage
    );

    const afterPaid = toggleLocalPasivoPaid(activeProfileId, 'd_1', true, '2026-12-05', storage);
    assert.equal(afterPaid.pasivos[0].montoRestante, 0);
    assert.equal(afterPaid.pasivos[0].estado, 'Pagado');
    assert.equal(afterPaid.pasivos[0].fechaPagoReal, '2026-12-05');

    const afterUnpaid = toggleLocalPasivoPaid(activeProfileId, 'd_1', false, '2026-12-05', storage);
    assert.equal(afterUnpaid.pasivos[0].montoRestante, 400);
    assert.equal(afterUnpaid.pasivos[0].estado, 'Activo');

    const afterBatch = batchAddLocalRecords(
      activeProfileId,
      [
        {
          module: 'activos',
          item: {
            id: 'a_1',
            fecha: '2026-12-01',
            concepto: 'Sueldo',
            categoria: 'Salario',
            monto: 3000,
            metodoPago: 'Transferencia',
            fechaGeneracion: '2026-12-01',
            fechaPagoRecibido: '2026-12-01',
            estado: 'Pagado',
            notas: '',
          },
        },
      ],
      storage
    );
    assert.equal(afterBatch.activos.length, 1);

    const afterDelete = deleteLocalRecord(activeProfileId, 'activos', 'a_1', storage);
    assert.equal(afterDelete.activos.length, 0);
  });

  it('supports template CRUD and cloud migration collection/cleanup', () => {
    const storage = createMemoryStorage();
    const { activeProfileId } = ensureLocalWorkspace(storage);

    const savedTemplates = saveLocalTemplate(
      activeProfileId,
      {
        id: 'tpl_custom',
        name: 'Mi Plantilla',
        ruleAssetMin: 500,
        ruleAssetMax: 1500,
        ruleLiabilityMin: 100,
        ruleLiabilityMax: 600,
        ruleTradingAssets: 'BTC, ETH',
        ruleIncomeConcepts: 'Freelance, Bono',
        ruleBudgetCategories: 'Vivienda, Alimentación',
      },
      storage
    );
    assert.ok(savedTemplates.some((t) => t.id === 'tpl_custom'));

    const afterDeleteTpl = deleteLocalTemplate(activeProfileId, 'tpl_custom', storage);
    assert.ok(!afterDeleteTpl.some((t) => t.id === 'tpl_custom'));

    const recordCount = countLocalBrowserRecords(storage);
    assert.ok(recordCount > 0);

    const collected = collectLocalDataForCloudImport(storage);
    assert.ok(collected.presupuestos.length > 0);

    clearLocalMigrationData(storage);
    assert.equal(countLocalBrowserRecords(storage), 0);
  });
});
